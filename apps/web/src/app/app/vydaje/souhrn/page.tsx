import type { Metadata } from "next";
import Link from "next/link";
import { formatCzk } from "@iremeslo/core";
import { requireStaff } from "@/lib/data";
import { todayInPrague } from "@/lib/calendar";
import { formatDate } from "@/lib/format";
import { CATEGORY_LABEL } from "@/lib/expenses";
import { expenseExportData } from "./data";
import { SummaryExport } from "./SummaryExport";

export const metadata: Metadata = { title: "Souhrn výdajů pro účetní" };

const MONTHS = ["leden", "únor", "březen", "duben", "květen", "červen", "červenec", "srpen", "září", "říjen", "listopad", "prosinec"];

/** Souhrn účtenek za měsíc / čtvrtletí / rok: součty po kategoriích a sazbách DPH, seznam dokladů a stažení. */
export default async function ExpenseSummaryPage({ searchParams }: PageProps<"/app/vydaje/souhrn">) {
  const company = await requireStaff();
  const sp = await searchParams;
  const today = todayInPrague();
  const d = await expenseExportData(company.id, typeof sp.obdobi === "string" ? sp.obdobi : null, today);
  const sum = d.summary;
  const y = Number(today.slice(0, 4)), mo = Number(today.slice(5, 7));
  const opts = [
    ...Array.from({ length: 12 }, (_, i) => { const t = new Date(Date.UTC(y, mo - 1 - i, 1)); return { key: `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`, label: `${MONTHS[t.getUTCMonth()]} ${t.getUTCFullYear()}` }; }),
    ...[y, y - 1].flatMap((yy) => [4, 3, 2, 1].filter((q) => yy < y || q <= Math.ceil(mo / 3)).map((q) => ({ key: `${yy}-Q${q}`, label: `${q}. čtvrtletí ${yy}` }))),
    ...[y, y - 1, y - 2].map((yy) => ({ key: String(yy), label: `celý rok ${yy}` })),
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <Link href={`/app/vydaje?obdobi=${d.period.key}`} className="text-[14px] text-muted hover:text-ink">← Výdaje</Link>
        <h1 className="font-display text-[24px] font-extrabold">Souhrn výdajů pro účetní</h1>
        <p className="text-[14px] text-muted">Účtenky a přijaté faktury za zvolené období – součty, DPH po sazbách a soubory na jedno stažení.</p>
      </div>

      <form className="card flex flex-wrap items-end gap-3 p-4" aria-label="Období">
        <div className="min-w-0 flex-1">
          <label className="label" htmlFor="obdobi">Období</label>
          <select id="obdobi" name="obdobi" className="field" defaultValue={d.period.key}>
            {!opts.some((o) => o.key === d.period.key) && <option value={d.period.key}>{d.period.label}</option>}
            {opts.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
        </div>
        <button className="btn-dark">Zobrazit</button>
      </form>

      <section className="card space-y-4 p-4" aria-label="Souhrn">
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-[10px] bg-paper p-3 ring-1 ring-line"><p className="text-[13px] text-muted">Celkem s DPH</p><p className="num font-display text-[22px] font-extrabold">{formatCzk(sum.gross)}</p></div>
          <div className="rounded-[10px] bg-paper p-3 ring-1 ring-line"><p className="text-[13px] text-muted">Bez DPH</p><p className="num font-display text-[22px] font-extrabold">{formatCzk(sum.base)}</p></div>
          <div className="rounded-[10px] bg-paper p-3 ring-1 ring-line"><p className="text-[13px] text-muted">DPH</p><p className="num font-display text-[22px] font-extrabold">{formatCzk(sum.vat)}</p></div>
        </div>
        <p className="text-[14px] text-muted">{d.period.label} · {d.rows.length} {d.rows.length === 1 ? "doklad" : d.rows.length >= 2 && d.rows.length <= 4 ? "doklady" : "dokladů"}{sum.czkCount < sum.count ? ` (${sum.count - sum.czkCount} v cizí měně nejsou v součtech)` : ""}</p>
        {d.rows.length > 0 ? <SummaryExport periodKey={d.period.key} /> : <p className="text-[14px]">Za toto období nejsou žádné výdaje.</p>}
      </section>

      {sum.byCategory.length > 0 && (
        <section className="card p-4" aria-labelledby="kat">
          <h2 id="kat" className="mb-2 font-semibold">Podle kategorií</h2>
          <table className="w-full text-[14px]">
            <thead><tr className="text-left text-[13px] text-muted"><th className="py-1 font-medium">Kategorie</th><th className="hidden text-right font-medium sm:table-cell">Dokladů</th><th className="text-right font-medium">Bez DPH</th><th className="hidden text-right font-medium sm:table-cell">DPH</th><th className="text-right font-medium">S DPH</th></tr></thead>
            <tbody className="num">
              {sum.byCategory.map((c) => (
                <tr key={c.category} className="border-t border-line"><td className="py-1.5 font-sans">{CATEGORY_LABEL[c.category] ?? c.category}</td><td className="hidden text-right sm:table-cell">{c.count}</td><td className="text-right">{formatCzk(c.base)}</td><td className="hidden text-right sm:table-cell">{formatCzk(c.vat)}</td><td className="text-right font-semibold">{formatCzk(c.gross)}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {(sum.byRate.length > 0 || sum.withoutBreakdown > 0) && (
        <section className="card p-4" aria-labelledby="dph">
          <h2 id="dph" className="mb-2 font-semibold">DPH po sazbách</h2>
          <ul className="num space-y-1 text-[14px]">
            {sum.byRate.map((r) => <li key={r.rate} className="flex justify-between gap-3"><span className="font-sans">{r.rate} %</span><span>základ {formatCzk(r.base)} · DPH {formatCzk(r.vat)}</span></li>)}
            {sum.withoutBreakdown > 0 && <li className="flex justify-between gap-3 text-muted"><span className="font-sans">Bez rozpisu DPH</span><span>{formatCzk(sum.withoutBreakdown)} s DPH</span></li>}
          </ul>
          {company.vatPayer && sum.withoutBreakdown > 0 && <p className="mt-2 text-[13px] text-warn">U dokladů bez rozpisu doplňte základ a DPH, jinak se DPH nedá odečíst.</p>}
        </section>
      )}

      {d.rows.length > 0 && (
        <section className="card p-0" aria-labelledby="doklady">
          <h2 id="doklady" className="px-4 pt-4 font-semibold">Doklady</h2>
          <ul className="divide-y divide-line">
            {d.rows.map((r) => (
              <li key={r.id}>
                <Link href={`/app/vydaje/${r.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-paper">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{r.supplier}</span>
                    <span className="block truncate text-[13px] text-muted">{formatDate(r.date)}{r.number ? ` · č. ${r.number}` : ""} · {r.category}{r.rates ? ` · DPH ${r.rates}` : ""}{r.file ? "" : " · bez souboru"}</span>
                  </span>
                  <span className="num shrink-0 font-semibold">{r.currency === "CZK" ? formatCzk(r.gross) : `${(r.gross / 100).toFixed(2).replace(".", ",")} ${r.currency}`}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
