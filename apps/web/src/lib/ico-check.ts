import "server-only";
import { isValidIco, normalizeIco, type Trade } from "@iremeslo/core";
import { lookupTrades } from "@/lib/ares-trades";

/**
 * Veřejné ověření firmy podle IČO (stránka /overit-ico).
 * Jen veřejné údaje z ARES; nic se neukládá. U fyzických osob (živnostníků) ukazujeme jen obec sídla,
 * ne celou adresu – ta bývá adresou bydliště.
 */
export interface IcoCheck {
  ico: string;
  name: string;
  /** Fyzická osoba podnikající (živnostník). */
  person: boolean;
  address: string;
  dic: string | null;
  vatPayer: boolean;
  founded: string | null;
  ended: string | null;
  /** Firma má platný záznam v insolvenčním rejstříku. */
  insolvency: boolean;
  trades: Trade[];
  tradesStatus: "ok" | "none" | "unavailable";
}

export type IcoCheckResult =
  | { ok: true; check: IcoCheck }
  | { ok: false; reason: "invalid" | "not_found" | "unavailable" | "limit" };

interface AresSubject {
  ico: string;
  obchodniJmeno: string;
  dic?: string;
  pravniForma?: string;
  datumVzniku?: string;
  datumZaniku?: string;
  sidlo?: { textovaAdresa?: string; nazevObce?: string; nazevMestskeCastiObvodu?: string; psc?: number };
  seznamRegistraci?: { stavZdrojeDph?: string; stavZdrojeIr?: string };
}

/** Právní formy fyzických osob podnikajících (číselník ARES). */
const PERSON_FORMS = new Set(["100", "101", "102", "103", "104", "105", "106", "107", "108"]);

const TTL = 60 * 60 * 1000;
const cache = new Map<string, { at: number; value: IcoCheckResult }>();

/* Omezení dotazů (na jedné instanci serveru): z jedné adresy 20 za 10 minut, celkem 600 za hodinu. */
const perIp = new Map<string, number[]>();
let global: number[] = [];
const IP_MAX = 20, IP_WINDOW = 10 * 60 * 1000, GLOBAL_MAX = 600, GLOBAL_WINDOW = 60 * 60 * 1000;

export function takeToken(ip: string, now = Date.now()): boolean {
  global = global.filter((t) => now - t < GLOBAL_WINDOW);
  const mine = (perIp.get(ip) ?? []).filter((t) => now - t < IP_WINDOW);
  if (mine.length >= IP_MAX || global.length >= GLOBAL_MAX) { perIp.set(ip, mine); return false; }
  mine.push(now); global.push(now); perIp.set(ip, mine);
  if (perIp.size > 5000) for (const [k, v] of perIp) if (!v.some((t) => now - t < IP_WINDOW)) perIp.delete(k);
  return true;
}

export async function checkIco(raw: string, ip: string): Promise<IcoCheckResult> {
  if (!isValidIco(raw)) return { ok: false, reason: "invalid" };
  const ico = normalizeIco(raw);
  const hit = cache.get(ico);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  if (!takeToken(ip)) return { ok: false, reason: "limit" };
  return loadIco(ico);
}

/* Stránky adresáře (/firma/…) se ukládají na týden; vlastní strop, aby roboti nevyčerpali limit lidem. */
let dirCalls: number[] = [];
const DIR_MAX = 1500;

/** Ověření pro stránku adresáře – bez limitu na adresu (volá ho vykreslení stránky, ne návštěvník). */
export async function checkIcoForDirectory(ico: string, now = Date.now()): Promise<IcoCheckResult> {
  if (!isValidIco(ico)) return { ok: false, reason: "invalid" };
  const hit = cache.get(ico);
  if (hit && now - hit.at < TTL) return hit.value;
  dirCalls = dirCalls.filter((t) => now - t < GLOBAL_WINDOW);
  if (dirCalls.length >= DIR_MAX) return { ok: false, reason: "limit" };
  dirCalls.push(now);
  return loadIco(normalizeIco(ico));
}

async function loadIco(ico: string): Promise<IcoCheckResult> {

  let res: Response;
  try {
    res = await fetch(`https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/${ico}`, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  let value: IcoCheckResult;
  if (res.status === 404) value = { ok: false, reason: "not_found" };
  else if (!res.ok) return { ok: false, reason: "unavailable" };
  else {
    const j = (await res.json()) as AresSubject;
    const person = PERSON_FORMS.has(j.pravniForma ?? "");
    const s = j.sidlo ?? {};
    const trades = await lookupTrades(ico);
    value = {
      ok: true,
      check: {
        ico: j.ico,
        name: j.obchodniJmeno,
        person,
        address: person ? (s.nazevObce ?? "") : (s.textovaAdresa ?? s.nazevObce ?? ""),
        dic: j.dic ?? null,
        vatPayer: j.seznamRegistraci?.stavZdrojeDph === "AKTIVNI",
        founded: j.datumVzniku ?? null,
        ended: j.datumZaniku ?? null,
        insolvency: j.seznamRegistraci?.stavZdrojeIr === "AKTIVNI",
        trades: trades.trades,
        tradesStatus: trades.status,
      },
    };
  }
  cache.set(ico, { at: Date.now(), value });
  if (cache.size > 2000) cache.delete(cache.keys().next().value!);
  return value;
}

export interface FoundCompany { ico: string; name: string; city: string; ended: string | null; person: boolean }
export type SearchResult =
  | { ok: true; total: number; items: FoundCompany[] }
  | { ok: false; reason: "short" | "too_many" | "unavailable" | "limit" };

const searchCache = new Map<string, { at: number; value: SearchResult }>();

/** Hledání v celém ARES podle názvu firmy (a obce). Vrací nejvýš 10 firem; nic se neukládá kromě krátké mezipaměti. */
export async function searchAres(rawName: string, rawCity: string, ip: string): Promise<SearchResult> {
  const name = rawName.replace(/\s+/g, " ").trim().slice(0, 80);
  const city = rawCity.replace(/\s+/g, " ").trim().slice(0, 60);
  if (name.replace(/[^\p{L}\p{N}]/gu, "").length < 3) return { ok: false, reason: "short" };
  const key = `${name.toLocaleLowerCase("cs")}|${city.toLocaleLowerCase("cs")}`;
  const hit = searchCache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  if (!takeToken(ip)) return { ok: false, reason: "limit" };
  let res: Response;
  try {
    res = await fetch("https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/vyhledat", {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ obchodniJmeno: name, pocet: 10, start: 0, ...(city ? { sidlo: { textovaAdresa: city } } : {}) }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  // ARES vrací 400 i při příliš obecném dotazu (přes 1000 výsledků)
  if (res.status === 400) {
    const e = (await res.json().catch(() => ({}))) as { subKod?: string };
    return e.subKod === "VYSTUP_PRILIS_MNOHO_VYSLEDKU" ? { ok: false, reason: "too_many" } : { ok: true, total: 0, items: [] };
  }
  if (!res.ok) return { ok: false, reason: "unavailable" };
  const j = (await res.json()) as { pocetCelkem?: number; ekonomickeSubjekty?: AresSubject[] };
  const items = (j.ekonomickeSubjekty ?? []).map((s) => ({
    ico: s.ico, name: s.obchodniJmeno, city: s.sidlo?.nazevObce ?? "", ended: s.datumZaniku ?? null, person: PERSON_FORMS.has(s.pravniForma ?? ""),
  }));
  const value: SearchResult = { ok: true, total: j.pocetCelkem ?? items.length, items };
  searchCache.set(key, { at: Date.now(), value });
  if (searchCache.size > 2000) searchCache.delete(searchCache.keys().next().value!);
  return value;
}
