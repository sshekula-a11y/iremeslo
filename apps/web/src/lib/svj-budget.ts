import "server-only";
import { createClient } from "@/lib/supabase/server";
import { toHundredths } from "@/lib/money";
import { COST_CATEGORY, INCOME_CATEGORY, type EntryKind } from "@/lib/svj-labels";

export type BudgetLine = { kind: EntryKind; category: string; planned: number; actual: number; hasPlan: boolean };
export type UnitShare = { id: string; label: string; owner: string; num: number | null; den: number | null; yearly: number; monthly: number; actual: number };
export type BudgetData = {
  year: number; years: number[]; lines: BudgetLine[];
  plan: { naklad: number; prijem: number }; actual: { naklad: number; prijem: number };
  units: UnitShare[]; sharesComplete: boolean;
};

/** Rozpočet SVJ na rok: plán a skutečnost po kategoriích (v setinách Kč) a rozpočítání nákladů na jednotky podle podílu. */
export async function loadBudget(svjId: string, year: number): Promise<BudgetData> {
  const supabase = await createClient();
  const [{ data: sum, error }, { data: units }] = await Promise.all([
    supabase.rpc("svj_budget_summary", { p_svj: svjId, p_year: year }),
    supabase.from("svj_units").select("id, label, share_num, share_den, svj_people(name, role)").eq("svj_id", svjId).limit(2000),
  ]);
  if (error) throw new Error(error.message);
  const raw = (sum ?? { lines: [], years: [] }) as { lines: { kind: EntryKind; category: string; planned: string | number; actual: string | number; has_plan: boolean }[]; years: number[] };
  const order = (k: EntryKind) => Object.keys(k === "prijem" ? INCOME_CATEGORY : COST_CATEGORY);
  const lines: BudgetLine[] = raw.lines
    .map((l) => ({ kind: l.kind, category: l.category, planned: toHundredths(l.planned), actual: toHundredths(l.actual), hasPlan: l.has_plan }))
    .sort((a, b) => (a.kind === b.kind ? order(a.kind).indexOf(a.category) - order(b.kind).indexOf(b.category) : a.kind === "naklad" ? -1 : 1));
  const total = (k: EntryKind, f: "planned" | "actual") => lines.filter((l) => l.kind === k).reduce((s, l) => s + l[f], 0);
  const plan = { naklad: total("naklad", "planned"), prijem: total("prijem", "planned") };
  const actual = { naklad: total("naklad", "actual"), prijem: total("prijem", "actual") };
  type U = { id: string; label: string; share_num: number | null; share_den: number | null; svj_people: { name: string; role: string }[] };
  const list = ((units ?? []) as unknown as U[]).sort((a, b) => a.label.localeCompare(b.label, "cs", { numeric: true }));
  const part = (amount: number, u: U) => (u.share_num && u.share_den ? Math.round((amount * u.share_num) / u.share_den) : 0);
  return {
    year, lines, plan, actual,
    years: [...new Set([...(raw.years ?? []), year])].sort((a, b) => b - a),
    units: list.map((u) => {
      const yearly = part(plan.naklad, u);
      return {
        id: u.id, label: u.label, num: u.share_num, den: u.share_den,
        owner: u.svj_people.filter((p) => p.role !== "najemnik").map((p) => p.name).join(", "),
        yearly, monthly: Math.round(yearly / 12), actual: part(actual.naklad, u),
      };
    }),
    sharesComplete: list.length > 0 && list.every((u) => u.share_num && u.share_den),
  };
}

export const pct = (actual: number, planned: number) => (planned > 0 ? Math.round((actual / planned) * 100) : null);
