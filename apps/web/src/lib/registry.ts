import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";
import { naceLabel } from "@/lib/directory";

/**
 * Firmy z veřejného registru (ČSÚ RES / ARES) pro hledání „služba + místo“ (migrace 105).
 * Stavební obory jsou v adresáři (/firma/[IČO]), ostatní obory jen v registru (bez vlastní stránky).
 */
export interface RegistryFirm {
  ico: string;
  name: string;
  obec: string;
  nace: string;
  person: boolean;
  src: "adresar" | "registr";
}

export interface RegistryResult { total: number; local: number; items: RegistryFirm[] }

/** Obory CZ-NACE mimo stavebnictví (stavební obory pojmenuje naceLabel z adresáře). */
const SERVICE_NACE: Record<string, string> = {
  "0161": "Zemědělské služby", "0220": "Těžba dřeva a kácení",
  "1610": "Pila, zpracování dřeva", "1623": "Tesařské a truhlářské výrobky", "1624": "Palety a obaly",
  "2511": "Kovové konstrukce", "2512": "Kovové dveře a okna", "2561": "Povrchové úpravy kovů",
  "2562": "Obrábění kovů", "2599": "Kovovýroba", "2822": "Zdvihací a manipulační zařízení",
  "3101": "Nábytek pro kanceláře a obchody", "3102": "Kuchyňský nábytek", "3109": "Výroba nábytku",
  "3311": "Opravy kovových výrobků", "3312": "Opravy strojů", "3320": "Instalace strojů a zařízení",
  "3700": "Kanalizace a čištění odpadních vod", "3811": "Sběr a odvoz odpadu", "3821": "Zpracování odpadu",
  "4211": "Silnice a komunikace", "4511": "Prodej automobilů", "4520": "Autoservis a opravy vozidel",
  "4532": "Autodíly a příslušenství", "4540": "Motocykly a motoservis", "4939": "Přeprava osob",
  "4941": "Nákladní doprava", "4942": "Stěhování", "5210": "Skladování", "5221": "Služby v dopravě, odtah",
  "5320": "Kurýrní služby", "6831": "Realitní kancelář", "6832": "Správa nemovitostí",
  "7111": "Architektura a projekce", "7112": "Inženýrské a projekční činnosti", "7120": "Technické zkoušky a revize",
  "7410": "Design a interiéry", "7711": "Půjčovna vozidel", "8010": "Ostraha", "8020": "Zabezpečovací systémy",
  "8030": "Pátrací služby", "8110": "Správa a údržba budov", "8121": "Úklid budov", "8122": "Čištění budov a zařízení",
  "8129": "Ostatní čištění, DDD", "8130": "Zahradnické služby", "9511": "Opravy počítačů", "9512": "Opravy telefonů",
  "9521": "Opravy elektroniky", "9522": "Opravy spotřebičů", "9524": "Čalounictví a opravy nábytku", "9529": "Opravy pro domácnost",
};

/** Název oboru podle kódu CZ-NACE (kódy v datech mají 2–5 číslic). */
export function registryNaceLabel(code: string): string {
  if (code.startsWith("41") || code.startsWith("43")) return naceLabel(code);
  for (let n = Math.min(code.length, 4); n >= 2; n--) {
    const hit = SERVICE_NACE[code.slice(0, n)];
    if (hit) return hit;
  }
  return "";
}

/** Firmy z registru pro obor v okrese (nebo kraji, když je z PSČ známý jen kraj). Chyba = prázdný výsledek. */
export async function searchRegistry(categoryId: string, place: { city: string; okres: string | null; region: string | null }, limit = 20): Promise<RegistryResult> {
  if (!place.okres && !place.region) return { total: 0, local: 0, items: [] };
  const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  const { data, error } = await db.rpc("search_registry", {
    p_category: categoryId, p_obec: place.city || null, p_okres: place.okres, p_region: place.okres ? null : place.region, p_limit: limit,
  });
  if (error || !data) return { total: 0, local: 0, items: [] };
  const r = data as { total: number; local: number; items: RegistryFirm[] };
  return { total: Number(r.total) || 0, local: Number(r.local) || 0, items: r.items ?? [] };
}

/** Veřejný záznam subjektu v ARES. */
export const aresHref = (ico: string) => `https://ares.gov.cz/ekonomicke-subjekty?ico=${ico}`;
