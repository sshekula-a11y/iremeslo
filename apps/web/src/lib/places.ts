import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";
import { regionFromZip } from "@/lib/inquiries";

/** Obec z adresáře firem: název, okres (LAU 1) a kraj (klíč z REGIONS). */
export interface Place { obec: string; okres: string; region: string }

const anon = () => createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });

/** Našeptávač obcí – bez diakritiky, podle začátku názvu, větší obce dřív. */
export async function placeSuggest(q: string, limit = 8): Promise<Place[]> {
  if (q.trim().length < 2) return [];
  const { data } = await anon().rpc("place_suggest", { p_q: q, p_limit: limit });
  return (data as Place[] | null) ?? [];
}

/** Co zákazník napsal do pole „Obec nebo PSČ“ → obec, PSČ a kraj (co se z toho dá poznat). */
export async function resolvePlace(text: string): Promise<{ city: string; zip: string; region: string | null; okres: string | null }> {
  const t = text.trim().slice(0, 60);
  const digits = t.replace(/\s/g, "");
  if (/^\d{5}$/.test(digits)) return { city: "", zip: `${digits.slice(0, 3)} ${digits.slice(3)}`, region: regionFromZip(digits), okres: null };
  if (t.length < 2) return { city: t, zip: "", region: null, okres: null };
  const [p] = await placeSuggest(t, 1);
  // jen přesná shoda (bez diakritiky) nebo jednoznačný začátek názvu – „Brn“ → Brno
  return p ? { city: p.obec, zip: "", region: p.region, okres: p.okres } : { city: t, zip: "", region: null, okres: null };
}

/** Počet ověřených firem na iRemeslo se specializací na obor v kraji (bez zkušebních). */
export async function providerCount(categoryId: string, region: string | null): Promise<number> {
  const { data } = await anon().rpc("search_provider_count", { p_category: categoryId, p_region: region });
  return typeof data === "number" ? data : 0;
}

/** Ověřená firma na iRemeslo se zveřejněným profilem (výsledek hledání). */
export interface ProviderHit { ico: string; name: string; city: string | null; logo: string | null; about: string }

/** Firmy registrované na iRemeslo se zveřejněným profilem pro obor v kraji – ve výsledcích mají přednost před registrem. */
export async function searchProviders(categoryId: string, region: string | null, limit = 20): Promise<ProviderHit[]> {
  const { data, error } = await anon().rpc("search_providers", { p_category: categoryId, p_region: region, p_limit: limit });
  if (error || !Array.isArray(data)) return [];
  return data as ProviderHit[];
}
