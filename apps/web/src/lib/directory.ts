import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

/**
 * Veřejný adresář řemeslníků (pilot: Jihomoravský kraj, stavební obory CZ-NACE 41 a 43).
 * Údaje z otevřených dat ČSÚ (Registr ekonomických subjektů); živé ověření DPH, insolvence a živností z ARES.
 */
export interface DirectoryFirm {
  ico: string;
  name: string;
  obec: string;
  okres: string;
  nace: string;
  person: boolean;
  founded: string | null;
}

export const OKRESY: { code: string; slug: string; name: string; locative: string }[] = [
  { code: "CZ0642", slug: "brno-mesto", name: "Brno-město", locative: "v Brně" },
  { code: "CZ0643", slug: "brno-venkov", name: "Brno-venkov", locative: "v okrese Brno-venkov" },
  { code: "CZ0641", slug: "blansko", name: "Blansko", locative: "v okrese Blansko" },
  { code: "CZ0644", slug: "breclav", name: "Břeclav", locative: "v okrese Břeclav" },
  { code: "CZ0645", slug: "hodonin", name: "Hodonín", locative: "v okrese Hodonín" },
  { code: "CZ0646", slug: "vyskov", name: "Vyškov", locative: "v okrese Vyškov" },
  { code: "CZ0647", slug: "znojmo", name: "Znojmo", locative: "v okrese Znojmo" },
];
export const REGION_NAME = "Jihomoravský kraj";
export const okresByCode = (code: string) => OKRESY.find((o) => o.code === code);
export const okresBySlug = (slug: string) => OKRESY.find((o) => o.slug === slug);

/** Obory CZ-NACE (stavebnictví), od nejpodrobnějšího kódu. */
const NACE: Record<string, string> = {
  "41": "Výstavba budov",
  "411": "Developerské projekty",
  "412": "Výstavba bytových a nebytových budov",
  "43": "Specializované stavební činnosti",
  "431": "Demolice a příprava staveniště",
  "4311": "Demolice",
  "4312": "Příprava staveniště, zemní práce",
  "4313": "Průzkumné vrtné práce",
  "432": "Elektroinstalace, instalatérské a jiné instalační práce",
  "4321": "Elektroinstalace",
  "4322": "Instalatérství, topenářství, plyn a klimatizace",
  "4329": "Ostatní stavebně instalační práce",
  "433": "Kompletační a dokončovací práce",
  "4331": "Omítkářské práce",
  "4332": "Truhlářské práce na stavbách",
  "4333": "Obklady a podlahy",
  "4334": "Malířské, natěračské a sklenářské práce",
  "4339": "Ostatní dokončovací práce",
  "439": "Ostatní specializované stavební činnosti",
  "4391": "Pokrývačské práce",
  "4399": "Ostatní specializované stavební činnosti",
};

/** Název oboru podle kódu CZ-NACE (kódy v datech mají 2–5 číslic, např. 43120 → 4312). */
export function naceLabel(code: string): string {
  for (let n = Math.min(code.length, 4); n >= 2; n--) {
    const hit = NACE[code.slice(0, n)];
    if (hit) return hit;
  }
  return "Stavební práce";
}

function db() {
  return createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
}

const COLS = "ico,name,obec,okres,nace,person,founded";

export async function getDirectoryFirm(ico: string): Promise<DirectoryFirm | null> {
  if (!/^\d{8}$/.test(ico)) return null;
  const { data } = await db().from("firm_directory").select(COLS).eq("ico", ico).maybeSingle();
  return (data as DirectoryFirm | null) ?? null;
}

/** Další řemeslníci ze stejné obce (vnitřní odkazy). */
export async function nearbyFirms(f: DirectoryFirm, limit = 8): Promise<DirectoryFirm[]> {
  const { data } = await db().from("firm_directory").select(COLS)
    .eq("obec", f.obec).eq("okres", f.okres).neq("ico", f.ico).gt("name", f.name).order("name").limit(limit);
  const rows = (data as DirectoryFirm[] | null) ?? [];
  if (rows.length >= limit) return rows;
  const { data: more } = await db().from("firm_directory").select(COLS)
    .eq("obec", f.obec).eq("okres", f.okres).neq("ico", f.ico).order("name").limit(limit - rows.length);
  return [...rows, ...((more as DirectoryFirm[] | null) ?? []).filter((m) => !rows.some((r) => r.ico === m.ico))];
}

export const PAGE_SIZE = 100;

export async function okresPage(code: string, page: number): Promise<{ items: DirectoryFirm[]; total: number }> {
  const from = (page - 1) * PAGE_SIZE;
  const { data, count } = await db().from("firm_directory").select(COLS, { count: "exact" })
    .eq("okres", code).order("name").order("ico").range(from, from + PAGE_SIZE - 1);
  return { items: (data as DirectoryFirm[] | null) ?? [], total: count ?? 0 };
}

export async function directoryCounts(): Promise<Map<string, number>> {
  const { data } = await db().rpc("directory_counts");
  return new Map(((data as { okres: string; n: number }[] | null) ?? []).map((r) => [r.okres, Number(r.n)]));
}

/** IČO pro mapu webu (po 50 000). */
export async function directoryIcos(chunk: number, size = 50000): Promise<string[]> {
  const out: string[] = [];
  for (let from = chunk * size; from < (chunk + 1) * size; from += 1000) {
    const { data, error } = await db().from("firm_directory").select("ico").order("ico").range(from, from + 999);
    if (error || !data?.length) break;
    out.push(...data.map((r) => r.ico as string));
    if (data.length < 1000) break;
  }
  return out;
}

export async function hideDirectoryFirm(ico: string): Promise<boolean> {
  const { error } = await db().rpc("hide_directory_firm", { p_ico: ico });
  return !error;
}
