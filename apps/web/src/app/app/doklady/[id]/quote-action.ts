"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Pošle vystavenou nabídku zákazníkovi ke schválení (e-mailem, nebo jen vytvoří odkaz). */
export async function sendQuoteLink(documentId: string, email: string): Promise<{ ok: true; link: string; emailed: boolean } | { ok: false; error: string }> {
  await requireStaff();
  if (!UUID.test(documentId)) return { ok: false, error: "Neplatný doklad." };
  const mail = email.trim();
  if (mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return { ok: false, error: "Zkontrolujte e-mail zákazníka." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("send_quote", { p_document: documentId, p_email: mail || null });
  if (error || !data) {
    const m = error?.message ?? "";
    if (m.includes("rozhodl")) return { ok: false, error: "Zákazník už o nabídce rozhodl." };
    if (m.includes("e-mail")) return { ok: false, error: "Zkontrolujte e-mail zákazníka." };
    if (m.includes("jen pro čtení")) return { ok: false, error: "Účet je v režimu jen pro čtení." };
    if (m.includes("příliš mnoho")) return { ok: false, error: "Dnes už jste poslali hodně nabídek, zkuste to zítra." };
    return { ok: false, error: "Nabídku se nepodařilo odeslat." };
  }
  const r = data as { link: string; emailed: boolean; job_id?: string };
  // E-mail zadaný při odeslání si zapamatujeme u zákazníka, pokud tam ještě žádný není (příště se předvyplní).
  if (mail) {
    const { data: doc } = await supabase.from("documents").select("client_id").eq("id", documentId).maybeSingle();
    if (doc?.client_id) await supabase.from("clients").update({ email: mail.toLowerCase() }).eq("id", doc.client_id).is("email", null);
  }
  revalidatePath(`/app/doklady/${documentId}`);
  revalidatePath("/app/zakazky");
  return { ok: true, link: r.link, emailed: r.emailed };
}

export async function cancelQuoteLink(documentId: string): Promise<void> {
  await requireStaff();
  if (!UUID.test(documentId)) return;
  const supabase = await createClient();
  await supabase.rpc("cancel_quote_link", { p_document: documentId });
  revalidatePath(`/app/doklady/${documentId}`);
}

/** Zapne nebo vypne automatické připomínky zákazníkovi u nabídky poslané e-mailem. */
export async function setQuoteReminders(documentId: string, on: boolean): Promise<{ ok: boolean; error?: string }> {
  await requireStaff();
  if (!UUID.test(documentId)) return { ok: false, error: "Neplatný doklad." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_quote_reminders", { p_document: documentId, p_on: on });
  if (error) return { ok: false, error: error.message.includes("jen pro čtení") ? "Účet je v režimu jen pro čtení." : "Nastavení se nepodařilo uložit." };
  revalidatePath(`/app/doklady/${documentId}`);
  return { ok: true };
}
