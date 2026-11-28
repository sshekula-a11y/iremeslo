"use server";

import { createClient } from "@/lib/supabase/server";

export type ReviewState = { ok?: boolean; error?: string };

/** Hodnocení firmy odkazem z e-mailu zákazníka (token je jediné ověření; databáze ověří vybranou nabídku). */
export async function submitReview(_: ReviewState, form: FormData): Promise<ReviewState> {
  const token = String(form.get("t") ?? "");
  const rating = Number(form.get("rating"));
  if (!/^[0-9a-f]{64}$/.test(token)) return { error: "Odkaz je neplatný." };
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Zvolte počet hvězdiček." };
  const text = String(form.get("text") ?? "").trim().slice(0, 1000);
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_review", { p_token: token, p_rating: rating, p_text: text, p_show_name: form.get("show_name") === "on" });
  if (error) {
    if (error.message.includes("upravit")) return { error: "Hodnocení už nejde upravit (od napsání uplynulo víc než 60 dní)." };
    if (error.message.includes("vybrali")) return { error: "Hodnotit lze jen firmu, jejíž nabídku jste vybrali." };
    return { error: "Hodnocení se nepodařilo uložit. Zkuste to prosím znovu." };
  }
  return { ok: true };
}
