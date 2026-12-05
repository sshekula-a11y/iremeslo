import { formatDate } from "@/lib/format";

/**
 * Obory poptávek podle abecedy, „Průmysl…“ a „Jiné“ na konci (stejné hodnoty hlídá databáze, migrace 012, 017, 021 a 062).
 * „prumysl“ = poptávka pro firmy z určitého průmyslu (IT, reklama…); konkrétní průmysl je v poli industry.
 */
export const INQUIRY_CATEGORIES = [
  ["auto", "Automobilový průmysl"],
  ["cisteni", "Čištění střech, fasád a dlažeb"],
  ["elektro", "Elektroinstalace"],
  ["fasady", "Fasády a zateplení"],
  ["malovani", "Malování a natěračství"],
  ["obklady", "Obklady a dlažby"],
  ["podlahy", "Podlahy"],
  ["renovace", "Renovace exteriérů nemovitostí"],
  ["strechy", "Střechy a klempířství"],
  ["tesarske", "Tesařské a truhlářské práce"],
  ["uklid", "Úklid"],
  ["instalace", "Voda, topení, plyn"],
  ["zahrada", "Zahrada a terénní úpravy"],
  ["zednicke", "Zednické práce a rekonstrukce"],
  ["prumysl", "Průmysl a služby pro firmy"],
  ["jine", "Jiné"],
] as const;

export type InquiryCategory = (typeof INQUIRY_CATEGORIES)[number][0];
export const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(INQUIRY_CATEGORIES);

export const INQUIRY_UNITS = [
  ["m2", "m²"],
  ["bm", "bm"],
  ["ks", "ks"],
  ["hod", "hod"],
  ["pausal", "paušál"],
] as const;
export const UNIT_LABEL: Record<string, string> = Object.fromEntries(INQUIRY_UNITS);

/** Volby termínu ve formuláři poptávky. */
export const INQUIRY_TERMS = [
  ["flexible", "Dohodou"],
  ["asap", "Ihned"],
  ["date", "Zadat vlastní"],
] as const;

/** Popisky všech uložených hodnot (month a quarter mají starší poptávky). */
const TERM_LABEL: Record<string, string> = { flexible: "Dohodou", asap: "Ihned", month: "Do měsíce", quarter: "Do 3 měsíců" };

/** Kraje (stejné hodnoty hlídá databáze, migrace 015). */
export const REGIONS = [
  ["praha", "Praha"],
  ["stredocesky", "Středočeský"],
  ["jihocesky", "Jihočeský"],
  ["plzensky", "Plzeňský"],
  ["karlovarsky", "Karlovarský"],
  ["ustecky", "Ústecký"],
  ["liberecky", "Liberecký"],
  ["kralovehradecky", "Královéhradecký"],
  ["pardubicky", "Pardubický"],
  ["vysocina", "Vysočina"],
  ["jihomoravsky", "Jihomoravský"],
  ["olomoucky", "Olomoucký"],
  ["zlinsky", "Zlínský"],
  ["moravskoslezsky", "Moravskoslezský"],
] as const;
export const REGION_LABEL: Record<string, string> = Object.fromEntries(REGIONS);

/** Kraj podle PSČ – stejné pravidlo jako app.region_from_zip. Jen předvyplnění, zadavatel ho může změnit. */
export function regionFromZip(zip: string): string | null {
  const d = zip.replace(/\D/g, "");
  if (d.length < 3) return null;
  const z = Number(d.slice(0, 3));
  const r = (a: number, b: number) => z >= a && z <= b;
  if (r(100, 199)) return "praha";
  if (r(250, 299)) return "stredocesky";
  if (r(300, 349)) return "plzensky";
  if (r(350, 364)) return "karlovarsky";
  if (r(393, 396)) return "vysocina";
  if (r(370, 399)) return "jihocesky";
  if (r(400, 449)) return "ustecky";
  if (r(460, 479) || r(511, 514)) return "liberecky";
  if (r(500, 519) || r(540, 552)) return "kralovehradecky";
  if (r(530, 539) || r(560, 572)) return "pardubicky";
  if (r(580, 595) || r(674, 676)) return "vysocina";
  if (r(686, 689) || r(755, 769)) return "zlinsky";
  if (r(600, 699)) return "jihomoravsky";
  if (z === 790 || r(750, 754) || r(770, 789) || r(796, 799)) return "olomoucky";
  if (r(700, 749) || r(791, 795)) return "moravskoslezsky";
  return null;
}

/** Filtr stáří v seznamu poptávek. */
export const INQUIRY_AGES = [
  ["1", "posledních 24 hodin"],
  ["7", "posledních 7 dní"],
  ["30", "posledních 30 dní"],
] as const;

export interface InquiryList {
  total: number;
  real_total: number;
  items: PublicInquiry[];
  /** Ukázky – jen dokud je skutečných aktivních poptávek méně než 5. */
  demo: PublicInquiry[];
}

export interface PublicInquiry {
  id: string;
  /** čitelná adresa (poptavam-nahozeni-omitky-nymburk-60fefcc9); u starších dat může chybět */
  slug?: string;
  created_at: string;
  status: "open" | "closed" | "expired" | "pending" | "hidden";
  category: string;
  title: string;
  quantity: number | null;
  unit: string | null;
  /** průmysl u poptávky pro firmy (category = „prumysl“) */
  industry?: string | null;
  industry_name?: string | null;
  /** orientační cena realizace: rozpětí od–do, nebo pevný rozpočet (min = max); starší poptávky ho nemají */
  budget_kind?: "range" | "fixed" | null;
  budget_min?: number | null;
  budget_max?: number | null;
  description: string;
  city: string;
  zip: string | null;
  region?: string | null;
  is_demo?: boolean;
  /** Názvy souborů v úložišti inquiry-photos (jen u nepotvrzené a aktivní poptávky). */
  photos?: string[];
  term: string;
  term_from?: string | null;
  term_date: string | null;
  expires_at: string;
  views: number;
}

export interface InquiryContact {
  name: string;
  phone: string | null;
  email: string;
  street: string | null;
  city: string;
  zip: string | null;
}

/** Obor poptávky k zobrazení: u průmyslové poptávky název průmyslu. */
export function categoryText(q: { category: string; industry_name?: string | null }): string {
  return q.industry_name || CATEGORY_LABEL[q.category] || q.category;
}

const kc = (n: number) => `${new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 0 }).format(Number(n))} Kč`;

/** „50 000 – 80 000 Kč“, „60 000 Kč (pevný rozpočet)“, null když rozpočet chybí (starší poptávky). */
export function formatBudget(q: { budget_kind?: string | null; budget_min?: number | null; budget_max?: number | null }): string | null {
  if (!q.budget_kind || q.budget_max === null || q.budget_max === undefined) return null;
  if (q.budget_kind === "fixed" || q.budget_min === q.budget_max) return `${kc(q.budget_max)}${q.budget_kind === "fixed" ? " (pevný rozpočet)" : ""}`;
  const n = (v: number) => new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 0 }).format(Number(v));
  return `${n(q.budget_min ?? 0)} – ${kc(q.budget_max)}`;
}

/**
 * Výběr nejnovějších poptávek z různých oborů (úvodní stránka): nejdřív nejvýš `perField` z každého oboru
 * (průmyslové poptávky podle průmyslu), zbytek doplní další nejnovější. Výsledek je seřazený od nejnovější.
 */
export function pickVaried<T extends { category: string; industry?: string | null; created_at: string }>(items: T[], n: number, perField = 2): T[] {
  const sorted = [...items].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const used = new Map<string, number>();
  const chosen = new Set<T>();
  for (const q of sorted) {
    if (chosen.size >= n) break;
    const key = q.industry || q.category;
    if ((used.get(key) ?? 0) >= perField) continue;
    used.set(key, (used.get(key) ?? 0) + 1);
    chosen.add(q);
  }
  for (const q of sorted) { if (chosen.size >= n) break; chosen.add(q); }
  return sorted.filter((q) => chosen.has(q));
}

/** Částka z formuláře („50 000“, „1 200,50“) → číslo, nebo null. */
export function parseAmount(v: string): number | null {
  const t = v.replace(/[\s\u00a0]/g, "").replace(",", ".").replace(/kč$/i, "");
  return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : null;
}

/** „500 m²“, „12 ks“, „paušál“ */
export function formatQuantity(q: number | null, unit: string | null): string | null {
  if (unit === "pausal") return "paušál";
  if (q === null || q === undefined) return null;
  const n = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 2 }).format(Number(q));
  return unit ? `${n} ${UNIT_LABEL[unit] ?? unit}` : n;
}

/** „Dohodou“, „Ihned“, „1. 12. 2026 – 15. 12. 2026“, „od 1. 12. 2026“, „do 15. 12. 2026“ */
export function formatTerm(term: string, date: string | null, from?: string | null): string {
  if (term === "date") {
    if (from && date) return `${formatDate(from)} – ${formatDate(date)}`;
    if (from) return `od ${formatDate(from)}`;
    if (date) return `do ${formatDate(date)}`;
  }
  return TERM_LABEL[term] ?? "";
}

/** „před 3 hodinami“, „včera“, „před 5 dny“ */
export function timeAgo(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (min < 60) return min <= 1 ? "právě teď" : `před ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return h === 1 ? "před hodinou" : `před ${h} hodinami`;
  const d = Math.round(h / 24);
  if (d === 1) return "včera";
  return `před ${d} dny`;
}

/** Adresa detailu poptávky: čitelná (z textu poptávky a obce), jinak podle ID. */
export function inquiryHref(q: { id: string; slug?: string | null }): string {
  return `/poptavky/${q.slug || q.id}`;
}

// ---------------------------------------------------------------------------
// Čitelné adresy seznamu poptávek: /poptavky/<obor>, /poptavky/<obor>/<kraj>, /poptavky/kraj/<kraj>
// ---------------------------------------------------------------------------

/** Text → kousek adresy (bez diakritiky, slova pomlčkou) – stejně jako app.slugify v databázi. */
export function slugify(t: string): string {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** Obor → adresa (z názvu oboru): malovani → „malovani-a-naterarstvi“. */
export const CATEGORY_SLUG: Record<string, string> = Object.fromEntries(INQUIRY_CATEGORIES.map(([k, l]) => [k, slugify(l)]));
/** Kraj → adresa: „jihomoravsky-kraj“, „praha“, „kraj-vysocina“. */
export const REGION_SLUG: Record<string, string> = Object.fromEntries(REGIONS.map(([k]) =>
  [k, k === "praha" ? "praha" : k === "vysocina" ? "kraj-vysocina" : `${k}-kraj`]));
const CATEGORY_BY_SLUG = Object.fromEntries(Object.entries(CATEGORY_SLUG).map(([k, s]) => [s, k]));
const REGION_BY_SLUG = Object.fromEntries(Object.entries(REGION_SLUG).map(([k, s]) => [s, k]));
export const categoryFromSlug = (s: string): string | null => CATEGORY_BY_SLUG[s] ?? null;
export const regionFromSlug = (s: string): string | null => REGION_BY_SLUG[s] ?? null;

/** Název kraje do nadpisu: „Jihomoravský kraj“, „Praha“, „Kraj Vysočina“. */
export const regionTitle = (k: string) => (k === "praha" ? "Praha" : k === "vysocina" ? "Kraj Vysočina" : `${REGION_LABEL[k]} kraj`);

/** Adresa seznamu poptávek pro obor a/nebo kraj (bez dalších filtrů). */
export function inquiryListHref(category?: string | null, region?: string | null): string {
  if (category && CATEGORY_SLUG[category]) return `/poptavky/${CATEGORY_SLUG[category]}${region && REGION_SLUG[region] ? `/${REGION_SLUG[region]}` : ""}`;
  if (region && REGION_SLUG[region]) return `/poptavky/kraj/${REGION_SLUG[region]}`;
  return "/poptavky";
}
