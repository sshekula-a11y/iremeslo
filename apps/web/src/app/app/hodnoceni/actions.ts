"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export type ReplyState = { ok?: boolean; error?: string };

export async function replyReview(_: ReplyState, form: FormData): Promise<ReplyState> {
  const company = await requireStaff();
  const id = String(form.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id)) return { error: "Neplatné hodnocení." };
  const reply = String(form.get("reply") ?? "").trim().slice(0, 1000);
  const supabase = await createClient();
  const { error } = await supabase.rpc("reply_review", { p_company: company.id, p_review: id, p_reply: reply });
  if (error) return { error: error.message.includes("oprávnění") ? "Odpovídat může jen majitel nebo administrátor firmy." : "Odpověď se nepodařilo uložit." };
  revalidatePath("/app/hodnoceni");
  return { ok: true };
}
