"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteDocument, setDocumentStatus } from "../actions";

const BASE = [
  { value: "issued", label: "Vystaveno" },
  { value: "sent", label: "Odesláno" },
  { value: "canceled", label: "Zrušeno" },
];
const QUOTE = [
  { value: "issued", label: "Vystavena" },
  { value: "sent", label: "Odeslána" },
  { value: "accepted", label: "Přijata zákazníkem" },
  { value: "rejected", label: "Odmítnuta zákazníkem" },
  { value: "canceled", label: "Zrušena" },
];

/** Správa listiny (nabídka, smlouva, protokol, upomínka…): ruční stav a smazání. */
export function ListinaControls({ documentId, title, isQuote, status, blockedBy, jobId }: {
  documentId: string; title: string; isQuote: boolean; status: string;
  /** číslo navazujícího dokladu, kvůli kterému listina smazat nejde */
  blockedBy: string | null; jobId: string | null;
}) {
  const router = useRouter();
  const [value, setValue] = useState(status);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const options = isQuote ? QUOTE : BASE;

  return (
    <section className="card space-y-3 p-4" aria-label="Správa listiny" data-testid="sprava-listiny">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="listina-stav" className="text-[14px] font-semibold">Stav</label>
        <select id="listina-stav" data-testid="listina-stav" className="field min-h-11 w-auto sm:min-h-9" value={value} disabled={pending}
          onChange={(e) => {
            const next = e.target.value;
            const prev = value;
            setValue(next);
            setError(null);
            start(async () => {
              const r = await setDocumentStatus(documentId, next);
              if (!r.ok) { setValue(prev); return setError(r.error); }
              router.refresh();
            });
          }}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {isQuote && <span className="text-[13px] text-muted">Přijetí nebo odmítnutí zapište, když vám zákazník odpověděl jinak než odkazem.</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <button type="button" className="btn-ghost min-h-11 px-3 text-[14px] text-warn sm:min-h-9" data-testid="smazat-listinu" disabled={pending || !!blockedBy}
          onClick={() => {
            if (!window.confirm(`Opravdu smazat „${title}“? Smažou se i podpisy a odkaz pro zákazníka. Tento krok nejde vrátit.`)) return;
            setError(null);
            start(async () => {
              const r = await deleteDocument(documentId);
              if (!r.ok) return setError(r.error);
              router.push(jobId ? `/app/zakazky/${jobId}` : "/app/doklady");
            });
          }}>
          {pending ? "Pracuji…" : "Smazat"}
        </button>
        {blockedBy && <span className="text-[13px] text-muted">Smazat jde až po smazání navazujícího dokladu {blockedBy}.</span>}
      </div>
      {error && <p role="alert" className="text-[13px] font-medium text-warn">{error}</p>}
    </section>
  );
}
