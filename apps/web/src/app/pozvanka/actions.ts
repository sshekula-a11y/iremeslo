"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Přijetí pozvánky přihlášeným uživatelem; firma se rovnou otevře. */
export async function acceptInvitation(form: FormData) {
  const token = String(form.get("t") ?? "");
  if (!/^[0-9a-f]{40,64}$/.test(token)) redirect("/pozvanka?chyba=1");
  const supabase = await createClient();
  const { data: companyId, error } = await supabase.rpc("accept_invitation", { p_token: token });
  if (error || typeof companyId !== "string") {
    redirect(`/pozvanka?t=${token}&chyba=${error?.message.includes("jiný e-mail") ? "email" : "1"}`);
  }
  (await cookies()).set("firma", companyId, { path: "/", httpOnly: true, sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 * 365 });
  redirect("/app?vitejte=1");
}

/** Odhlášení z jiného účtu a návrat k pozvánce. */
export async function signOutToInvitation(form: FormData) {
  const token = String(form.get("t") ?? "");
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(/^[0-9a-f]{40,64}$/.test(token) ? `/pozvanka?t=${token}` : "/prihlaseni");
}
