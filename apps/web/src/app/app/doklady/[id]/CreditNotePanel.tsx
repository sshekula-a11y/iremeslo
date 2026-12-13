"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createCreditNote, markCreditRefunded, unmarkCreditRefunded } from "../actions";

const METHODS = [["bank", "Převodem"], ["cash", "Hotově"], ["card", "Kartou"], ["other", "Jinak"]] as const;

/**
 * Opravný daňový doklad (dobropis) k faktuře plátce DPH.
 * Celá faktura: nezaplacená se tím vyrovná (stornuje), u zaplacené se peníze vrací.
 * Částečně (sleva, vrácené zboží): jen u zaplacené faktury, snížení základu po sazbách DPH.
 */
export function CreditNoteForm({ invoiceId, number, paid, rates, partialOnly }: {
  invoiceId: string; number: string; paid: boolean; rates: number[]; partialOnly: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"full" | "partial">(partialOnly ? "partial" : "full");
  const [reason, setReason] = useState("");
  const [amounts, setAmounts] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <section className="card p-4" aria-label="Opravný daňový doklad" data-testid="dobropis">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[14px] text-muted">
            Chyba na faktuře, sleva nebo vrácení peněz? Plátce DPH fakturu nemaže – vystaví k ní opravný daňový doklad (dobropis).
          </p>
          <button type="button" className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px]" data-testid="dobropis-otevrit" onClick={() => setOpen(true)}>
            Opravný doklad (dobropis)
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="card space-y-3 p-4" aria-label="Opravný daňový doklad" data-testid="dobropis">
      <h2 className="font-semibold">Opravný daňový doklad k faktuře <span className="num">{number}</span></h2>
      <fieldset className="space-y-2">
        <legend className="label">Co opravujete</legend>
        {!partialOnly && (
          <label className="flex items-start gap-2 text-[14px]">
            <input type="radio" name="dobropis-mode" className="mt-0.5 h-5 w-5" checked={mode === "full"} onChange={() => setMode("full")} data-testid="dobropis-cela" />
            <span>Celou fakturu{" "}
              <span className="text-muted">
                {paid ? "– zákazníkovi vrátíte celou částku." : "– faktura se tím zruší (stornuje), zákazník nic neplatí. Pak případně vystavte novou správnou fakturu."}
              </span>
            </span>
          </label>
        )}
        <label className={`flex items-start gap-2 text-[14px] ${paid ? "" : "opacity-60"}`}>
          <input type="radio" name="dobropis-mode" className="mt-0.5 h-5 w-5" disabled={!paid} checked={mode === "partial"} onChange={() => setMode("partial")} data-testid="dobropis-castecna" />
          <span>Část (sleva, vrácené zboží, reklamace){" "}
            <span className="text-muted">{paid ? "– zákazníkovi vrátíte rozdíl." : "– jen u zaplacené faktury; nezaplacenou opravte celou a vystavte novou."}</span>
          </span>
        </label>
      </fieldset>

      {mode === "partial" && (
        <div className="flex flex-wrap gap-3">
          {rates.map((r) => (
            <div key={r}>
              <label className="label" htmlFor={`dobropis-zaklad-${r}`}>Snížení základu {r} % (Kč bez DPH)</label>
              <input id={`dobropis-zaklad-${r}`} inputMode="decimal" className="field w-44" data-testid={`dobropis-zaklad-${r}`}
                value={amounts[r] ?? ""} onChange={(e) => setAmounts({ ...amounts, [r]: e.target.value })} placeholder="0" />
            </div>
          ))}
        </div>
      )}

      <div>
        <label className="label" htmlFor="dobropis-duvod">Důvod opravy (bude na dokladu)</label>
        <input id="dobropis-duvod" className="field w-full" maxLength={300} data-testid="dobropis-duvod" value={reason}
          onChange={(e) => setReason(e.target.value)} placeholder={mode === "full" ? "Např. chybně vystavená faktura" : "Např. sleva za vady díla"} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-dark" disabled={pending} data-testid="dobropis-vystavit" onClick={() => {
          setError(null);
          const lines = mode === "full" ? null : rates.map((r) => ({ vatRate: r, amount: amounts[r] ?? "" })).filter((l) => l.amount.trim() !== "");
          if (lines && lines.length === 0) return setError("Zadejte, o kolik se snižuje základ.");
          if (!window.confirm(mode === "full" ? `Vystavit opravný doklad na celou fakturu ${number}? Vystavený doklad už nejde smazat.` : `Vystavit opravný doklad k faktuře ${number}? Vystavený doklad už nejde smazat.`)) return;
          start(async () => {
            const res = await createCreditNote(invoiceId, reason, lines);
            if (!res.ok) return setError(res.error);
            router.push(`/app/doklady/${res.id}`);
          });
        }}>
          {pending ? "Vystavuji…" : "Vystavit opravný doklad"}
        </button>
        <button type="button" className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px]" disabled={pending} onClick={() => setOpen(false)}>Zavřít</button>
      </div>
      {error && <p className="text-[13px] font-medium text-warn" role="alert">{error}</p>}
    </section>
  );
}

/** Peníze z opravného dokladu vrácené zákazníkovi. */
export function RefundForm({ documentId, today, amount }: { documentId: string; today: string; amount: string }) {
  const router = useRouter();
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState("bank");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label className="label" htmlFor="refund-on">Vráceno dne</label>
          <input id="refund-on" type="date" className="field w-44" max={today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="refund-how">Jak</label>
          <select id="refund-how" className="field w-36" value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <button type="button" className="btn-dark" disabled={pending} data-testid="dobropis-vraceno" onClick={() => {
          setError(null);
          start(async () => {
            const res = await markCreditRefunded(documentId, paidOn, method);
            if (!res.ok) return setError(res.error);
            router.refresh();
          });
        }}>
          {pending ? "Ukládám…" : `Vráceno ${amount}`}
        </button>
      </div>
      {error && <p className="text-[13px] font-medium text-warn" role="alert">{error}</p>}
    </div>
  );
}

export function UnmarkRefundButton({ documentId, number }: { documentId: string; number: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3 pt-1">
      <button type="button" className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px]" disabled={pending} data-testid="dobropis-zrusit-vraceni" onClick={() => {
        if (!window.confirm(`Zrušit zápis o vrácení peněz u dokladu ${number}?`)) return;
        setError(null);
        start(async () => {
          const res = await unmarkCreditRefunded(documentId);
          if (!res.ok) return setError(res.error);
          router.refresh();
        });
      }}>
        {pending ? "Ruším…" : "Zrušit vrácení"}
      </button>
      {error && <p className="text-[13px] font-medium text-warn" role="alert">{error}</p>}
    </div>
  );
}
