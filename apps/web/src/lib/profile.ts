import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

/** Veřejný profil registrované firmy (stejný tvar vrací company_public_profile i my_company_profile). */
export interface CompanyProfile {
  ico: string;
  name: string;
  ares_name: string | null;
  city: string | null;
  web: string | null;
  phone: string | null;
  email: string | null;
  about: string | null;
  logo: string | null;
  /** volitelná titulní fotka nad hlavičkou profilu (115) */
  cover?: string | null;
  gallery: string[];
  verified: boolean;
  since: string;
  rating: { avg: number | null; count: number };
  regions: string[];
  categories: string[];
  reviews: { rating: number; text: string | null; author: string; city: string | null; category: string | null; created_at: string; reply: string | null }[];
}

export interface ProfileStats { views: number; web: number; phone: number; email: number }

export interface MyProfile extends CompanyProfile {
  published: boolean;
  show_phone: boolean;
  show_email: boolean;
  /** profil je opravdu vidět (zveřejněný, IČO ověřené v ARES) */
  live: boolean;
  stats_30d: ProfileStats;
  stats_total: ProfileStats;
}

export const PROFILE_BUCKET = "company-profiles";

/** Veřejná adresa obrázku z profilu (logo, fotka galerie). */
export function profileImageUrl(name: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${PROFILE_BUCKET}/${name.split("/").map(encodeURIComponent).join("/")}`;
}

/**
 * Čitelná adresa obrázku zveřejněného profilu na vlastní doméně: /firma/IČO/logo, /firma/IČO/titulni, /firma/IČO/foto/2.
 * ?v= podle názvu souboru – po výměně fotky se v mezipaměti nezobrazí stará.
 */
export function publicImagePath(ico: string, file: string, index?: number | "cover"): string {
  const v = (file.split("/").pop() ?? "").replace(/\.[a-z0-9]+$/i, "").replace(/^[a-z]+-/, "");
  return `/firma/${ico}/${index === undefined ? "logo" : index === "cover" ? "titulni" : `foto/${index + 1}`}${v ? `?v=${encodeURIComponent(v)}` : ""}`;
}

/** Adresa webu firmy pro odkaz (doplní https://), null = neplatná. */
export function webHref(web: string | null): string | null {
  const w = (web ?? "").trim();
  if (!w) return null;
  const url = /^https?:\/\//i.test(w) ? w : `https://${w}`;
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Web bez https:// a koncového lomítka (k zobrazení). */
export function webLabel(web: string): string {
  return web.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

function anon() {
  return createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
}

/** Zveřejněný profil podle IČO; null = firma profil nemá nebo nezveřejnila. */
export async function getPublicProfile(ico: string): Promise<CompanyProfile | null> {
  if (!/^\d{8}$/.test(ico)) return null;
  let { data, error } = await anon().rpc("company_public_profile", { p_ico: ico });
  if (error && /statement timeout|fetch failed|<!DOCTYPE/i.test(error.message)) {
    await new Promise((r) => setTimeout(r, 800));
    ({ data, error } = await anon().rpc("company_public_profile", { p_ico: ico }));
  }
  if (error) throw new Error(`profil firmy: ${error.message.slice(0, 200)}`);
  return (data as CompanyProfile | null) ?? null;
}

/** Seznam zveřejněných profilů (mapa webu). */
export async function listPublicProfiles(): Promise<{ ico: string; name: string; city: string | null; updated_at: string }[]> {
  const { data } = await anon().rpc("company_profile_list");
  return (data as { ico: string; name: string; city: string | null; updated_at: string }[] | null) ?? [];
}
