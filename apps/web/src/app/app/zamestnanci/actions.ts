"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { fromHundredths, parseInput } from "@/lib/money";

const schema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40),
  rate_hour: z.string(),
  rate_day: z.string(),
});

export type AddEmployeeState = { ok?: boolean; error?: string; message?: string };

/** Nový zaměstnanec. Chyby vrací jako text – formulář zůstane vyplněný. */
export async function addEmployee(_: AddEmployeeState, form: FormData): Promise<AddEmployeeState> {
  const company = await requireStaff();
  const parsed = schema.safeParse({
    name: form.get("name"),
    phone: form.get("phone") ?? "",
    rate_hour: String(form.get("rate_hour") ?? ""),
    rate_day: String(form.get("rate_day") ?? ""),
  });
  if (!parsed.success) return { error: "Vyplňte jméno (nejvýš 120 znaků)." };
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("employees").insert({
    company_id: company.id,
    name: v.name,
    phone: v.phone || null,
    rate_hour: fromHundredths(Math.max(0, parseInput(v.rate_hour))),
    rate_day: fromHundredths(Math.max(0, parseInput(v.rate_day))),
  });
  if (error) return { error: "Zaměstnance se nepodařilo uložit. Zkuste to prosím znovu." };
  revalidatePath("/app/zamestnanci");
  return { ok: true, message: `Přidáno: ${v.name}` };
}

export type InviteState = { ok?: boolean; error?: string; message?: string };

/** Pozvánka e-mailem (jen majitel); volitelně k existující kartě zaměstnance. */
export async function inviteMember(_: InviteState, form: FormData): Promise<InviteState> {
  const company = await requireStaff();
  if (company.role !== "owner") return { error: "Zvát může jen majitel firmy." };
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const role = String(form.get("role") ?? "worker");
  const employee = String(form.get("employee") ?? "");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Zadejte platný e-mail." };
  if (!["worker", "office"].includes(role)) return { error: "Vyberte roli." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("invite_member", {
    p_company: company.id, p_email: email, p_role: role, p_employee: /^[0-9a-f-]{36}$/.test(employee) ? employee : null,
  });
  if (error) {
    const m = error.message;
    if (m.includes("už do firmy patří")) return { error: "Tento e-mail už do firmy patří." };
    if (m.includes("tarif dovoluje")) {
      const max = m.replace(/\D+/g, "");
      return { error: `Váš tarif dovoluje nejvýš ${max} ${max === "1" ? "uživatele" : "uživatelů"}. Víc uživatelů mají tarify Profi (až 5) a Firma (neomezeně).` };
    }
    if (m.includes("pracovníky v aplikaci")) return { error: "Pracovníky v aplikaci mají tarify Profi a Firma. Tarif Start je pro jednoho uživatele." };
    if (m.includes("příliš mnoho")) return { error: "Dnes už jste poslali hodně pozvánek, zkuste to zítra." };
    return { error: "Pozvánku se nepodařilo odeslat." };
  }
  revalidatePath("/app/zamestnanci");
  const sent = (data as { email_sent?: boolean } | null)?.email_sent;
  return { ok: true, message: sent === false ? "Pozvánka je založená, ale e-mail se nepodařilo odeslat." : `Pozvánka odešla na ${email}.` };
}

export async function cancelInvite(form: FormData) {
  const company = await requireStaff();
  const id = String(form.get("id") ?? "");
  if (company.role !== "owner" || !/^[0-9a-f-]{36}$/.test(id)) return;
  const supabase = await createClient();
  await supabase.rpc("cancel_invitation", { p_company: company.id, p_id: id });
  revalidatePath("/app/zamestnanci");
}

export type EmployeeState = { ok?: boolean; error?: string; message?: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Úprava karty zaměstnance (jméno, telefon, sazby). Přístup do aplikace se tu nemění. */
export async function updateEmployee(_: EmployeeState, form: FormData): Promise<EmployeeState> {
  const company = await requireStaff();
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return { error: "Neplatný zaměstnanec." };
  const v = schema.safeParse({
    name: form.get("name") ?? "", phone: form.get("phone") ?? "",
    rate_hour: String(form.get("rate_hour") ?? ""), rate_day: String(form.get("rate_day") ?? ""),
  });
  if (!v.success) return { error: "Vyplňte jméno (nejvýš 120 znaků)." };
  const supabase = await createClient();
  const { error } = await supabase.from("employees").update({
    name: v.data.name,
    phone: v.data.phone || null,
    rate_hour: fromHundredths(Math.max(0, parseInput(v.data.rate_hour))),
    rate_day: fromHundredths(Math.max(0, parseInput(v.data.rate_day))),
  }).eq("id", id).eq("company_id", company.id);
  if (error) return { error: error.message.includes("jen pro čtení") ? "Účet je v režimu jen pro čtení." : "Změny se nepodařilo uložit." };
  revalidatePath("/app/zamestnanci");
  return { ok: true, message: "Uloženo." };
}

/**
 * Smazání karty. Zaměstnance, který je v zakázkách nebo výkazech hodin, smazat nejde (kalkulace a historie
 * by se rozbily) – ten se jen vyřadí: v nových zakázkách se nenabízí, ve starých zůstane.
 */
export async function deleteEmployee(_: EmployeeState, form: FormData): Promise<EmployeeState> {
  const company = await requireStaff();
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return { error: "Neplatný zaměstnanec." };
  const supabase = await createClient();
  const { data: e } = await supabase.from("employees").select("user_id").eq("id", id).eq("company_id", company.id).maybeSingle();
  if (!e) return { error: "Zaměstnanec nenalezen." };
  if (e.user_id) return { error: "Zaměstnanec má přístup do aplikace – nejdřív mu ho odeberte." };
  const { error } = await supabase.from("employees").delete().eq("id", id).eq("company_id", company.id);
  if (error) {
    if (error.code === "23503") {
      const { error: e2 } = await supabase.from("employees").update({ active: false }).eq("id", id).eq("company_id", company.id);
      if (e2) return { error: "Zaměstnance se nepodařilo vyřadit." };
      revalidatePath("/app/zamestnanci");
      return { ok: true, message: "Zaměstnanec je v zakázkách, proto jsme ho jen vyřadili – v nových zakázkách se nenabízí, ve starých zůstává." };
    }
    return { error: "Zaměstnance se nepodařilo smazat." };
  }
  revalidatePath("/app/zamestnanci");
  return { ok: true, message: "Smazáno." };
}

/** Vyřadit / vrátit zaměstnance (vyřazený se v nových zakázkách nenabízí). */
export async function setEmployeeActive(form: FormData) {
  const company = await requireStaff();
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("employees").update({ active: form.get("active") === "1" }).eq("id", id).eq("company_id", company.id);
  revalidatePath("/app/zamestnanci");
}

/** Majitel odebere pracovníkovi přístup do aplikace (karta zaměstnance a jeho zakázky zůstanou). */
export async function removeAccess(_: EmployeeState, form: FormData): Promise<EmployeeState> {
  const company = await requireStaff();
  if (company.role !== "owner") return { error: "Přístup může odebrat jen majitel firmy." };
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return { error: "Neplatný zaměstnanec." };
  const supabase = await createClient();
  const { data: e } = await supabase.from("employees").select("user_id").eq("id", id).eq("company_id", company.id).maybeSingle();
  if (!e?.user_id) return { error: "Zaměstnanec přístup nemá." };
  const { data: removed, error } = await supabase.from("memberships").delete()
    .eq("company_id", company.id).eq("user_id", e.user_id).neq("role", "owner").select("user_id");
  if (error || !removed?.length) return { error: "Přístup se nepodařilo odebrat (majitele odebrat nejde)." };
  await supabase.from("employees").update({ user_id: null }).eq("id", id).eq("company_id", company.id);
  revalidatePath("/app/zamestnanci");
  return { ok: true, message: "Přístup odebrán – do aplikace se už nepřihlásí." };
}
