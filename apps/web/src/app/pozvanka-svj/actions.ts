"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SVJ_COOKIE } from "@/lib/svj";

const TOKEN = /^[0-9a-f]{64}$/;

/** Přijetí pozvánky do výboru SVJ přihlášeným uživatelem; dům se rovnou otevře. */
export async function acceptSvjInvitation(form: FormData) {
  const token = String(form.get("t") ?? "");
  if (!TOKEN.test(token)) redirect("/pozvanka-svj?chyba=1");
  const supabase = await createClient();
  const { data: svjId, error } = await supabase.rpc("svj_accept_invitation", { p_token: token });
  if (error || typeof svjId !== "string") {
    const m = error?.message ?? "";
    redirect(`/pozvanka-svj?t=${token}&chyba=${m.includes("jiný e-mail") ? "email" : m.includes("limit") ? "limit" : "1"}`);
  }
  (await cookies()).set(SVJ_COOKIE, svjId, { path: "/", httpOnly: true, sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 * 365 });
  redirect("/dum");
}

/** Odhlášení z jiného účtu a návrat k pozvánce. */
export async function signOutToSvjInvitation(form: FormData) {
  const token = String(form.get("t") ?? "");
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(TOKEN.test(token) ? `/pozvanka-svj?t=${token}` : "/prihlaseni");
}
