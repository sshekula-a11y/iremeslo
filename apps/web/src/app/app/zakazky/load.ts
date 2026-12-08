import "server-only";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { toHundredths, toInput } from "@/lib/money";
import type { ActiveCompany } from "@/lib/data";
import type { AssetOption, CatalogOption, ClientOption, EmployeeOption, JobDraft } from "./types";
import { rateOf, type AssetRow } from "@/lib/assets";
import type { JobStatus } from "@/lib/labels";
import { expenseJobCost } from "@iremeslo/core";

const t = (v: string | number | null | undefined) => toInput(toHundredths(v));
const tOpt = (v: string | number | null | undefined) => (v === null || v === undefined ? "" : toInput(toHundredths(v)) || "0");

export interface JobOptions { clients: ClientOption[]; employees: EmployeeOption[]; catalog: CatalogOption[]; assets: AssetOption[] }

export async function loadOptions(companyId: string): Promise<JobOptions> {
  const supabase = await createClient();
  const [{ data: clients }, { data: employees }, { data: catalog }, { data: assets }] = await Promise.all([
    supabase.from("clients").select("id, name, email").eq("company_id", companyId).order("name"),
    supabase.from("employees").select("id, name, rate_hour, rate_day, active").eq("company_id", companyId).order("name"),
    supabase.from("catalog_items").select("kind, name, unit, purchase_price, sale_price").eq("company_id", companyId).eq("active", true).order("name"),
    supabase.from("assets").select("*").eq("company_id", companyId).eq("active", true).order("name"),
  ]);
  return {
    clients: (clients ?? []).map((c) => ({ id: c.id, name: c.name, email: c.email ?? "" })),
    employees: (employees ?? []).map((e) => ({ id: e.id, name: e.name, rateHour: String(e.rate_hour), rateDay: String(e.rate_day), active: e.active !== false })),
    catalog: (catalog ?? []).map((c) => ({
      kind: c.kind as CatalogOption["kind"], name: c.name, unit: c.unit, purchasePrice: String(c.purchase_price), salePrice: String(c.sale_price),
    })),
    assets: ((assets ?? []) as AssetRow[]).flatMap((a) => {
      try { return [{ label: `${a.name} (${a.unit})`, unit: a.unit, rate: toInput(rateOf(a).total) }]; } catch { return []; }
    }),
  };
}

export function emptyDraft(company: ActiveCompany): JobDraft {
  return {
    title: "",
    status: "inquiry",
    clientId: "",
    newClientName: "",
    newClientPhone: "",
    newClientEmail: "",
    siteAddress: "",
    dateFrom: "",
    dateTo: "",
    vatMode: company.vatPayer ? "standard" : "non_payer",
    vatRate: company.vatPayer ? (company.defaultVatRate === 12 ? 12 : 21) : 0,
    discountKind: "",
    discountValue: "",
    note: "",
    work: [{ key: "w0", description: "", qty: "", qtyActual: "", unit: "m²", unitPrice: "" }],
    materials: [],
    labor: [],
    expenses: [],
  };
}

export async function loadDraft(companyId: string, jobId: string): Promise<JobDraft> {
  const supabase = await createClient();
  const { data: j } = await supabase
    .from("jobs")
    .select(
      "id, number, title, status, client_id, site_address, date_from, date_to, vat_mode, vat_rate, discount_kind, discount_value, note," +
        "job_work_items(id, position, description, qty, qty_actual, unit, unit_price, extra)," +
        "job_materials(id, position, description, qty_planned, qty_actual, unit, purchase_price, sale_price, billable, extra)," +
        "job_labor(id, position, employee_id, qty_planned, qty_actual, unit, rate, extra)," +
        "job_expenses(id, position, description, qty_planned, qty_actual, unit_price, extra)",
    )
    .eq("company_id", companyId)
    .eq("id", jobId)
    .maybeSingle();
  if (!j) notFound();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const job = j as any;
  const byPos = (a: { position: number }, b: { position: number }) => a.position - b.position;

  return {
    id: job.id,
    number: job.number,
    title: job.title,
    status: job.status as JobStatus,
    clientId: job.client_id ?? "",
    newClientName: "",
    newClientPhone: "",
    newClientEmail: "",
    siteAddress: job.site_address ?? "",
    dateFrom: job.date_from ?? "",
    dateTo: job.date_to ?? "",
    vatMode: job.vat_mode,
    vatRate: job.vat_rate,
    discountKind: job.discount_kind ?? "",
    discountValue: job.discount_value === null ? "" : t(job.discount_value),
    note: job.note ?? "",
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    work: [...job.job_work_items].sort(byPos).map((w: any) => ({ key: w.id, description: w.description, qty: t(w.qty), qtyActual: tOpt(w.qty_actual), unit: w.unit, unitPrice: t(w.unit_price), extra: !!w.extra })),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    materials: [...job.job_materials].sort(byPos).map((m: any) => ({
      key: m.id, description: m.description, qty: t(m.qty_planned), qtyActual: tOpt(m.qty_actual), unit: m.unit,
      purchasePrice: t(m.purchase_price), salePrice: t(m.sale_price), billable: m.billable, extra: !!m.extra,
    })),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    labor: [...job.job_labor].sort(byPos).map((l: any) => ({
      key: l.id, employeeId: l.employee_id, qty: t(l.qty_planned), qtyActual: tOpt(l.qty_actual), unit: l.unit, rate: t(l.rate), extra: !!l.extra,
    })),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expenses: [...job.job_expenses].sort(byPos).map((e: any) => ({
      key: e.id, description: e.description, qty: t(e.qty_planned), qtyActual: tOpt(e.qty_actual), unitPrice: t(e.unit_price), extra: !!e.extra,
    })),
  };
}

export interface JobReceipt { id: string; supplier: string; date: string; total: string; cost: number }

/** Účtenky (výdaje) přiřazené k zakázce a jejich náklad pro zakázku (plátce bez DPH, neplátce s DPH). */
export async function loadJobReceipts(companyId: string, jobId: string, vatPayer: boolean): Promise<{ list: JobReceipt[]; total: number }> {
  const supabase = await createClient();
  const { data } = await supabase.from("expenses")
    .select("id, supplier_name, issue_date, total, vat_base, vat, vat_rows, category, currency")
    .eq("company_id", companyId).eq("job_id", jobId).order("issue_date").limit(500);
  const list = (data ?? []).map((e) => ({ id: e.id, supplier: e.supplier_name, date: e.issue_date, total: String(e.total), cost: expenseJobCost(e, vatPayer) }));
  return { list, total: list.reduce((t, r) => t + r.cost, 0) };
}
