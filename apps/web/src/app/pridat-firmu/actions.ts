"use server";

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { isValidIco, normalizeIco } from "@iremeslo/core";
import { createClient } from "@/lib/supabase/server";
import { lookupAres } from "@/lib/ares";
import { checkIco } from "@/lib/ico-check";
import { TERMS_VERSION } from "@/lib/legal";

export type FirmPreview = { ok: true; ico: string; name: string; address: string } | { ok: false; error: string };

const PREVIEW_ERRORS = {
  invalid: "IČO není platné – má 8 číslic a kontrolní číslici. Zkontrolujte ho.",
  not_found: "Firmu s tímto IČO jsme v ARES nenašli. Zkontrolujte číslo.",
  unavailable: "ARES (registr firem) teď neodpovídá. Zkuste to prosím za chvíli.",
  limit: "Zkoušeli jste teď hodně IČO najednou. Zkuste to prosím za pár minut.",
} as const;

/** Název a sídlo firmy z ARES – formulář je ukáže hned po zadání IČO (bez přihlášení, s limitem na adresu). */
export async function previewFirm(raw: string): Promise<FirmPreview> {
  const digits = String(raw ?? "").replace(/\s+/g, "");
  if (!isValidIco(digits)) return { ok: false, error: PREVIEW_ERRORS.invalid };
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "neznámá";
  const r = await checkIco(digits, ip);
  if (!r.ok) return { ok: false, error: PREVIEW_ERRORS[r.reason] };
  if (r.check.ended) return { ok: false, error: "Podle ARES firma s tímto IČO už zanikla." };
  return { ok: true, ico: r.check.ico, name: r.check.name, address: r.check.address };
}

export type AddFirmState = { error?: string };

const schema = z.object({
  email: z.string().trim().toLowerCase().email("Zadejte platný e-mail"),
  password: z.string().min(8).max(72),
  ico: z.string().trim().refine((v) => isValidIco(v), "IČO není platné"),
});

/**
 * Dokončení „Přidat firmu“: účet už založila databáze z prohlížeče (signup_add_firm, migrace 112) s náhodným
 * heslem, které člověk nezná. Tady ho přihlásíme, uložíme souhlas s podmínkami, založíme firmu podle ARES,
 * zapneme veřejný profil a pošleme ho rovnou do formuláře profilu (logo, popis činnosti, fotky).
 */
export async function addFirm(_prev: AddFirmState, form: FormData): Promise<AddFirmState> {
  const parsed = schema.safeParse({ email: form.get("email"), password: form.get("password"), ico: form.get("ico") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Zkontrolujte údaje." };
  const { email, password } = parsed.data;
  const ico = normalizeIco(parsed.data.ico);

  const supabase = await createClient();
  const { error: loginError } = await supabase.auth.signInWithPassword({ email, password });
  if (loginError) return { error: "Účet je založený, ale přihlášení se nezdařilo. Heslo si nastavte odkazem, který jsme vám poslali e-mailem." };
  // Doklad o souhlasu s obchodními podmínkami (verze a čas) – stejně jako při registraci.
  await supabase.auth.updateUser({ data: { terms_version: TERMS_VERSION, terms_accepted_at: new Date().toISOString(), auto_account: true } });

  const ares = await lookupAres(ico);
  // ARES zrovna neodpovídá: firmu dokončí ručně na stránce zadání IČO (účet už má).
  if (!ares.ok) redirect("/registrace-firmy?vitejte=1&pridano=1");
  const a = ares.company;
  const { data: companyId, error } = await supabase.rpc("register_company", {
    p_name: a.name,
    p_ico: ico,
    p_dic: a.dic ? a.dic.toUpperCase() : "",
    p_street: a.street,
    p_city: a.city,
    p_zip: a.zip,
    p_vat_payer: Boolean(a.vatPayer && a.dic),
  });
  if (error || !companyId) redirect("/registrace-firmy?vitejte=1&pridano=1");
  const id = String(companyId);
  if (a.registerEntry) await supabase.from("companies").update({ register_entry: a.registerEntry }).eq("id", id);
  // Přidat firmu = být vidět: profil rovnou zveřejníme (ukáže se, až databáze ověří IČO v ARES).
  await supabase.rpc("save_company_profile", { p_company: id, p_published: true, p_about: "", p_show_phone: true, p_show_email: true });
  (await cookies()).set("firma", id, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect("/app/profil?pridano=1");
}
