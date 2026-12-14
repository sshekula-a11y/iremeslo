import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

/**
 * Veřejný adresář řemeslníků celé ČR (stavební obory CZ-NACE 41 a 43).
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

export interface Okres { code: string; slug: string; name: string; locative: string }
export interface Kraj { slug: string; name: string; okresy: Okres[] }

/** Kraje a okresy (kódy LAU 1 z dat ČSÚ). */
export const KRAJE: Kraj[] = [
  { slug: "hlavni-mesto-praha", name: "Hlavní město Praha", okresy: [
    { code: "CZ0100", slug: "praha", name: "Praha", locative: "v Praze" },
  ] },
  { slug: "stredocesky-kraj", name: "Středočeský kraj", okresy: [
    { code: "CZ0201", slug: "benesov", name: "Benešov", locative: "v okrese Benešov" },
    { code: "CZ0202", slug: "beroun", name: "Beroun", locative: "v okrese Beroun" },
    { code: "CZ0203", slug: "kladno", name: "Kladno", locative: "v okrese Kladno" },
    { code: "CZ0204", slug: "kolin", name: "Kolín", locative: "v okrese Kolín" },
    { code: "CZ0205", slug: "kutna-hora", name: "Kutná Hora", locative: "v okrese Kutná Hora" },
    { code: "CZ0206", slug: "melnik", name: "Mělník", locative: "v okrese Mělník" },
    { code: "CZ0207", slug: "mlada-boleslav", name: "Mladá Boleslav", locative: "v okrese Mladá Boleslav" },
    { code: "CZ0208", slug: "nymburk", name: "Nymburk", locative: "v okrese Nymburk" },
    { code: "CZ0209", slug: "praha-vychod", name: "Praha-východ", locative: "v okrese Praha-východ" },
    { code: "CZ020A", slug: "praha-zapad", name: "Praha-západ", locative: "v okrese Praha-západ" },
    { code: "CZ020B", slug: "pribram", name: "Příbram", locative: "v okrese Příbram" },
    { code: "CZ020C", slug: "rakovnik", name: "Rakovník", locative: "v okrese Rakovník" },
  ] },
  { slug: "jihocesky-kraj", name: "Jihočeský kraj", okresy: [
    { code: "CZ0311", slug: "ceske-budejovice", name: "České Budějovice", locative: "v okrese České Budějovice" },
    { code: "CZ0312", slug: "cesky-krumlov", name: "Český Krumlov", locative: "v okrese Český Krumlov" },
    { code: "CZ0313", slug: "jindrichuv-hradec", name: "Jindřichův Hradec", locative: "v okrese Jindřichův Hradec" },
    { code: "CZ0314", slug: "pisek", name: "Písek", locative: "v okrese Písek" },
    { code: "CZ0315", slug: "prachatice", name: "Prachatice", locative: "v okrese Prachatice" },
    { code: "CZ0316", slug: "strakonice", name: "Strakonice", locative: "v okrese Strakonice" },
    { code: "CZ0317", slug: "tabor", name: "Tábor", locative: "v okrese Tábor" },
  ] },
  { slug: "plzensky-kraj", name: "Plzeňský kraj", okresy: [
    { code: "CZ0321", slug: "domazlice", name: "Domažlice", locative: "v okrese Domažlice" },
    { code: "CZ0322", slug: "klatovy", name: "Klatovy", locative: "v okrese Klatovy" },
    { code: "CZ0323", slug: "plzen-mesto", name: "Plzeň-město", locative: "v Plzni" },
    { code: "CZ0324", slug: "plzen-jih", name: "Plzeň-jih", locative: "v okrese Plzeň-jih" },
    { code: "CZ0325", slug: "plzen-sever", name: "Plzeň-sever", locative: "v okrese Plzeň-sever" },
    { code: "CZ0326", slug: "rokycany", name: "Rokycany", locative: "v okrese Rokycany" },
    { code: "CZ0327", slug: "tachov", name: "Tachov", locative: "v okrese Tachov" },
  ] },
  { slug: "karlovarsky-kraj", name: "Karlovarský kraj", okresy: [
    { code: "CZ0411", slug: "cheb", name: "Cheb", locative: "v okrese Cheb" },
    { code: "CZ0412", slug: "karlovy-vary", name: "Karlovy Vary", locative: "v okrese Karlovy Vary" },
    { code: "CZ0413", slug: "sokolov", name: "Sokolov", locative: "v okrese Sokolov" },
  ] },
  { slug: "ustecky-kraj", name: "Ústecký kraj", okresy: [
    { code: "CZ0421", slug: "decin", name: "Děčín", locative: "v okrese Děčín" },
    { code: "CZ0422", slug: "chomutov", name: "Chomutov", locative: "v okrese Chomutov" },
    { code: "CZ0423", slug: "litomerice", name: "Litoměřice", locative: "v okrese Litoměřice" },
    { code: "CZ0424", slug: "louny", name: "Louny", locative: "v okrese Louny" },
    { code: "CZ0425", slug: "most", name: "Most", locative: "v okrese Most" },
    { code: "CZ0426", slug: "teplice", name: "Teplice", locative: "v okrese Teplice" },
    { code: "CZ0427", slug: "usti-nad-labem", name: "Ústí nad Labem", locative: "v okrese Ústí nad Labem" },
  ] },
  { slug: "liberecky-kraj", name: "Liberecký kraj", okresy: [
    { code: "CZ0511", slug: "ceska-lipa", name: "Česká Lípa", locative: "v okrese Česká Lípa" },
    { code: "CZ0512", slug: "jablonec-nad-nisou", name: "Jablonec nad Nisou", locative: "v okrese Jablonec nad Nisou" },
    { code: "CZ0513", slug: "liberec", name: "Liberec", locative: "v okrese Liberec" },
    { code: "CZ0514", slug: "semily", name: "Semily", locative: "v okrese Semily" },
  ] },
  { slug: "kralovehradecky-kraj", name: "Královéhradecký kraj", okresy: [
    { code: "CZ0521", slug: "hradec-kralove", name: "Hradec Králové", locative: "v okrese Hradec Králové" },
    { code: "CZ0522", slug: "jicin", name: "Jičín", locative: "v okrese Jičín" },
    { code: "CZ0523", slug: "nachod", name: "Náchod", locative: "v okrese Náchod" },
    { code: "CZ0524", slug: "rychnov-nad-kneznou", name: "Rychnov nad Kněžnou", locative: "v okrese Rychnov nad Kněžnou" },
    { code: "CZ0525", slug: "trutnov", name: "Trutnov", locative: "v okrese Trutnov" },
  ] },
  { slug: "pardubicky-kraj", name: "Pardubický kraj", okresy: [
    { code: "CZ0531", slug: "chrudim", name: "Chrudim", locative: "v okrese Chrudim" },
    { code: "CZ0532", slug: "pardubice", name: "Pardubice", locative: "v okrese Pardubice" },
    { code: "CZ0533", slug: "svitavy", name: "Svitavy", locative: "v okrese Svitavy" },
    { code: "CZ0534", slug: "usti-nad-orlici", name: "Ústí nad Orlicí", locative: "v okrese Ústí nad Orlicí" },
  ] },
  { slug: "kraj-vysocina", name: "Kraj Vysočina", okresy: [
    { code: "CZ0631", slug: "havlickuv-brod", name: "Havlíčkův Brod", locative: "v okrese Havlíčkův Brod" },
    { code: "CZ0632", slug: "jihlava", name: "Jihlava", locative: "v okrese Jihlava" },
    { code: "CZ0633", slug: "pelhrimov", name: "Pelhřimov", locative: "v okrese Pelhřimov" },
    { code: "CZ0634", slug: "trebic", name: "Třebíč", locative: "v okrese Třebíč" },
    { code: "CZ0635", slug: "zdar-nad-sazavou", name: "Žďár nad Sázavou", locative: "v okrese Žďár nad Sázavou" },
  ] },
  { slug: "jihomoravsky-kraj", name: "Jihomoravský kraj", okresy: [
    { code: "CZ0641", slug: "blansko", name: "Blansko", locative: "v okrese Blansko" },
    { code: "CZ0642", slug: "brno-mesto", name: "Brno-město", locative: "v Brně" },
    { code: "CZ0643", slug: "brno-venkov", name: "Brno-venkov", locative: "v okrese Brno-venkov" },
    { code: "CZ0644", slug: "breclav", name: "Břeclav", locative: "v okrese Břeclav" },
    { code: "CZ0645", slug: "hodonin", name: "Hodonín", locative: "v okrese Hodonín" },
    { code: "CZ0646", slug: "vyskov", name: "Vyškov", locative: "v okrese Vyškov" },
    { code: "CZ0647", slug: "znojmo", name: "Znojmo", locative: "v okrese Znojmo" },
  ] },
  { slug: "olomoucky-kraj", name: "Olomoucký kraj", okresy: [
    { code: "CZ0711", slug: "jesenik", name: "Jeseník", locative: "v okrese Jeseník" },
    { code: "CZ0712", slug: "olomouc", name: "Olomouc", locative: "v okrese Olomouc" },
    { code: "CZ0713", slug: "prostejov", name: "Prostějov", locative: "v okrese Prostějov" },
    { code: "CZ0714", slug: "prerov", name: "Přerov", locative: "v okrese Přerov" },
    { code: "CZ0715", slug: "sumperk", name: "Šumperk", locative: "v okrese Šumperk" },
  ] },
  { slug: "zlinsky-kraj", name: "Zlínský kraj", okresy: [
    { code: "CZ0721", slug: "kromeriz", name: "Kroměříž", locative: "v okrese Kroměříž" },
    { code: "CZ0722", slug: "uherske-hradiste", name: "Uherské Hradiště", locative: "v okrese Uherské Hradiště" },
    { code: "CZ0723", slug: "vsetin", name: "Vsetín", locative: "v okrese Vsetín" },
    { code: "CZ0724", slug: "zlin", name: "Zlín", locative: "v okrese Zlín" },
  ] },
  { slug: "moravskoslezsky-kraj", name: "Moravskoslezský kraj", okresy: [
    { code: "CZ0801", slug: "bruntal", name: "Bruntál", locative: "v okrese Bruntál" },
    { code: "CZ0802", slug: "frydek-mistek", name: "Frýdek-Místek", locative: "v okrese Frýdek-Místek" },
    { code: "CZ0803", slug: "karvina", name: "Karviná", locative: "v okrese Karviná" },
    { code: "CZ0804", slug: "novy-jicin", name: "Nový Jičín", locative: "v okrese Nový Jičín" },
    { code: "CZ0805", slug: "opava", name: "Opava", locative: "v okrese Opava" },
    { code: "CZ0806", slug: "ostrava-mesto", name: "Ostrava-město", locative: "v Ostravě" },
  ] },
];
export const OKRESY: (Okres & { kraj: string; krajSlug: string })[] = KRAJE.flatMap((k) => k.okresy.map((o) => ({ ...o, kraj: k.name, krajSlug: k.slug })));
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

// Mapa webu a seznamy (vykreslují se za běhu) čtou databázi bez datové mezipaměti Next.js – jinak by
// odpovědi přežily i nový import dat. Stránka firmy (ISR) mezipaměť používá: smí ji jen v rámci své obnovy
// (skrytí firmy ji vymaže přes revalidatePath).
const noStore: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-store" });

function db(fresh = false) {
  return createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false }, ...(fresh ? { global: { fetch: noStore } } : {}) });
}

const COLS = "ico,name,obec,okres,nace,person,founded";

/** Dočasný výpadek databáze (limit dotazu za studena, 52x z Cloudflare) – stojí za jeden další pokus. */
const transient = (m: string) => /statement timeout|<!DOCTYPE|Connection timed out|fetch failed/i.test(m);

export async function getDirectoryFirm(ico: string): Promise<DirectoryFirm | null> {
  if (!/^\d{8}$/.test(ico)) return null;
  const read = () => db().from("firm_directory").select(COLS).eq("ico", ico).maybeSingle();
  let { data, error } = await read();
  if (error && transient(error.message)) {
    await new Promise((r) => setTimeout(r, 800));
    ({ data, error } = await read());
  }
  if (error) throw new Error(`adresář: ${error.message.slice(0, 200)}`);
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

/** Strana seznamu okresu; `last` = nejvyšší pořadí (určuje počet stran). */
export async function okresPage(code: string, page: number): Promise<{ items: DirectoryFirm[]; last: number }> {
  // stránka = rozsah pořadí v okrese (migrace 092) – bez hlubokého OFFSETu, rychlé i na 600. straně Prahy
  const client = db(true);
  const [rows, last] = await Promise.all([
    client.from("firm_directory").select(COLS).eq("okres", code)
      .gt("pos", (page - 1) * PAGE_SIZE).lte("pos", page * PAGE_SIZE).order("pos"),
    client.rpc("directory_okres_last", { p_okres: code }),
  ]);
  // chyba databáze nesmí vypadat jako „stránka neexistuje“ (404 by Google stránku vyřadil)
  if (rows.error || last.error) throw new Error(`adresář: ${(rows.error ?? last.error)!.message}`);
  return { items: (rows.data as DirectoryFirm[] | null) ?? [], last: Number(last.data) || 0 };
}

/** Obory pro filtr v okrese (kódy CZ-NACE, které v datech skutečně jsou). */
export const NACE_FILTER: [string, string][] = [
  "4321", "4322", "4329", "4331", "4332", "4333", "4334", "4339", "4391", "4399", "4311", "4312", "412", "411",
].map((c) => [c, NACE[c]!]);

/** Filtrovaný seznam okresu (obor a/nebo název či IČO), po 100. */
export async function okresSearch(code: string, nace: string | null, q: string | null, page: number): Promise<{ items: DirectoryFirm[]; more: boolean }> {
  const { data, error } = await db(true).rpc("directory_search", { p_okres: code, p_nace: nace, p_q: q, p_page: page });
  if (error) throw new Error(`adresář: ${error.message}`);
  const r = data as { items: DirectoryFirm[]; more: boolean } | null;
  return { items: r?.items ?? [], more: !!r?.more };
}

/** Firmy registrované na iRemeslo s IČO ověřeným v ARES (ne čísla z registru). */
export async function platformFirmCount(): Promise<number> {
  const { data } = await db(true).rpc("platform_firm_count");
  return Number(data) || 0;
}

export async function directoryCounts(): Promise<Map<string, number>> {
  const { data, error } = await db(true).rpc("directory_counts");
  if (error) throw new Error(`adresář: ${error.message}`);
  return new Map(((data as { okres: string; n: number }[] | null) ?? []).map((r) => [r.okres, Number(r.n)]));
}

export const SITEMAP_SIZE = 45000;

/** Mapy webu adresáře: po okresech, velké okresy po 45 000 adresách (id „slug-část“, např. „praha-1“). */
export async function directorySitemapIds(): Promise<string[]> {
  const { data, error } = await db(true).from("firm_directory_okres").select("okres, last");
  if (error) throw new Error(`adresář: ${error.message}`);
  const ids: string[] = [];
  for (const r of (data as { okres: string; last: number }[] | null) ?? []) {
    const o = okresByCode(r.okres);
    if (!o) continue;
    for (let part = 0; part < Math.max(1, Math.ceil(Number(r.last) / SITEMAP_SIZE)); part++) ids.push(`${o.slug}-${part}`);
  }
  return ids.sort();
}

/** IČO pro jednu mapu webu (id z directorySitemapIds). */
export async function directoryIcos(id: string): Promise<string[]> {
  const m = /^([a-z0-9-]+)-(\d+)$/.exec(id);
  const o = m ? okresBySlug(m[1]) : undefined;
  if (!m || !o) return [];
  const args = { p_okres: o.code, p_part: Number(m[2]), p_size: SITEMAP_SIZE };
  let { data, error } = await db(true).rpc("directory_icos_okres", args);
  // Za studena (data mimo paměť databáze) může první čtení narazit na limit dotazu; podruhé už jsou data načtená.
  if (error && transient(error.message)) ({ data, error } = await db(true).rpc("directory_icos_okres", args));
  if (error) throw new Error(`adresář: ${error.message}`);
  return (data as string[] | null) ?? [];
}

export async function hideDirectoryFirm(ico: string): Promise<boolean> {
  const { error } = await db(true).rpc("hide_directory_firm", { p_ico: ico });
  return !error;
}
