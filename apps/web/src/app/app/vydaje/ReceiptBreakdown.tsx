"use client";

import { formatCzk, vatFromGross, type VatRate } from "@iremeslo/core";
import { toHundredths } from "@/lib/money";
import type { ExpenseFields, VatRowField } from "./actions";
import { aresStatusClass, useAres } from "@/lib/use-ares";

const RATES = ["21", "12", "0"] as const;
const toField = (h: number) => (h / 100).toFixed(2).replace(".", ",");

/**
 * Rozpis účtenky: DPH po sazbách (jak je na dokladu), cena bez DPH / DPH / s DPH a odběratel.
 * Plátci DPH rozpis slouží k odpočtu, neplátci jen pro přehled (do nákladů jde celá částka).
 */
export function ReceiptBreakdown({ f, set, vatPayer, ownIco }: {
  f: ExpenseFields;
  set: <K extends keyof ExpenseFields>(k: K, v: ExpenseFields[K]) => void;
  vatPayer: boolean;
  ownIco: string | null;
}) {
  const rows = f.vatRows;
  const { status: aresBuyer, onIcoInput: onBuyerIco } = useAres((c) => set("buyerName", c.name));
  const setRow = (i: number, patch: Partial<VatRowField>) => set("vatRows", rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const total = toHundredths(f.total);
  const base = rows.reduce((t, r) => t + toHundredths(r.base), 0);
  const vat = rows.reduce((t, r) => t + toHundredths(r.vat), 0);
  const gross = base + vat;
  const mismatch = rows.length > 0 && total > 0 && Math.abs(gross - total) > 100;
  const unusedRate = RATES.find((r) => !rows.some((x) => x.rate === r));
  /** Celková částka → základ a DPH v jedné sazbě (když na účtence rekapitulace není). */
  const split = (rate: VatRate) => {
    const r = vatFromGross(total, rate);
    set("vatRows", [{ rate: String(rate), base: toField(r.base), vat: toField(r.vat) }]);
  };
  const foreignBuyer = !!f.buyerIco && !!ownIco && f.buyerIco !== ownIco;

  return (
    <section className="card space-y-3 p-4" aria-labelledby="rozpis">
      <div>
        <h2 id="rozpis" className="font-semibold">Rozpis ceny a DPH</h2>
        <p className="text-[14px] text-muted">
          {vatPayer
            ? "Podle rekapitulace na dokladu – základ a DPH po sazbách se použijí pro odpočet DPH."
            : "Jen pro přehled – nejste plátce DPH, do nákladů jde celá zaplacená částka."}
        </p>
      </div>

      {rows.length > 0 && (
        <ul className="space-y-2" aria-label="DPH po sazbách">
          {rows.map((r, i) => (
            <li key={i} className="grid grid-cols-[5.5rem_1fr_1fr_auto] items-end gap-2">
              <div>
                <label className="label" htmlFor={`vr-rate-${i}`}>Sazba</label>
                <select id={`vr-rate-${i}`} className="field" value={r.rate} onChange={(e) => setRow(i, { rate: e.target.value })}>
                  {RATES.map((x) => <option key={x} value={x} disabled={x !== r.rate && rows.some((y) => y.rate === x)}>{x} %</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor={`vr-base-${i}`}>Bez DPH</label>
                <input id={`vr-base-${i}`} className="field num" inputMode="decimal" value={r.base}
                  onChange={(e) => setRow(i, { base: e.target.value })}
                  onBlur={() => { if (!r.vat && r.base) setRow(i, { vat: toField(Math.round(toHundredths(r.base) * Number(r.rate) / 100)) }); }} />
              </div>
              <div>
                <label className="label" htmlFor={`vr-vat-${i}`}>DPH</label>
                <input id={`vr-vat-${i}`} className="field num" inputMode="decimal" value={r.vat} onChange={(e) => setRow(i, { vat: e.target.value })} />
              </div>
              <button type="button" className="mb-1 flex size-10 items-center justify-center rounded-xl text-muted hover:bg-paper hover:text-warn"
                aria-label={`Odebrat sazbu ${r.rate} %`} onClick={() => set("vatRows", rows.filter((_, j) => j !== i))}>✕</button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        {rows.length === 0 && total > 0 && <>
          <button type="button" className="btn-ghost min-h-10 px-3 text-[14px]" onClick={() => split(21)}>Rozpočítat 21 %</button>
          <button type="button" className="btn-ghost min-h-10 px-3 text-[14px]" onClick={() => split(12)}>Rozpočítat 12 %</button>
        </>}
        {unusedRate && rows.length < 3 && (
          <button type="button" className="btn-ghost min-h-10 px-3 text-[14px]"
            onClick={() => set("vatRows", [...rows, { rate: unusedRate, base: "", vat: "" }])}>+ Sazba DPH</button>
        )}
      </div>

      <dl className="grid grid-cols-3 gap-2 rounded-[10px] bg-paper p-3 text-center ring-1 ring-line" aria-label="Souhrn">
        <div><dt className="text-[12px] text-muted">Bez DPH</dt><dd className="num font-semibold">{rows.length ? formatCzk(base) : total ? formatCzk(total) : "—"}</dd></div>
        <div><dt className="text-[12px] text-muted">DPH</dt><dd className="num font-semibold">{rows.length ? formatCzk(vat) : total ? formatCzk(0) : "—"}</dd></div>
        <div><dt className="text-[12px] text-muted">S DPH</dt><dd className="num font-semibold">{total ? formatCzk(total) : rows.length ? formatCzk(gross) : "—"}</dd></div>
      </dl>
      {mismatch && (
        <p role="alert" className="rounded-[10px] bg-warn-soft px-3 py-2 text-[14px] text-warn">
          Rozpis dává {formatCzk(gross)}, ale zaplaceno je {formatCzk(total)}. Zkontrolujte částky.
        </p>
      )}

      <div className="grid gap-3 border-t border-line pt-3 sm:grid-cols-[1fr_10rem]">
        <div>
          <label className="label" htmlFor="e-buyer">Odběratel na dokladu (nepovinné)</label>
          <input id="e-buyer" className="field" value={f.buyerName} onChange={(e) => set("buyerName", e.target.value)} maxLength={200} placeholder="Komu je doklad vystaven" />
        </div>
        <div>
          <label className="label" htmlFor="e-buyer-ico">IČO odběratele</label>
          <input id="e-buyer-ico" className="field num" inputMode="numeric" value={f.buyerIco}
            onChange={(e) => { const ico = e.target.value.replace(/\D/g, "").slice(0, 8); set("buyerIco", ico); onBuyerIco(ico); }} />
          {(aresBuyer.loading || aresBuyer.message) && (
            <p className={`mt-1 text-[13px] ${aresStatusClass(aresBuyer)}`} role="status">{aresBuyer.loading ? "Načítám z ARES…" : aresBuyer.message}</p>
          )}
        </div>
      </div>
      {foreignBuyer && (
        <p role="alert" className="rounded-[10px] bg-warn-soft px-3 py-2 text-[14px] text-warn">
          Doklad je vystavený na jiné IČO ({f.buyerIco}), ne na vaši firmu ({ownIco}). Do nákladů si ho dát nejde – požádejte prodejce o doklad na vaše IČO.
        </p>
      )}
    </section>
  );
}
