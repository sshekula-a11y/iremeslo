import { assetRate, type AssetUnit } from "@iremeslo/core";
import { toHundredths } from "@/lib/money";

/** Řádek tabulky assets (numeric z databáze jako text). */
export interface AssetRow {
  id: string; name: string; kind: "vehicle" | "machine" | "tool"; unit: AssetUnit;
  purchase_price: string; residual_value: string; lifetime_units: number; running_cost: string;
  annual_costs: string; units_per_year: number | null; purchased_on: string | null; note: string | null; active: boolean;
  /** jen u aut: cena paliva Kč/l a spotřeba l/100 km, z nich running_cost */
  fuel_price?: string | null; fuel_consumption?: string | null;
  /** palivo s automatickou cenou podle ČSÚ; null = vlastní cena za litr */
  fuel_type?: FuelType | null;
  /** ojeté: najeto / odpracováno při koupi; null = nové */
  used_at_purchase?: number | null;
  /** rok výroby (r. v.) */
  year_made?: number | null;
}

export type FuelType = "diesel" | "petrol" | "lpg";
export const FUEL_TYPES: FuelType[] = ["diesel", "petrol", "lpg"];
export const FUEL_LABEL: Record<FuelType, string> = { diesel: "Nafta", petrol: "Benzín Natural 95", lpg: "LPG" };
/** Krátký název do výběru (úzký displej). */
export const FUEL_SHORT: Record<FuelType, string> = { diesel: "Nafta", petrol: "Benzín 95", lpg: "LPG" };
/** 2. pád pro věty „Cenu … hlídáme“. */
export const FUEL_GENITIVE: Record<FuelType, string> = { diesel: "nafty", petrol: "benzínu", lpg: "LPG" };
/** Aktuální průměrná cena paliva (tabulka fuel_prices, ČSÚ týdně). */
export interface FuelPrice { fuel: FuelType; price: string; week: string }
/** „2026-W48“ → „48. týden 2026“ */
export const fuelWeek = (w: string) => { const m = /^(\d{4})-W(\d{2})$/.exec(w); return m ? `${Number(m[2])}. týden ${m[1]}` : w; };

export const ASSET_KIND = { vehicle: "Auto / dodávka", machine: "Stroj", tool: "Nářadí" } as const;
export const ASSET_UNIT = { km: "km", hod: "hodinu", den: "den" } as const;

export function rateOf(a: AssetRow) {
  return assetRate({
    purchasePrice: toHundredths(a.purchase_price), residualValue: toHundredths(a.residual_value), lifetimeUnits: a.lifetime_units, usedAtPurchase: a.used_at_purchase ?? undefined, unit: a.unit,
    runningCostPerUnit: toHundredths(a.running_cost), annualCosts: toHundredths(a.annual_costs), unitsPerYear: a.units_per_year ?? undefined,
  });
}
