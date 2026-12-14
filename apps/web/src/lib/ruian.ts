import "server-only";

/**
 * Adresy z RÚIAN (státní registr adres) a SVJ na adrese z ARES.
 * - našeptávání podle prvních písmen: vyhledávací služba ČÚZK nad RÚIAN (zdarma, bez klíče),
 * - vybraná adresa → kódy obce, ulice a čísla popisného: ARES „standardizované adresy“,
 * - podle kódů → společenství vlastníků (právní forma 145) se sídlem na adrese: ARES vyhledávání subjektů.
 */

const CUZK_SUGGEST = "https://ags.cuzk.gov.cz/arcgis/rest/services/RUIAN/Vyhledavaci_sluzba_nad_daty_RUIAN/MapServer/exts/GeocodeSOE/suggest";
const ARES = "https://ares.gov.cz/ekonomicke-subjekty-v-be/rest";

export interface AddressParts {
  /** Celá adresa, jak ji píše RÚIAN (např. „Údolní 222/5, Brno-město, 60200 Brno“). */
  text: string;
  street: string;
  city: string;
  zip: string;
}

export interface SvjHit { ico: string; name: string; address: string }

export type SuggestResult = { ok: true; items: string[] } | { ok: false };

/** Až 8 adres (adresních míst), které začínají zadaným textem, např. „Údolní 5 Br“. */
export async function suggestAddresses(q: string): Promise<SuggestResult> {
  const text = q.trim().slice(0, 120);
  if (text.length < 3) return { ok: true, items: [] };
  const url = `${CUZK_SUGGEST}?${new URLSearchParams({ text, maxSuggestions: "12", f: "json" })}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return { ok: false };
    const j = (await res.json()) as { suggestions?: { text: string; type: string }[] };
    const items = (j.suggestions ?? []).filter((s) => s.type === "AdresniMisto").map((s) => s.text).slice(0, 8);
    return { ok: true, items };
  } catch {
    return { ok: false };
  }
}

interface AresAddress {
  textovaAdresa: string; kodObce?: number; kodUlice?: number; kodCastiObce?: number;
  cisloDomovni?: number; typCisloDomovni?: number; cisloOrientacni?: number; cisloOrientacniPismeno?: string;
  nazevUlice?: string; nazevCastiObce?: string; nazevObce?: string; nazevMestskeCastiObvodu?: string; psc?: number;
}

export type SvjLookup =
  | { ok: true; address: AddressParts; svj: SvjHit[] }
  | { ok: false; reason: "not_found" | "unavailable" };

/** Adresa vybraná z našeptávače → rozpad na ulici, obec a PSČ + SVJ se sídlem v tomto domě. */
export async function lookupSvjAtAddress(text: string): Promise<SvjLookup> {
  const t = text.trim().slice(0, 200);
  if (t.length < 3) return { ok: false, reason: "not_found" };
  let a: AresAddress | undefined;
  try {
    const res = await fetch(`${ARES}/standardizovane-adresy/vyhledat`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ textovaAdresa: t, pocet: 5, start: 0, typStandardizaceAdresy: "VYHOVUJICI_ADRESY" }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { ok: false, reason: res.status === 400 ? "not_found" : "unavailable" };
    const j = (await res.json()) as { standardizovaneAdresy?: AresAddress[] };
    const list = j.standardizovaneAdresy ?? [];
    a = list.find((x) => x.textovaAdresa === t) ?? (list.length === 1 ? list[0] : undefined);
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  if (!a || !a.kodObce || !a.cisloDomovni) return { ok: false, reason: "not_found" };

  const co = a.cisloOrientacni ? `${a.cisloOrientacni}${a.cisloOrientacniPismeno ?? ""}` : "";
  const cp = a.typCisloDomovni === 2 ? `č.ev. ${a.cisloDomovni}` : String(a.cisloDomovni);
  const number = co ? `${cp}/${co}` : cp;
  const address: AddressParts = {
    text: a.textovaAdresa,
    street: `${a.nazevUlice ?? a.nazevCastiObce ?? a.nazevObce ?? ""} ${number}`.trim(),
    city: a.nazevMestskeCastiObvodu && /^Praha \d+$/.test(a.nazevMestskeCastiObvodu) ? a.nazevMestskeCastiObvodu : (a.nazevObce ?? ""),
    zip: a.psc ? String(a.psc).replace(/^(\d{3})(\d{2})$/, "$1 $2") : "",
  };

  // Hledá se podle domu (č. p.), ne podle vchodu (č. o.): SVJ bývá zapsané na jednom z vchodů domu.
  const sidlo: Record<string, number> = { kodObce: a.kodObce, cisloDomovni: a.cisloDomovni };
  if (a.kodUlice) sidlo.kodUlice = a.kodUlice;
  else if (a.kodCastiObce) sidlo.kodCastiObce = a.kodCastiObce;
  try {
    const res = await fetch(`${ARES}/ekonomicke-subjekty/vyhledat`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sidlo, pravniForma: ["145"], pocet: 20, start: 0 }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { ok: true, address, svj: [] };
    const j = (await res.json()) as {
      ekonomickeSubjekty?: { ico: string; obchodniJmeno: string; datumZaniku?: string; sidlo?: { textovaAdresa?: string } }[];
    };
    const svj = (j.ekonomickeSubjekty ?? [])
      .filter((e) => !e.datumZaniku)
      .map((e) => ({ ico: e.ico, name: e.obchodniJmeno, address: e.sidlo?.textovaAdresa ?? "" }));
    return { ok: true, address, svj };
  } catch {
    return { ok: true, address, svj: [] };
  }
}
