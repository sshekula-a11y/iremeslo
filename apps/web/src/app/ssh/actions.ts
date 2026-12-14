"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { czAccountToIban, formatIban } from "@iremeslo/core";
import { requireAdmin } from "@/lib/admin";

export type AdminState = { ok?: boolean; error?: string; message?: string };

const uuid = z.string().uuid();
const reason = z.string().trim().min(3, "Uveďte důvod (alespoň 3 znaky).").max(300);

function fail(e: { message?: string } | null, fallback: string): AdminState {
  const m = e?.message ?? "";
  // Hlášky z databázových funkcí jsou česky a srozumitelné, ostatní nahradíme obecnou.
  return { error: /^[a-zěščřžýáíéůúťďň ]/i.test(m) && m.length < 120 ? m.charAt(0).toUpperCase() + m.slice(1) + "." : fallback };
}

function refresh(companyId?: string) {
  revalidatePath("/ssh", "layout");
  if (companyId) revalidatePath(`/ssh/firmy/${companyId}`);
}

export async function setUserBanned(_: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const p = z.object({ user: uuid, banned: z.enum(["true", "false"]), reason, company: z.string().optional() }).safeParse({
    user: form.get("user"), banned: form.get("banned"), reason: form.get("reason"), company: form.get("company") ?? undefined,
  });
  if (!p.success) return { error: p.error.issues[0]?.message };
  const { error } = await supabase.rpc("admin_set_user_banned", { p_user: p.data.user, p_banned: p.data.banned === "true", p_reason: p.data.reason });
  if (error) return fail(error, "Nepodařilo se uložit.");
  refresh(p.data.company);
  return { ok: true, message: p.data.banned === "true" ? "Uživatel je zablokovaný." : "Uživatel je odblokovaný." };
}

export async function setReadOnly(_: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const p = z.object({ company: uuid, value: z.enum(["true", "false"]), reason }).safeParse({
    company: form.get("company"), value: form.get("value"), reason: form.get("reason"),
  });
  if (!p.success) return { error: p.error.issues[0]?.message };
  const { error } = await supabase.rpc("admin_set_read_only", { p_company: p.data.company, p_value: p.data.value === "true", p_reason: p.data.reason });
  if (error) return fail(error, "Nepodařilo se uložit.");
  refresh(p.data.company);
  return { ok: true, message: p.data.value === "true" ? "Firma je jen pro čtení." : "Firma může znovu zapisovat." };
}

export async function setSubscription(_: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const p = z.object({
    company: uuid,
    plan: z.string().min(1),
    status: z.enum(["trialing", "active", "past_due", "canceled"]),
    period_end: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
    interval: z.enum(["", "month", "year"]),
    note: z.string().trim().max(300),
  }).safeParse(Object.fromEntries(["company", "plan", "status", "period_end", "interval", "note"].map((k) => [k, String(form.get(k) ?? "")])));
  if (!p.success) return { error: "Zkontrolujte údaje." };
  const v = p.data;
  const { error } = await supabase.rpc("admin_set_subscription", {
    p_company: v.company, p_plan: v.plan, p_status: v.status, p_period_end: v.period_end || null, p_interval: v.interval || null, p_note: v.note,
  });
  if (error) return fail(error, "Nepodařilo se uložit.");
  refresh(v.company);
  return { ok: true, message: "Tarif uložen." };
}

export async function recordPayment(_: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const p = z.object({
    company: uuid,
    amount: z.string().trim().regex(/^\d+([.,]\d{1,2})?$/, "Zadejte částku, např. 199 nebo 1999,00."),
    paid_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Vyplňte datum platby."),
    plan: z.string().min(1),
    interval: z.enum(["month", "year"]),
    note: z.string().trim().max(300),
  }).safeParse(Object.fromEntries(["company", "amount", "paid_on", "plan", "interval", "note"].map((k) => [k, String(form.get(k) ?? "")])));
  if (!p.success) return { error: p.error.issues[0]?.message };
  const v = p.data;
  const { data, error } = await supabase.rpc("admin_record_payment", {
    p_company: v.company, p_amount: v.amount.replace(",", "."), p_paid_on: v.paid_on, p_plan: v.plan, p_interval: v.interval, p_note: v.note,
  });
  if (error) return fail(error, "Platbu se nepodařilo zapsat.");
  refresh(v.company);
  const [y, m, d] = String(data).split("-");
  return { ok: true, message: `Platba zapsána, předplatné do ${Number(d)}. ${Number(m)}. ${y}.` };
}

// ---------------------------------------------------------------------------
// E-maily (Resend). Klíč jde rovnou do trezoru Supabase Vault, zpátky se nikdy nezobrazí.
// ---------------------------------------------------------------------------

export async function saveEmailSettings(_: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const key = String(form.get("api_key") ?? "").trim();
  const siteUrl = String(form.get("site_url") ?? "").trim();
  const mailFrom = String(form.get("mail_from") ?? "").trim();
  const { error } = await supabase.rpc("admin_set_email_settings", {
    p_api_key: key || null,
    p_site_url: siteUrl || null,
    p_mail_from: mailFrom || null,
  });
  if (error) return fail(error, "Nastavení se nepodařilo uložit.");
  revalidatePath("/ssh/emaily");
  return { ok: true, message: key ? "Uloženo, klíč je v trezoru." : "Uloženo." };
}

export async function sendTestEmail(_: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const to = z.string().trim().email("Zadejte platný e-mail.").safeParse(form.get("to"));
  if (!to.success) return { error: to.error.issues[0]?.message };
  const { data, error } = await supabase.rpc("admin_send_test_email", { p_to: to.data });
  if (error) return fail(error, "E-mail se nepodařilo odeslat.");
  revalidatePath("/ssh/emaily");
  if (data !== true) return { error: "Nejdřív uložte klíč Resend." };
  return { ok: true, message: "Odesláno. Za několik sekund obnovte stránku, v přehledu uvidíte odpověď Resendu." };
}

export async function verifyUserEmail(_: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const user = uuid.safeParse(form.get("user"));
  if (!user.success) return { error: "Neplatný uživatel." };
  const { error } = await supabase.rpc("admin_verify_user", { p_user: user.data });
  if (error) return fail(error, "Nepodařilo se uložit.");
  revalidatePath("/ssh/emaily");
  revalidatePath("/ssh/uzivatele");
  return { ok: true, message: "Účet je aktivní." };
}

// ---------------------------------------------------------------------------
// Veřejné poptávky
// ---------------------------------------------------------------------------

export async function setInquiryStatus(_: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const p = z.object({ id: uuid, status: z.enum(["open", "closed", "hidden"]) }).safeParse({ id: form.get("id"), status: form.get("status") });
  if (!p.success) return { error: "Neplatný požadavek." };
  const { error } = await supabase.rpc("admin_set_inquiry_status", { p_id: p.data.id, p_status: p.data.status });
  if (error) return fail(error, "Nepodařilo se uložit.");
  revalidatePath("/ssh/poptavky");
  revalidatePath("/poptavky");
  return { ok: true, message: p.data.status === "open" ? "Zveřejněno." : p.data.status === "hidden" ? "Skryto." : "Uzavřeno." };
}

export async function saveAiLimits(_: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const receipts = Number(form.get("receipts"));
  const chat = Number(form.get("chat"));
  if (!Number.isInteger(receipts) || !Number.isInteger(chat) || receipts < 0 || chat < 0 || receipts > 100000 || chat > 100000) return { error: "Zadejte celá čísla 0–100 000." };
  const { error } = await supabase.rpc("admin_set_ai_limits", { p_receipts: receipts, p_chat: chat });
  if (error) return fail(error, "Limity se nepodařilo uložit.");
  revalidatePath("/ssh/ai");
  return { ok: true, message: "Limity uloženy." };
}

export async function setContactHandled(_: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const id = Number(form.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { error: "Neplatná zpráva." };
  const { error } = await supabase.rpc("admin_contact_handled", { p_id: id, p_handled: form.get("handled") === "true" });
  if (error) return fail(error, "Zprávu se nepodařilo upravit.");
  revalidatePath("/ssh/zpravy");
  return { ok: true, message: "Uloženo." };
}

export async function setErrorHandled(_: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const id = Number(form.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { error: "Neplatný záznam." };
  const { error } = await supabase.rpc("admin_error_handled", { p_id: id, p_handled: form.get("handled") === "true" });
  if (error) return fail(error, "Záznam se nepodařilo upravit.");
  revalidatePath("/ssh/chyby");
  return { ok: true, message: "Uloženo." };
}

export async function setReviewStatus(_: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "");
  if (!uuid.safeParse(id).success || !["published", "hidden"].includes(status)) return { error: "Neplatný požadavek." };
  const r = reason.safeParse(form.get("reason"));
  if (!r.success) return { error: r.error.issues[0]?.message };
  const { error } = await supabase.rpc("admin_review_status", { p_id: id, p_status: status, p_reason: r.data });
  if (error) return fail(error, "Nepodařilo se uložit.");
  revalidatePath("/ssh/hodnoceni");
  return { ok: true, message: status === "hidden" ? "Skryto." : "Zveřejněno." };
}

// ---------------------------------------------------------------------------
// Předplatné převodem: účet pro platby, potvrzení přijaté platby k objednávce
// ---------------------------------------------------------------------------

export async function setBillingAccount(_: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const account = String(form.get("account") ?? "").trim().replace(/\s/g, "");
  let iban: string;
  try { iban = czAccountToIban(account); } catch { return { error: "Zadejte číslo účtu ve tvaru 123456789/0800." }; }
  const { error } = await supabase.rpc("admin_set_billing_account", { p_account: account, p_iban: iban });
  if (error) return fail(error, "Účet se nepodařilo uložit.");
  refresh();
  return { ok: true, message: `Uloženo: ${account} (${formatIban(iban)})` };
}

export async function confirmOrder(_: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const p = z.object({ order: z.coerce.number().int().positive(), paid_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Zadejte datum platby."),
    amount: z.string().trim().min(1, "Zadejte přijatou částku.") }).safeParse({
    order: form.get("order"), paid_on: form.get("paid_on"), amount: form.get("amount"),
  });
  if (!p.success) return { error: p.error.issues[0]?.message };
  const amount = Number(p.data.amount.replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(amount) || amount <= 0) return { error: "Zadejte přijatou částku." };
  const { data, error } = await supabase.rpc("admin_confirm_order", { p_order: p.data.order, p_paid_on: p.data.paid_on, p_amount: amount });
  if (error) return fail(error, "Platbu se nepodařilo potvrdit.");
  refresh();
  const r = data as { doc_number: string; period_end: string };
  return { ok: true, message: `Zaplaceno – doklad ${r.doc_number}, předplatné do ${r.period_end.split("-").reverse().map(Number).join(". ")}. Firmě odešel e-mail.` };
}

export async function cancelOrder(_: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const order = Number(form.get("order"));
  if (!Number.isInteger(order) || order <= 0) return { error: "Neplatná objednávka." };
  const { error } = await supabase.rpc("admin_cancel_order", { p_order: order });
  if (error) return fail(error, "Nepodařilo se zrušit.");
  refresh();
  return { ok: true, message: "Výzva zrušena." };
}
