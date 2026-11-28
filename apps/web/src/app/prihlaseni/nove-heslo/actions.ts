"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type NewPasswordState = { error?: string };

/** Nové heslo odkazem z e-mailu; po změně rovnou přihlásí (ostatní zařízení databáze odhlásí). */
export async function setNewPassword(_: NewPasswordState, form: FormData): Promise<NewPasswordState> {
  const token = String(form.get("t") ?? "");
  const password = String(form.get("password") ?? "");
  if (!/^[0-9a-f]{64}$/.test(token)) return { error: "Odkaz je neplatný." };
  if (password.length < 8) return { error: "Heslo musí mít alespoň 8 znaků." };
  if (new TextEncoder().encode(password).length > 72) return { error: "Heslo může mít nejvýše 72 znaků." };
  if (password !== String(form.get("password2") ?? "")) return { error: "Hesla se neshodují." };
  const supabase = await createClient();
  const { data: email, error } = await supabase.rpc("reset_password", { p_token: token, p_password: password });
  if (error || typeof email !== "string") {
    return { error: error?.message.includes("vypršel") ? "Odkaz už neplatí. Požádejte prosím o nový." : "Heslo se nepodařilo změnit. Zkuste to prosím znovu." };
  }
  const { error: loginError } = await supabase.auth.signInWithPassword({ email, password });
  if (loginError) redirect(`/prihlaseni?heslo=zmeneno&email=${encodeURIComponent(email)}`);
  redirect("/app");
}
