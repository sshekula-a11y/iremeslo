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
