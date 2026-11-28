"use server";

import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { StockItem } from "./StockForms";

export type ScanResult =
  | { ok: false; error: string }
  | { ok: true; code: string; item: StockItem }
  | { ok: true; code: string; item: null; suggestion: { name: string; unit: string; source: string } | null };

const SOURCES = [
  { label: "Open Food Facts", url: "https://world.openfoodfacts.org/api/v2/product/" },
  { label: "Open Products Facts", url: "https://world.openproductsfacts.org/api/v2/product/" },
];

/**
 * Název položky z veřejné databáze: značka (jen když už není v názvu) + název + balení.
 * „Ferrero, Nutella“ / „Nutella“ / „400 g e“ → „Nutella 400 g“; firmu výrobce („COCA-COLA SERVICES SA/NV“) nepřidáváme.
 */
function productName(base: string, brands: string, quantity: string) {
  const brand = brands.split(",").map((b) => b.trim()).find(Boolean) ?? "";
  const firstWord = brand.split(/\s+/)[0]?.toLowerCase() ?? "";
  const looksLikeCompany = /\b(s\.?r\.?o|a\.?s|gmbh|sa|nv|ltd|inc|services|spol)\b/i.test(brand);
  const withBrand = brand && !looksLikeCompany && !base.toLowerCase().includes(firstWord) ? `${brand} ${base}` : base;
  const qty = quantity.replace(/\s+[e℮]$/i, "").trim(); // „400 g e“ (odhadní značka) → „400 g“
  return `${withBrand}${qty && !withBrand.toLowerCase().includes(qty.toLowerCase()) ? ` ${qty}` : ""}`.slice(0, 160);
}

/** Veřejné databáze výrobků (bez klíče). Stavební materiál v nich často chybí – pak vrátí null. */
async function publicLookup(gtin: string): Promise<{ name: string; unit: string; source: string } | null> {
  const tries = SOURCES.map(async (s) => {
    const res = await fetch(`${s.url}${gtin}.json?fields=product_name,product_name_cs,brands,quantity`, {
      headers: { "User-Agent": "iRemeslo.cz/1.0 (sklad; info@iremeslo.cz)" },
      signal: AbortSignal.timeout(3500),
      next: { revalidate: 86400 },
    });
    if (!res.ok) throw new Error(String(res.status));
    const j = (await res.json()) as { status?: number; product?: { product_name?: string; product_name_cs?: string; brands?: string; quantity?: string } };
    const p = j.product;
    const base = (p?.product_name_cs || p?.product_name || "").trim();
    if (j.status !== 1 || !base) throw new Error("nenalezeno");
    return { name: productName(base, p?.brands ?? "", p?.quantity ?? ""), unit: "ks", source: s.label };
  });
  try { return await Promise.any(tries); } catch { return null; }
}

/** Co je pod naskenovaným kódem: vlastní položka skladu → sdílený název z iRemeslo → veřejné databáze. */
export async function lookupCode(raw: string): Promise<ScanResult> {
  const company = await requireStaff();
  const code = String(raw ?? "").replace(/\s+/g, "").slice(0, 40);
  if (!code) return { ok: false, error: "Kód se nepodařilo přečíst." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("barcode_lookup", { p_company: company.id, p_code: code });
  if (error || !data) return { ok: false, error: "Kód se nepodařilo vyhledat." };
  const r = data as { code: string; item?: StockItem | null; gtin?: boolean; suggestion?: { name: string; unit: string; source: string } | null };
  if (r.item) return { ok: true, code: r.code, item: r.item };
  let suggestion = r.suggestion ? { ...r.suggestion, source: "iRemeslo (zadala jiná firma)" } : null;
  if (!suggestion && r.gtin) suggestion = await publicLookup(r.code);
  return { ok: true, code: r.code, item: null, suggestion };
}
