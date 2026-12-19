"use server";

import { revalidatePath } from "next/cache";
import { requireCompany } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { PROFILE_BUCKET } from "@/lib/profile";

export type ProfileState = { ok?: boolean; error?: string };

/** Obnoví veřejnou stránku firmy (je v mezipaměti) a stránku profilu v aplikaci. */
function refresh(ico: string | null | undefined) {
  if (ico && /^\d{8}$/.test(ico)) revalidatePath(`/firma/${ico}`);
  revalidatePath("/app/profil");
}

export async function saveProfile(input: { published: boolean; about: string; showPhone: boolean; showEmail: boolean }): Promise<ProfileState> {
  const company = await requireCompany();
  if (company.role !== "owner") return { error: "Profil firmy může upravit jen majitel." };
  const about = String(input.about ?? "").trim();
  if (about.length > 1500) return { error: "Popis firmy může mít nejvýš 1500 znaků." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_company_profile", {
    p_company: company.id, p_published: !!input.published, p_about: about, p_show_phone: !!input.showPhone, p_show_email: !!input.showEmail,
  });
  if (error) return { error: "Uložení se nezdařilo." };
  refresh(data as string | null);
  return { ok: true };
}

/** Nastaví nahrané logo profilu; staré smaže z úložiště. */
export async function setProfileLogo(name: string | null): Promise<ProfileState> {
  const company = await requireCompany();
  if (company.role !== "owner") return { error: "Profil firmy může upravit jen majitel." };
  if (name !== null && !new RegExp(`^${company.id}/logo-[0-9a-z]{6,32}\\.(jpg|png|webp)$`).test(name)) return { error: "Neplatný soubor." };
  const supabase = await createClient();
  const { data: before } = await supabase.rpc("my_company_profile", { p_company: company.id });
  const old = (before as { logo?: string | null } | null)?.logo ?? null;
  const { data, error } = await supabase.rpc("set_company_profile_logo", { p_company: company.id, p_name: name });
  if (error) return { error: "Uložení loga se nezdařilo." };
  if (old && old !== name) await supabase.storage.from(PROFILE_BUCKET).remove([old]);
  refresh(data as string | null);
  return { ok: true };
}

/** Nastaví nebo odebere titulní fotku profilu (115); starou smaže z úložiště. */
export async function setProfileCover(name: string | null): Promise<ProfileState> {
  const company = await requireCompany();
  if (company.role !== "owner") return { error: "Profil firmy může upravit jen majitel." };
  if (name !== null && !new RegExp(`^${company.id}/cover-[0-9a-z]{6,32}\\.(jpg|png|webp)$`).test(name)) return { error: "Neplatný soubor." };
  const supabase = await createClient();
  const { data: before } = await supabase.rpc("my_company_profile", { p_company: company.id });
  const old = (before as { cover?: string | null } | null)?.cover ?? null;
  const { data, error } = await supabase.rpc("set_company_profile_cover", { p_company: company.id, p_name: name });
  if (error) return { error: "Uložení titulní fotky se nezdařilo." };
  if (old && old !== name) await supabase.storage.from(PROFILE_BUCKET).remove([old]);
  refresh(data as string | null);
  return { ok: true };
}

/** Převezme logo z faktur (Nastavení → Vzhled dokladů) do veřejného profilu. */
export async function copyInvoiceLogo(): Promise<ProfileState> {
  const company = await requireCompany();
  if (company.role !== "owner") return { error: "Profil firmy může upravit jen majitel." };
  const supabase = await createClient();
  const { data: c } = await supabase.from("companies").select("logo_path").eq("id", company.id).single();
  if (!c?.logo_path) return { error: "Logo na fakturách zatím nemáte – nahrajte ho tady." };
  const { data: file, error: dlErr } = await supabase.storage.from("files").download(c.logo_path);
  if (dlErr || !file) return { error: "Logo z faktur se nepodařilo načíst." };
  const ext = c.logo_path.endsWith(".png") ? "png" : "jpg";
  const name = `${company.id}/logo-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.${ext}`;
  const { error: upErr } = await supabase.storage.from(PROFILE_BUCKET).upload(name, file, { contentType: ext === "png" ? "image/png" : "image/jpeg" });
  if (upErr) return { error: "Logo se nepodařilo uložit." };
  return setProfileLogo(name);
}

/** Po nahrání nebo smazání fotky galerie obnoví stránky. */
export async function galleryChanged(): Promise<ProfileState> {
  const company = await requireCompany();
  refresh(company.ico);
  return { ok: true };
}
