"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { advanceAmount, formatCzk, lateTaxDocumentWarning, manualNumberError } from "@iremeslo/core";
import { parseInput } from "@/lib/money";
import { createAdvance, createInvoice } from "../actions";
import { pushEvent } from "@/lib/consent";

/** Potvrzení faktury: DUZP a vystavení. Vystavená faktura už nejde změnit, proto jasné upozornění. */
export function IssueInvoiceForm({ jobId, defaultTaxableDate, minDate, maxDate, today, showTaxable, nextNumber, initialNumber = null, initialIssueDate = null }: {
  jobId: string; defaultTaxableDate: string; minDate: string; maxDate: string; today: string; showTaxable: boolean; nextNumber: string;
  /** Znovu vystavení upravené faktury (neplátce): stejné číslo a datum. */
  initialNumber?: string | null; initialIssueDate?: string | null;
}) {
  const router = useRouter();
  const [taxable, setTaxable] = useState(initialIssueDate && initialIssueDate < defaultTaxableDate ? initialIssueDate : defaultTaxableDate);
  const [issueDate, setIssueDate] = useState(initialIssueDate ?? today);
  const [number, setNumber] = useState<string | null>(initialNumber && initialNumber !== nextNumber ? initialNumber : null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="card space-y-3 p-4">
      {showTaxable && (
        <div>
          <label className="label" htmlFor="duzp">Datum zdanitelného plnění (DUZP)</label>
          <input id="duzp" type="date" className="field max-w-56" value={taxable} min={minDate} max={maxDate} onChange={(e) => setTaxable(e.target.value)} />
          <p className="mt-1 text-[13px] text-muted">Obvykle den dokončení práce. Předvyplnili jsme konec termínu zakázky. Fakturu – daňový doklad vystavte do 15 dnů od tohoto dne.</p>
          <LateDuzp taxable={taxable} today={today} />
        </div>
      )}
      {!showTaxable && <IssueDateField id="vystaveni" today={today} value={issueDate} onChange={setIssueDate} />}
      <ManualNumberField id="cislo" label="Číslo faktury" nextNumber={nextNumber} value={number} onChange={setNumber} />
      <p className="text-[13px] text-muted">{showTaxable
        ? "Po vystavení dostane faktura číslo a poté ji již nebude možné změnit ani smazat – jen opravit opravným dokladem."
        : "Po vystavení dostane faktura číslo. Dokud není zaplacená, můžete ji ještě upravit nebo smazat."}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" disabled={pending || (number !== null && !!manualNumberError(number))} onClick={() => {
          setError(null);
          start(async () => {
            const res = await createInvoice(jobId, taxable, number ?? "", showTaxable || issueDate === today ? "" : issueDate);
            if (!res.ok) return setError(res.error);
            pushEvent("invoice_create", { invoice_source: "job" });
            router.push(`/app/doklady/${res.id}`);
          });
        }}>
          {pending ? "Vystavuji…" : "Vystavit fakturu"}
        </button>
        {error && <p className="text-[13px] font-medium text-warn" role="alert">{error}</p>}
      </div>
    </div>
  );
}

/**
 * Datum vystavení pro neplátce DPH: dnes, nebo zpětně/dopředu v rámci letošního roku – např. zapomenutá faktura.
 * Plátce ho nevidí (daňový doklad nese skutečný den vystavení).
 */
export function IssueDateField({ id, today, value, onChange }: { id: string; today: string; value: string; onChange: (v: string) => void }) {
  const year = today.slice(0, 4);
  const other = value !== today;
  return (
    <div>
      <label className="label" htmlFor={id}>Datum vystavení</label>
      <input id={id} type="date" className="field max-w-56" value={value} min={`${year}-01-01`} max={`${year}-12-31`} required
        onChange={(e) => onChange(e.target.value || today)} aria-describedby={`${id}-hint`} />
      <p id={`${id}-hint`} className="mt-1 text-[13px] text-muted">
        {other
          ? "Faktura bude mít toto datum vystavení i plnění a splatnost se spočítá od něj. Číslo se přidělí další v řadě – chcete-li jiné, zadejte ho ručně."
          : `Obvykle dnes. Zapomenutou fakturu můžete vystavit s jiným datem v roce ${year}.`}
      </p>
    </div>
  );
}

/**
 * Číslo dokladu: standardně automaticky z řady (ukáže, jaké bude), na kliknutí jde zadat ručně –
 * např. když firma pokračuje v číslování z jiného programu. value null = automaticky.
 */
export function ManualNumberField({ id, label, nextNumber, value, onChange }: {
  id: string; label: string; nextNumber: string; value: string | null; onChange: (v: string | null) => void;
}) {
  if (value === null) {
    return (
      <p className="text-[14px]" data-testid="cislo-auto">
        {label}: {nextNumber ? <span className="num font-semibold">{nextNumber}</span> : "přidělí se"} <span className="text-muted">(automaticky z řady)</span>{" "}
        <button type="button" className="font-semibold text-accent underline underline-offset-2" onClick={() => onChange("")}>Zadat ručně</button>
      </p>
    );
  }
  const err = value.trim() ? manualNumberError(value) : null;
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="flex flex-wrap items-center gap-3">
        <input id={id} className="field num max-w-56" value={value} maxLength={30} autoComplete="off" spellCheck={false}
          placeholder={nextNumber || "např. FV-2026-045"} onChange={(e) => onChange(e.target.value)} aria-invalid={!!err} aria-describedby={`${id}-hint`} />
        <button type="button" className="text-[14px] text-muted underline underline-offset-2 hover:text-ink" onClick={() => onChange(null)}>Automaticky</button>
      </div>
      <p id={`${id}-hint`} className={`mt-1 text-[13px] ${err ? "font-medium text-warn" : "text-muted"}`} role={err ? "alert" : undefined}>
        {err ?? "Číslo musí být jedinečné. Z číslic se udělá variabilní symbol. Když odpovídá řadě (např. FV-2026-045), další automatické číslo naváže za ním."}
      </p>
    </div>
  );
}

/** Upozornění na zmeškanou lhůtu 15 dnů od DUZP (faktura plátce DPH). */
export function LateDuzp({ taxable, today }: { taxable: string; today: string }) {
  const late = lateTaxDocumentWarning(taxable, today);
  if (!late) return null;
  return <p data-testid="duzp-lhuta" className="mt-2 rounded-lg bg-warn-soft px-3 py-2 text-[13px] text-warn" role="status">{late}</p>;
}

/** Zálohová faktura: % z ceny s DPH nebo pevná částka, výsledek se ukazuje hned. */
export function IssueAdvanceForm({ jobId, gross, grossLabel, nextNumber }: { jobId: string; gross: number; grossLabel: string; nextNumber: string }) {
  const router = useRouter();
  const [number, setNumber] = useState<string | null>(null);
  const [kind, setKind] = useState<"percent" | "amount">("percent");
  const [value, setValue] = useState("30");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  let amount: { ok: boolean; text: string };
  try {
    const n = parseInput(value);
    const a = advanceAmount(gross, kind === "percent" ? { percentBp: n } : { amount: n });
    amount = { ok: true, text: formatCzk(a) };
  } catch (e) {
    amount = { ok: false, text: e instanceof Error ? e.message : "Neplatná výše" };
  }

  return (
    <div className="card space-y-4 p-4">
      <p className="text-[14px] text-muted">Cena zakázky {grossLabel}: <span className="num font-semibold text-ink">{formatCzk(gross)}</span></p>
      <div className="grid grid-cols-2 gap-2 sm:max-w-80">
        {([["percent", "V procentech"], ["amount", "Částkou v Kč"]] as const).map(([k, label]) => (
          <button key={k} type="button" onClick={() => { setKind(k); setValue(k === "percent" ? "30" : ""); }}
            className={`btn ${kind === k ? "bg-ink text-white" : "border border-line bg-white"}`}>{label}</button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="adv">{kind === "percent" ? "Záloha (%)" : "Záloha (Kč)"}</label>
          <input id="adv" className="field num w-40 text-right" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d,.]/g, ""))} />
        </div>
        <div className="pb-1">
          <p className="text-[12px] text-muted">Záloha k úhradě</p>
          <p className={`num font-display text-[22px] font-extrabold ${amount.ok ? "" : "text-warn text-[14px] font-medium"}`}>{amount.text}</p>
        </div>
      </div>
      <ManualNumberField id="cislo-zf" label="Číslo zálohové faktury" nextNumber={nextNumber} value={number} onChange={setNumber} />
      <p className="text-[13px] text-muted">Zálohová faktura není daňový doklad. Po zaplacení se plátci DPH vystaví daňový doklad k přijaté platbě a na konečné faktuře se záloha odečte.</p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" disabled={pending || !amount.ok || (number !== null && !!manualNumberError(number))} onClick={() => {
          setError(null);
          start(async () => {
            const res = await createAdvance(jobId, { kind, value }, number ?? "");
            if (!res.ok) return setError(res.error);
            pushEvent("invoice_create", { invoice_source: "advance" });
            router.push(`/app/doklady/${res.id}`);
          });
        }}>
          {pending ? "Vystavuji…" : "Vystavit zálohovou fakturu"}
        </button>
        {error && <p className="text-[13px] font-medium text-warn" role="alert">{error}</p>}
      </div>
    </div>
  );
}
