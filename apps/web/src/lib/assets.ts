import { assetRate, type AssetUnit } from "@iremeslo/core";
import { toHundredths } from "@/lib/money";

/** Řádek tabulky assets (numeric z databáze jako text). */
export interface AssetRow {
  id: string; name: string; kind: "vehicle" | "machine" | "tool"; unit: AssetUnit;
  purchase_price: string; residual_value: string; lifetime_units: number; running_cost: string;
  annual_costs: string; units_per_year: number | null; purchased_on: string | null; note: string | null; active: boolean;
  /** jen u aut: cena paliva Kč/l a spotřeba l/100 km, z nich running_cost */
  fuel_price?: string | null; fuel_consumption?: string | null;
}

export const ASSET_KIND = { vehicle: "Auto / dodávka", machine: "Stroj", tool: "Nářadí" } as const;
export const ASSET_UNIT = { km: "km", hod: "hodinu", den: "den" } as const;

export function rateOf(a: AssetRow) {
  return assetRate({
    purchasePrice: toHundredths(a.purchase_price), residualValue: toHundredths(a.residual_value), lifetimeUnits: a.lifetime_units, unit: a.unit,
    runningCostPerUnit: toHundredths(a.running_cost), annualCosts: toHundredths(a.annual_costs), unitsPerYear: a.units_per_year ?? undefined,
  });
}
