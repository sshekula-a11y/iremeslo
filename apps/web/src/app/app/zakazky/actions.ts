"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { fromHundredths, parseInput } from "@/lib/money";
import type { JobDraft } from "./types";

const num = (s: string) => fromHundredths(parseInput(s));
const optNum = (s: string) => (s.trim() === "" ? "" : num(s));

const draftSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1, "Vyplňte název zakázky").max(200),
  status: z.enum(["inquiry", "quote_sent", "approved", "in_progress", "done", "invoiced", "paid", "rejected"]),
  clientId: z.string(),
  newClientName: z.string().trim().max(200),
  newClientPhone: z.string().trim().max(40),
  newClientEmail: z.string().trim().max(254).refine((v) => v === "" || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Zkontrolujte e-mail zákazníka.").optional().default(""),
  siteAddress: z.string().trim().max(300),
  dateFrom: z.string(),
  dateTo: z.string(),
  vatMode: z.enum(["standard", "reverse_charge", "non_payer"]),
  vatRate: z.union([z.literal(0), z.literal(12), z.literal(21)]),
  discountKind: z.enum(["", "percent", "amount"]),
  discountValue: z.string(),
  note: z.string().max(4000),
  work: z.array(z.object({ description: z.string().max(300), qty: z.string(), qtyActual: z.string().optional().default(""), unit: z.string().max(12), unitPrice: z.string(), extra: z.boolean().optional() })).max(200),
  materials: z
    .array(
      z.object({
        description: z.string().max(300), qty: z.string(), qtyActual: z.string(), unit: z.string().max(12),
        purchasePrice: z.string(), salePrice: z.string(), billable: z.boolean(), extra: z.boolean().optional(),
      }),
    )
    .max(200),
  labor: z.array(z.object({ employeeId: z.string().uuid("Vyberte pracovníka"), qty: z.string(), qtyActual: z.string(), unit: z.enum(["hod", "den"]), rate: z.string(), extra: z.boolean().optional() })).max(100),
  expenses: z.array(z.object({ description: z.string().max(300), qty: z.string(), qtyActual: z.string(), unitPrice: z.string(), extra: z.boolean().optional() })).max(200),
});

export type SaveResult = { ok: true; id: string } | { ok: false; error: string };

export async function saveJob(draft: JobDraft): Promise<SaveResult> {
  const company = await requireStaff();
  const parsed = draftSchema.safeParse(draft);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Neplatná data" };
  const d = parsed.data;
  if (d.dateFrom && d.dateTo && d.dateTo < d.dateFrom) return { ok: false, error: "Datum „do“ nesmí být dřívější než „od“." };

  const payload = {
    id: d.id ?? "",
    title: d.title,
    // Stav uložené zakázky formulář nemění (mění se sám: nabídka, přijetí, faktura, platba, tlačítko Hotovo) –
    // jinak by uložení se starým stavem z formuláře přepsalo novější stav v databázi.
    ...(d.id ? {} : { status: d.status }),
    client_id: d.clientId,
    new_client_name: d.clientId ? "" : d.newClientName,
    new_client_phone: d.newClientPhone,
    new_client_email: d.clientId ? "" : d.newClientEmail.toLowerCase(),
    site_address: d.siteAddress,
    date_from: d.dateFrom,
    date_to: d.dateTo,
    vat_mode: d.vatMode,
    vat_rate: d.vatMode === "standard" ? d.vatRate : 0,
    discount_kind: d.discountKind,
    discount_value: d.discountKind ? num(d.discountValue) : "",
    note: d.note,
    work: d.work
      .filter((w) => w.description.trim() || parseInput(w.qty))
      .map((w) => ({ description: w.description.trim() || "Práce", qty: num(w.qty), qty_actual: w.extra ? "" : optNum(w.qtyActual), unit: w.unit, unit_price: num(w.unitPrice), extra: !!w.extra })),
    materials: d.materials
      .filter((m) => m.description.trim() || parseInput(m.qty))
      .map((m) => ({
        description: m.description.trim() || "Materiál", qty_planned: num(m.qty), qty_actual: optNum(m.qtyActual), unit: m.unit,
        purchase_price: num(m.purchasePrice), sale_price: num(m.salePrice), billable: m.billable, extra: !!m.extra,
      })),
    labor: d.labor.map((l) => ({ employee_id: l.employeeId, qty_planned: num(l.qty), qty_actual: optNum(l.qtyActual), unit: l.unit, rate: num(l.rate), extra: !!l.extra })),
    expenses: d.expenses
      .filter((e) => e.description.trim() || parseInput(e.unitPrice))
      .map((e) => ({ description: e.description.trim() || "Výdaj", qty_planned: num(e.qty), qty_actual: optNum(e.qtyActual), unit_price: num(e.unitPrice), extra: !!e.extra })),
  };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_job", { p_company: company.id, p_job: payload });
  if (error) return { ok: false, error: "Zakázku se nepodařilo uložit: " + error.message };
  revalidatePath("/app/zakazky");
  revalidatePath("/app");
  return { ok: true, id: String(data) };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Tlačítko Hotovo: zakázka dokončena; zpět se vrátí do stavu před dokončením. Vyfakturovanou ani zaplacenou nemění. */
export async function setJobDone(jobId: string, done: boolean): Promise<{ ok: boolean; error?: string }> {
  await requireStaff();
  if (!UUID_RE.test(jobId)) return { ok: false, error: "Neplatná zakázka." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_job_done", { p_job: jobId, p_done: done });
  if (error) {
    const m = error.message;
    return { ok: false, error: m.includes("jen pro čtení") ? "Účet je v režimu jen pro čtení." : m.includes("vyfakturovan") ? "Zakázka je už vyfakturovaná nebo zaplacená." : "Stav se nepodařilo změnit." };
  }
  revalidatePath("/app/zakazky");
  revalidatePath(`/app/zakazky/${jobId}`);
  revalidatePath("/app");
  return { ok: true };
}

const JOB_STATUS = z.enum(["inquiry", "quote_sent", "approved", "in_progress", "done", "invoiced", "paid", "rejected"]);

function jobRpcError(message: string, fallback: string): string {
  if (message.includes("jen pro čtení")) return "Účet je v režimu jen pro čtení.";
  if (message.includes("oprávnění")) return "Na tuto změnu nemáte oprávnění.";
  if (/faktur|stav/.test(message)) return message.charAt(0).toUpperCase() + message.slice(1) + ".";
  return fallback;
}

/** Ruční změna stavu zakázky. „Vyfakturováno“ a „Zaplaceno“ hlídá databáze podle faktury. */
export async function setJobStatus(jobId: string, status: string): Promise<{ ok: boolean; error?: string }> {
  await requireStaff();
  if (!UUID_RE.test(jobId)) return { ok: false, error: "Neplatná zakázka." };
  const st = JOB_STATUS.safeParse(status);
  if (!st.success) return { ok: false, error: "Neznámý stav zakázky." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_job_status", { p_job: jobId, p_status: st.data });
  if (error) return { ok: false, error: jobRpcError(error.message, "Stav se nepodařilo změnit.") };
  revalidatePath("/app/zakazky");
  revalidatePath(`/app/zakazky/${jobId}`);
  revalidatePath("/app");
  return { ok: true };
}

/**
 * Smazání zakázky: položky, fotky a zprávy zmizí, koncepty dokladů taky.
 * Vystavené doklady (faktury, nabídky, smlouvy) zůstanou v Dokladech bez zakázky.
 */
export async function deleteJob(jobId: string): Promise<{ ok: true; kept: number } | { ok: false; error: string }> {
  await requireStaff();
  if (!UUID_RE.test(jobId)) return { ok: false, error: "Neplatná zakázka." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delete_job", { p_job: jobId });
  if (error) return { ok: false, error: jobRpcError(error.message, "Zakázku se nepodařilo smazat.") };
  const r = data as { paths: string[]; kept_documents: number };
  if (r.paths?.length) await supabase.storage.from("files").remove(r.paths).catch(() => undefined);
  revalidatePath("/app/zakazky");
  revalidatePath("/app/doklady");
  revalidatePath("/app/faktury");
  revalidatePath("/app/kalendar");
  revalidatePath("/app");
  return { ok: true, kept: r.kept_documents ?? 0 };
}
