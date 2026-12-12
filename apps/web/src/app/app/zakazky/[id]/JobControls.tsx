"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { JOB_STATUSES, type JobStatus } from "@/lib/labels";
import { deleteJob, setJobStatus } from "../actions";

/** Ruční změna stavu zakázky (výběr). */
export function JobStatusSelect({ jobId, status }: { jobId: string; status: string }) {
  const router = useRouter();
  const [value, setValue] = useState(status);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor="zakazka-stav" className="text-[14px] text-muted">Stav</label>
      <select id="zakazka-stav" data-testid="zakazka-stav" className="field min-h-10 w-auto py-1.5" value={value} disabled={pending}
        onChange={(e) => {
          const next = e.target.value;
          const prev = value;
          setValue(next);
          setError(null);
          start(async () => {
            const r = await setJobStatus(jobId, next);
            if (!r.ok) { setValue(prev); setError(r.error ?? "Stav se nepodařilo změnit."); }
            router.refresh();
          });
        }}>
        {(Object.keys(JOB_STATUSES) as JobStatus[]).map((k) => <option key={k} value={k}>{JOB_STATUSES[k]}</option>)}
      </select>
      {pending && <span className="text-[13px] text-muted">Ukládám…</span>}
      {error && <p role="alert" className="w-full text-[13px] font-medium text-warn">{error}</p>}
    </div>
  );
}

/** Smazání celé zakázky. Vystavené doklady zůstanou v Dokladech. */
export function DeleteJobButton({ jobId, title, issuedDocs }: { jobId: string; title: string; issuedDocs: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <section className="card mt-5 space-y-2 p-4" aria-label="Smazání zakázky">
      <p className="text-[14px] text-muted">
        Smazáním zmizí zakázka s položkami, fotkami a zprávami.
        {issuedDocs > 0 ? ` Vystavené doklady (${issuedDocs}) zůstanou v Dokladech bez zakázky – faktury a jejich čísla se nemění.` : ""}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px] text-warn" disabled={pending} data-testid="smazat-zakazku"
          onClick={() => {
            if (!window.confirm(`Opravdu smazat zakázku „${title}“? Tento krok nejde vrátit.`)) return;
            setError(null);
            start(async () => {
              const r = await deleteJob(jobId);
              if (!r.ok) return setError(r.error);
              router.push("/app/zakazky?smazano=1");
            });
          }}>
          {pending ? "Mažu…" : "Smazat zakázku"}
        </button>
        {error && <p role="alert" className="text-[13px] font-medium text-warn">{error}</p>}
      </div>
    </section>
  );
}
