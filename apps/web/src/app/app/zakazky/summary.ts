import { summarizeJob, type Job, type JobSummary } from "@iremeslo/core";
import { parseInput } from "@/lib/money";
import type { JobDraft } from "./types";

/** Formulář → vstup pro výpočetní jádro (stejné vzorce jako v testech a kontrolním příkladu). */
export function draftToJob(d: JobDraft, minMarginPct: string, receipts = 0): Job {
  const opt = (s: string) => (s.trim() === "" ? null : parseInput(s));
  return {
    work: d.work.map((w) => ({ description: w.description, qty: parseInput(w.qty), qtyActual: opt(w.qtyActual ?? ""), unit: w.unit, unitPrice: parseInput(w.unitPrice), extra: !!w.extra })),
    materials: d.materials.map((m) => ({
      description: m.description,
      qtyPlanned: parseInput(m.qty),
      qtyActual: opt(m.qtyActual),
      unit: m.unit,
      purchasePrice: parseInput(m.purchasePrice),
      salePrice: parseInput(m.salePrice),
      billable: m.billable,
      extra: !!m.extra,
    })),
    labor: d.labor.map((l) => ({
      name: l.employeeId,
      employeeId: l.employeeId,
      qtyPlanned: parseInput(l.qty),
      qtyActual: opt(l.qtyActual),
      unit: l.unit,
      rate: parseInput(l.rate),
      extra: !!l.extra,
    })),
    expenses: d.expenses.map((e) => ({
      description: e.description,
      qtyPlanned: parseInput(e.qty),
      qtyActual: opt(e.qtyActual),
      unitPrice: parseInput(e.unitPrice),
      extra: !!e.extra,
    })),
    discount:
      d.discountKind === "percent"
        ? { kind: "percent", bp: Math.min(10_000, Math.max(0, parseInput(d.discountValue))) }
        : d.discountKind === "amount"
          ? { kind: "amount", amount: Math.max(0, parseInput(d.discountValue)) }
          : null,
    vatMode: d.vatMode,
    vatRate: d.vatRate,
    minMarginBp: parseInput(minMarginPct),
    receipts,
  };
}

/** Plán (původní kalkulace) i skutečnost (zapsaná množství + vícepráce = faktura). */
export function safeSummary(d: JobDraft, minMarginPct: string, receipts = 0): { summary: JobSummary | null; actual: JobSummary | null; error: string | null } {
  try {
    const job = draftToJob(d, minMarginPct, receipts);
    return { summary: summarizeJob(job, "plan"), actual: summarizeJob(job, "actual"), error: null };
  } catch (e) {
    return { summary: null, actual: null, error: e instanceof Error ? e.message : "Chyba výpočtu" };
  }
}
