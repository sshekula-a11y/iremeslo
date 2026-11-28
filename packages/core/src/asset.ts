import { mulDivRound, type Money } from "./money.ts";

/**
 * Amortizace stroje, auta nebo nářadí → náklad na jednotku používání (1 km, 1 hodina, 1 den).
 * Všechny částky v haléřích (celá čísla), životnost a roční využití v celých jednotkách.
 *
 *   odpis za jednotku   = (pořizovací cena − zůstatková hodnota) ÷ životnost
 *   provoz za jednotku  = palivo / spotřební materiál na jednotku (zadává se přímo)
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

/** Náklad za použití: sazba × množství (množství v setinách jako jinde v kalkulaci). */
export function assetUsageCost(rate: Money, qtyHundredths: number): Money {
  return mulDivRound(rate, qtyHundredths, 100);
}
