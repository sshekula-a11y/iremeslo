import { mulDivRound, type Money } from "./money.ts";

/**
 * Amortizace stroje, auta nebo nářadí → náklad na jednotku používání (1 km, 1 hodina, 1 den).
 * Všechny částky v haléřích (celá čísla), životnost a roční využití v celých jednotkách.
 *
 *   odpis za jednotku   = (pořizovací cena − zůstatková hodnota) ÷ životnost
 *   provoz za jednotku  = palivo / spotřební materiál na jednotku; u aut z ceny paliva a spotřeby (fuelCostPerKm)
 *   roční náklady       = pojištění, STK, servis za rok ÷ využití za rok
 *   sazba               = odpis + provoz + roční náklady na jednotku
 */
export type AssetUnit = "km" | "hod" | "den";

export interface AssetInput {
  purchasePrice: Money;
  residualValue: Money;
  /** celková životnost v jednotkách (např. 250 000 km, 2 000 hodin) */
  lifetimeUnits: number;
  unit: AssetUnit;
  /** provozní náklady na jednotku (palivo, nafta, filtry…) */
  runningCostPerUnit?: Money;
  /** pevné roční náklady (pojištění, STK, dálniční známka, servis) */
  annualCosts?: Money;
  /** kolik jednotek ročně najezdíte / odpracujete (pro rozpočítání ročních nákladů) */
  unitsPerYear?: number;
}

export interface AssetRate {
  depreciation: Money;
  running: Money;
  fixed: Money;
  total: Money;
  /** za kolik let se stroj při daném ročním využití odepíše (null, když využití není zadané) */
  years: number | null;
}

export function assetRate(a: AssetInput): AssetRate {
  if (!Number.isInteger(a.lifetimeUnits) || a.lifetimeUnits <= 0) throw new RangeError("životnost musí být kladné celé číslo");
  if (a.purchasePrice < 0 || a.residualValue < 0) throw new RangeError("ceny nesmí být záporné");
  if (a.residualValue > a.purchasePrice) throw new RangeError("zůstatková hodnota je vyšší než pořizovací cena");
  const perYear = a.unitsPerYear && a.unitsPerYear > 0 ? Math.trunc(a.unitsPerYear) : 0;
  const depreciation = mulDivRound(a.purchasePrice - a.residualValue, 1, a.lifetimeUnits);
  const running = Math.max(0, a.runningCostPerUnit ?? 0);
  const fixed = perYear ? mulDivRound(Math.max(0, a.annualCosts ?? 0), 1, perYear) : 0;
  return {
    depreciation, running, fixed, total: depreciation + running + fixed,
    years: perYear ? Math.round((a.lifetimeUnits / perYear) * 10) / 10 : null,
  };
}

/**
 * Palivo na 1 km z ceny za litr a spotřeby na 100 km: 38,90 Kč/l × 9,5 l/100 km = 3,70 Kč/km.
 * Cena v haléřích, spotřeba v setinách litru (9,5 l = 950); výsledek zaokrouhlený na haléře.
 */
export function fuelCostPerKm(pricePerLiter: Money, litersPer100kmHundredths: number): Money {
  if (pricePerLiter < 0 || litersPer100kmHundredths < 0) throw new RangeError("cena paliva ani spotřeba nesmí být záporné");
  return mulDivRound(pricePerLiter, litersPer100kmHundredths, 10_000);
}

/** Náklad za použití: sazba × množství (množství v setinách jako jinde v kalkulaci). */
export function assetUsageCost(rate: Money, qtyHundredths: number): Money {
  return mulDivRound(rate, qtyHundredths, 100);
}
