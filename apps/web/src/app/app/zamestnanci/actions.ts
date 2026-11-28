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

export async function addEmployee(form: FormData) {
  const company = await requireStaff();
  const v = schema.parse({
    name: form.get("name"),
    phone: form.get("phone") ?? "",
    rate_hour: String(form.get("rate_hour") ?? ""),
    rate_day: String(form.get("rate_day") ?? ""),
  });
  const supabase = await createClient();
  const { error } = await supabase.from("employees").insert({
    company_id: company.id,
    name: v.name,
    phone: v.phone || null,
    rate_hour: fromHundredths(Math.max(0, parseInput(v.rate_hour))),
    rate_day: fromHundredths(Math.max(0, parseInput(v.rate_day))),
  });
  if (error) throw new Error("Nepodařilo se uložit.");
  revalidatePath("/app/zamestnanci");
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
