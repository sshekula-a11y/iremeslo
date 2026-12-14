import "server-only";

/**
 * Mapy.com (Seznam.cz) – hledání provozoven (POI, data firmy.cz) přes oficiální REST API.
 * Klíč z developer.mapy.com je v proměnné MAPY_API_KEY na Vercelu; bez něj se nic nevolá.
 * Dokumentace: https://api.mapy.com/v1/docs/geocode/
 */

export interface MapyPlace {
  name: string;
  /** Druh provozovny podle Mapy.com, např. „Autoservis“. */
  label: string;
  location: string;
  lon: number;
  lat: number;
}

export const mapyConfigured = () => !!process.env.MAPY_API_KEY?.trim();

/** Odkaz na místo na Mapy.com (veřejné URL API, bez klíče). */
export const mapyHref = (p: Pick<MapyPlace, "lon" | "lat">) =>
  `https://mapy.com/fnc/v1/showmap?mapset=basic&center=${p.lon},${p.lat}&zoom=17&marker=true`;

interface SuggestItem {
  name?: string;
  label?: string;
  location?: string;
  type?: string;
  position?: { lon?: number; lat?: number };
}

/** Převede odpověď Mapy.com na seznam provozoven (jen POI se souřadnicemi, bez duplicit). */
export function parseMapyItems(json: unknown, limit = 10): MapyPlace[] {
  const items = (json as { items?: SuggestItem[] } | null)?.items;
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const out: MapyPlace[] = [];
  for (const i of items) {
    const lon = Number(i.position?.lon), lat = Number(i.position?.lat);
    if (i.type !== "poi" || !i.name || !Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    const key = `${i.name}|${i.location ?? ""}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name: i.name, label: i.label ?? "", location: i.location ?? "", lon, lat });
    if (out.length >= limit) break;
  }
  return out;
}

/** Firmy z Mapy.com pro obor (např. „Autoservis“) v obci. Při chybě nebo bez klíče vrací prázdný seznam. */
export async function searchMapy(term: string, city: string, limit = 10): Promise<MapyPlace[]> {
  const key = process.env.MAPY_API_KEY?.trim();
  if (!key || !term.trim() || !city.trim()) return [];
  const qs = new URLSearchParams({ query: `${term} ${city}`.slice(0, 150), lang: "cs", limit: "15", type: "poi" });
  qs.append("locality", city);
  try {
    const res = await fetch(`https://api.mapy.com/v1/suggest?${qs}`, {
      headers: { "X-Mapy-Api-Key": key, Accept: "application/json" },
      signal: AbortSignal.timeout(4000),
      next: { revalidate: 86400 },
    });
    if (!res.ok) {
      console.error("Mapy.com", res.status);
      return [];
    }
    return parseMapyItems(await res.json(), limit);
  } catch (e) {
    console.error("Mapy.com", e instanceof Error ? e.message : e);
    return [];
  }
}
