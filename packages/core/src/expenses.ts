/**
 * Součty výdajů (účtenek) za období: celkem s DPH, bez DPH, DPH, po kategoriích a po sazbách DPH.
 * Vstup jsou řádky z databáze (částky jako text „1210.00“), výpočet v haléřích bez desetinných čísel.
 * Výdaj bez rozpisu DPH se počítá jako „bez DPH = celá částka“ a v součtu po sazbách je zvlášť („bez rozpisu“).
 */
import type { Money } from "./money.ts";

export interface ExpenseRowInput {
  total: string | number;
  vat_base?: string | number | null;
  vat?: string | number | null;
  vat_rows?: { rate: number; base: number; vat: number }[] | null;
  category: string;
  currency?: string;
}

export interface ExpenseSummary {
  count: number;
  /** jen doklady v CZK (cizí měny se nesčítají) */
  czkCount: number;
  gross: Money;
  base: Money;
  vat: Money;
  byCategory: { category: string; count: number; gross: Money; base: Money; vat: Money }[];
  byRate: { rate: number; base: Money; vat: Money }[];
  /** součet dokladů bez rozpisu DPH (s DPH) */
  withoutBreakdown: Money;
}

/** "1 210,50" / "1210.5" / 1210.5 → 121050 haléřů (bez float chyb). */
export function hundredths(v: string | number | null | undefined): Money {
  if (v === null || v === undefined || v === "") return 0;
  const s = String(v).trim().replace(/\s/g, "").replace(",", ".");
  const m = /^(-)?(\d*)(?:\.(\d{0,2})\d*)?$/.exec(s);
  if (!m) return 0;
  return (m[1] ? -1 : 1) * (Number(m[2] || "0") * 100 + Number((m[3] ?? "").padEnd(2, "0") || "0"));
}

/** Bez DPH a DPH jednoho výdaje: z rozpisu po sazbách, jinak ze součtů, jinak celá částka bez DPH. */
export function expenseNet(r: ExpenseRowInput): { gross: Money; base: Money; vat: Money; rows: { rate: number; base: Money; vat: Money }[] } {
  const gross = hundredths(r.total);
  const rows = (r.vat_rows ?? []).map((x) => ({ rate: x.rate, base: hundredths(x.base), vat: hundredths(x.vat) }));
  if (rows.length) return { gross, base: rows.reduce((t, x) => t + x.base, 0), vat: rows.reduce((t, x) => t + x.vat, 0), rows };
  if (r.vat_base != null && r.vat != null && r.vat_base !== "" && r.vat !== "") return { gross, base: hundredths(r.vat_base), vat: hundredths(r.vat), rows };
  return { gross, base: gross, vat: 0, rows };
}

export function summarizeExpenses(list: ExpenseRowInput[]): ExpenseSummary {
  const s: ExpenseSummary = { count: list.length, czkCount: 0, gross: 0, base: 0, vat: 0, byCategory: [], byRate: [], withoutBreakdown: 0 };
  const cats = new Map<string, ExpenseSummary["byCategory"][number]>();
  const rates = new Map<number, ExpenseSummary["byRate"][number]>();
  for (const r of list) {
    if ((r.currency ?? "CZK") !== "CZK") continue;
    const n = expenseNet(r);
    s.czkCount++; s.gross += n.gross; s.base += n.base; s.vat += n.vat;
    const c = cats.get(r.category) ?? { category: r.category, count: 0, gross: 0, base: 0, vat: 0 };
    c.count++; c.gross += n.gross; c.base += n.base; c.vat += n.vat;
    cats.set(r.category, c);
    if (!n.rows.length) s.withoutBreakdown += n.gross;
    for (const x of n.rows) {
      const t = rates.get(x.rate) ?? { rate: x.rate, base: 0, vat: 0 };
      t.base += x.base; t.vat += x.vat;
      rates.set(x.rate, t);
    }
  }
  s.byCategory = [...cats.values()].sort((a, b) => b.gross - a.gross);
  s.byRate = [...rates.values()].sort((a, b) => b.rate - a.rate);
  return s;
}

/** Období výdajů z adresy: „2026-11“ (měsíc), „2026-Q4“ (čtvrtletí), „2026“ (rok). Neplatné → aktuální měsíc. */
export function expensePeriod(param: string | null | undefined, today: string): { key: string; from: string; to: string; label: string; kind: "month" | "quarter" | "year" } {
  const MONTHS = ["leden", "únor", "březen", "duben", "květen", "červen", "červenec", "srpen", "září", "říjen", "listopad", "prosinec"];
  const last = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const p = (n: number) => String(n).padStart(2, "0");
  const ok = (y: number) => y >= 2000 && y <= Number(today.slice(0, 4)) + 1;
  let m = /^(\d{4})-(\d{2})$/.exec(param ?? "");
  if (m && ok(Number(m[1])) && Number(m[2]) >= 1 && Number(m[2]) <= 12) {
    const y = Number(m[1]), mo = Number(m[2]);
    return { key: `${y}-${p(mo)}`, from: `${y}-${p(mo)}-01`, to: `${y}-${p(mo)}-${last(y, mo)}`, label: `${MONTHS[mo - 1]} ${y}`, kind: "month" };
  }
  m = /^(\d{4})-Q([1-4])$/.exec(param ?? "");
  if (m && ok(Number(m[1]))) {
    const y = Number(m[1]), q = Number(m[2]);
    return { key: `${y}-Q${q}`, from: `${y}-${p(q * 3 - 2)}-01`, to: `${y}-${p(q * 3)}-${last(y, q * 3)}`, label: `${q}. čtvrtletí ${y}`, kind: "quarter" };
  }
  m = /^(\d{4})$/.exec(param ?? "");
  if (m && ok(Number(m[1]))) return { key: m[1]!, from: `${m[1]}-01-01`, to: `${m[1]}-12-31`, label: `rok ${m[1]}`, kind: "year" };
  return expensePeriod(today.slice(0, 7), today);
}

/** Náklad výdaje pro zakázku: plátce DPH bez DPH (DPH si odečte), neplátce celá zaplacená částka. Cizí měna se nepočítá. */
export function expenseJobCost(r: ExpenseRowInput, vatPayer: boolean): Money {
  if ((r.currency ?? "CZK") !== "CZK") return 0;
  const n = expenseNet(r);
  return vatPayer ? n.base : n.gross;
}
