import type { Metadata } from "next";
import Link from "next/link";
import { formatCzk } from "@iremeslo/core";
import { requireSvj } from "@/lib/svj";
import { todayInPrague } from "@/lib/calendar";
import { toInput } from "@/lib/money";
import { loadBudget, pct, type BudgetLine } from "@/lib/svj-budget";
import { COST_CATEGORY, INCOME_CATEGORY, categoryLabel, type EntryKind } from "@/lib/svj-labels";
import { copyBudget, saveBudget } from "../../actions";
import { SvjForm } from "../../SvjForm";

export const metadata: Metadata = { title: "Rozpočet" };

function Bar({ value }: { value: number | null }) {
  if (value === null) return null;
  const over = value > 100;
  return (
    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
      <span className={`block h-full rounded-full ${over ? "bg-warn" : "bg-accent"}`} style={{ width: `${Math.min(value, 100)}%` }} />
    </span>
  );
}

function Table({ kind, lines, plan, actual }: { kind: EntryKind; lines: BudgetLine[]; plan: number; actual: number }) {
  const rows = lines.filter((l) => l.kind === kind);
  const total = pct(actual, plan);
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[30rem] text-[14px]" data-testid={`rozpocet-${kind}`}>
        <thead>
          <tr className="border-b border-line text-left text-[12px] font-semibold text-muted">
            <th className="px-4 py-2">{kind === "naklad" ? "Náklady" : "Příjmy"}</th>
            <th className="px-3 py-2 text-right">Plán</th>
            <th className="px-3 py-2 text-right">Skutečnost</th>
            <th className="px-4 py-2 text-right">Čerpání</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-center text-muted">Zatím bez plánu i skutečnosti.</td></tr>}
          {rows.map((l) => {
            const p = pct(l.actual, l.planned);
            return (
              <tr key={l.category}>
                <td className="px-4 py-2">{categoryLabel(l.kind, l.category)}</td>
                <td className="num px-3 py-2 text-right">{l.hasPlan ? formatCzk(l.planned) : "—"}</td>
                <td className="num px-3 py-2 text-right">{formatCzk(l.actual)}</td>
                <td className={`num px-4 py-2 text-right ${p !== null && p > 100 && kind === "naklad" ? "font-semibold text-warn" : ""}`}>{p === null ? "—" : `${p} %`}<Bar value={p} /></td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-line font-semibold">
            <td className="px-4 py-2">Celkem</td>
            <td className="num px-3 py-2 text-right">{formatCzk(plan)}</td>
            <td className="num px-3 py-2 text-right">{formatCzk(actual)}</td>
            <td className="num px-4 py-2 text-right" data-testid={`cerpani-${kind}`}>{total === null ? "—" : `${total} %`}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export default async function BudgetPage({ searchParams }: { searchParams: Promise<{ rok?: string }> }) {
  const svj = await requireSvj();
  const thisYear = Number(todayInPrague().slice(0, 4));
  const y = Number((await searchParams).rok);
  const year = Number.isInteger(y) && y >= 2000 && y <= thisYear + 2 ? y : thisYear;
  const b = await loadBudget(svj.id, year);
  const planned = (kind: EntryKind, category: string) => b.lines.find((l) => l.kind === kind && l.category === category && l.hasPlan)?.planned ?? 0;
  const hasPlan = b.lines.some((l) => l.hasPlan);
  const q = (r: number) => (r === thisYear ? "/dum/rozpocet" : `/dum/rozpocet?rok=${r}`);
  const withShare = b.units.filter((u) => u.num && u.den);

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
      <section className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-[26px] font-extrabold">Rozpočet {year}</h1>
            <p className="text-[14px] text-muted">Plán podle kategorií, skutečnost z <Link href={year === thisYear ? "/dum/naklady" : `/dum/naklady?rok=${year}`} className="font-semibold text-accent-ink underline">nákladů a příjmů</Link> a rozpočítání na jednotky podle podílu.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">
            <span className="flex gap-1 rounded-xl border border-line bg-white p-1">
              <Link href={q(year - 1)} className="rounded-lg px-2 py-1.5 text-muted hover:bg-paper" aria-label="Předchozí rok">←</Link>
              <span className="px-2 py-1.5">{year}</span>
              {year < thisYear + 2 && <Link href={q(year + 1)} className="rounded-lg px-2 py-1.5 text-muted hover:bg-paper" aria-label="Další rok">→</Link>}
            </span>
            <a href={`/dum/rozpocet/export?rok=${year}`} className="btn-ghost" data-testid="rozpocet-export">Stáhnout pro shromáždění (CSV)</a>
          </div>
        </div>
        <Table kind="naklad" lines={b.lines} plan={b.plan.naklad} actual={b.actual.naklad} />
        <Table kind="prijem" lines={b.lines} plan={b.plan.prijem} actual={b.actual.prijem} />
        <dl className="grid grid-cols-2 gap-2">
          <div className="card p-3"><dt className="text-[12px] font-semibold text-muted">Plánovaný výsledek</dt><dd className={`num font-display text-[18px] font-extrabold ${b.plan.prijem - b.plan.naklad < 0 ? "text-warn" : ""}`}>{formatCzk(b.plan.prijem - b.plan.naklad)}</dd></div>
          <div className="card p-3"><dt className="text-[12px] font-semibold text-muted">Skutečný výsledek</dt><dd className={`num font-display text-[18px] font-extrabold ${b.actual.prijem - b.actual.naklad < 0 ? "text-warn" : ""}`}>{formatCzk(b.actual.prijem - b.actual.naklad)}</dd></div>
        </dl>

        <div className="space-y-2">
          <h2 className="font-display text-[20px] font-extrabold">Rozpočítání nákladů na jednotky</h2>
          <p className="text-[14px] text-muted">Plánované náklady {formatCzk(b.plan.naklad)} rozdělené podle podílu na společných částech. Slouží jako podklad pro výši záloh – skutečný způsob rozúčtování určují stanovy a rozhodnutí shromáždění.</p>
          {b.units.length === 0 ? (
            <p className="card px-4 py-6 text-center text-muted">Nejdřív zapište <Link href="/dum/jednotky" className="font-semibold text-accent-ink underline">jednotky a jejich podíly</Link>.</p>
          ) : (
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[34rem] text-[14px]" data-testid="rozpocet-jednotky">
                <thead>
                  <tr className="border-b border-line text-left text-[12px] font-semibold text-muted">
                    <th className="px-4 py-2">Jednotka</th><th className="px-3 py-2">Podíl</th>
                    <th className="px-3 py-2 text-right">Ročně (plán)</th><th className="px-3 py-2 text-right">Měsíčně</th><th className="px-4 py-2 text-right">Skutečnost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {b.units.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-2"><span className="font-semibold">{u.label}</span>{u.owner && <span className="block text-[12px] text-muted">{u.owner}</span>}</td>
                      <td className="num px-3 py-2">{u.num && u.den ? `${u.num}/${u.den}` : <span className="text-warn">chybí</span>}</td>
                      <td className="num px-3 py-2 text-right">{u.num ? formatCzk(u.yearly) : "—"}</td>
                      <td className="num px-3 py-2 text-right font-semibold">{u.num ? formatCzk(u.monthly) : "—"}</td>
                      <td className="num px-4 py-2 text-right">{u.num ? formatCzk(u.actual) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {b.units.length > 0 && !b.sharesComplete && <p className="text-[13px] text-warn">{b.units.length - withShare.length} jednotek nemá zadaný podíl – doplňte ho u <Link href="/dum/jednotky" className="underline">jednotek</Link>.</p>}
        </div>
      </section>

      <aside className="card h-fit space-y-4 p-4" id="plan">
        <div>
          <h2 className="font-display text-[18px] font-extrabold">Plán na rok {year}</h2>
          <p className="text-[13px] text-muted">Částky v Kč za celý rok. Prázdné políčko = bez plánu.</p>
        </div>
        {!hasPlan && (
          <SvjForm action={copyBudget} submit={`Převzít plán z roku ${year - 1}`} testid="rozpocet-prevzit">
            <input type="hidden" name="year" value={year} />
          </SvjForm>
        )}
        <SvjForm action={saveBudget} submit="Uložit plán" testid="rozpocet-form">
          <input type="hidden" name="year" value={year} />
          {([["naklad", COST_CATEGORY, "Náklady"], ["prijem", INCOME_CATEGORY, "Příjmy"]] as const).map(([kind, cats, title]) => (
            <fieldset key={kind} className="space-y-2">
              <legend className="label">{title}</legend>
              {Object.entries(cats).map(([c, label]) => (
                <label key={c} className="flex items-center justify-between gap-2 text-[14px]">
                  <span>{label}</span>
                  <input name={`plan_${kind}_${c}`} defaultValue={toInput(planned(kind, c))} inputMode="decimal" className="field w-32 text-right" placeholder="0" aria-label={`${title}: ${label}`} />
                </label>
              ))}
            </fieldset>
          ))}
        </SvjForm>
      </aside>
    </div>
  );
}
