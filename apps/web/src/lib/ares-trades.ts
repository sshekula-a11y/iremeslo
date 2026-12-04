import "server-only";
import { isValidIco, normalizeIco, type Trade, type TradeKind } from "@iremeslo/core";

/**
 * Živnosti firmy z živnostenského rejstříku (ARES RZP).
 * Bereme jen názvy, druh a obory aktivních živností – jména, data narození a adresy osob
 * (angažované osoby, odpovědní zástupci) se nečtou ani neukládají.
 */
export type TradesResult =
  | { status: "ok"; trades: Trade[] }
  /** IČO v živnostenském rejstříku není (nebo firma nemá IČO). */
  | { status: "none"; trades: [] }
  /** ARES neodpověděl – rady pak říkají jen, jaká živnost je potřeba. */
  | { status: "unavailable"; trades: [] };

interface RzpTrade {
  predmetPodnikani?: string;
  druhZivnosti?: string;
  datumZaniku?: string;
  preruseniZivnosti?: { platnostOd?: string; platnostDo?: string }[] | null;
  oboryCinnosti?: { oborNazev?: string; platnostDo?: string }[];
}

const KINDS = new Set<TradeKind>(["R", "V", "K", "L"]);
const TTL = 6 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; value: TradesResult }>();
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** Aktivní živnosti (bez zaniklých a přerušených) z odpovědi ARES RZP. */
export function activeTrades(zivnosti: RzpTrade[], today = new Date().toISOString().slice(0, 10)): Trade[] {
  const out: Trade[] = [];
  for (const z of zivnosti) {
    const kind = z.druhZivnosti as TradeKind;
    if (!z.predmetPodnikani || !KINDS.has(kind)) continue;
    if (z.datumZaniku && z.datumZaniku <= today) continue;
    const paused = (z.preruseniZivnosti ?? []).some((p) => p.platnostOd && p.platnostOd <= today && (!p.platnostDo || p.platnostDo >= today));
    if (paused) continue;
    const fields = (z.oboryCinnosti ?? [])
      .filter((o) => o.oborNazev && !(o.platnostDo && o.platnostDo < today))
      .map((o) => clean(o.oborNazev!));
    out.push({ kind, name: clean(z.predmetPodnikani), fields });
  }
  return out;
}

export async function lookupTrades(raw: string | null | undefined): Promise<TradesResult> {
  if (!raw || !isValidIco(raw)) return { status: "none", trades: [] };
  const ico = normalizeIco(raw);
  const hit = cache.get(ico);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  let value: TradesResult;
  try {
    const res = await fetch(`https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty-rzp/${ico}`, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 404) value = { status: "none", trades: [] };
    else if (!res.ok) return { status: "unavailable", trades: [] };
    else {
      const j = (await res.json()) as { zaznamy?: { primarniZaznam?: boolean; zivnosti?: RzpTrade[] }[] };
      const z = j.zaznamy?.find((x) => x.primarniZaznam) ?? j.zaznamy?.[0];
      value = { status: "ok", trades: activeTrades(z?.zivnosti ?? []) };
    }
  } catch {
    return { status: "unavailable", trades: [] };
  }
  cache.set(ico, { at: Date.now(), value });
  return value;
}
