import { mulDivRound, type Money } from "./money.ts";

/**
 * Amortizace stroje, auta nebo nářadí → náklad na jednotku používání (1 km, 1 hodina, 1 den).
 * Všechny částky v haléřích (celá čísla), životnost a roční využití v celých jednotkách.
 *
 *   odpis za jednotku   = (pořizovací cena − zůstatková hodnota) ÷ zbývající životnost
 *   zbývající životnost = celková životnost − najeto při koupi (u ojetého auta / stroje)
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
  /** ojeté: kolik už bylo najeto / odpracováno při koupi (odpis se rozpočítá jen na zbytek životnosti) */
  usedAtPurchase?: number;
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
  /** zbývající životnost (celková − najeto při koupi), na kterou se rozpočítá odpis */
  remainingUnits: number;
}

export function assetRate(a: AssetInput): AssetRate {
  if (!Number.isInteger(a.lifetimeUnits) || a.lifetimeUnits <= 0) throw new RangeError("životnost musí být kladné celé číslo");
  if (a.purchasePrice < 0 || a.residualValue < 0) throw new RangeError("ceny nesmí být záporné");
  if (a.residualValue > a.purchasePrice) throw new RangeError("zůstatková hodnota je vyšší než pořizovací cena");
  const used = a.usedAtPurchase && a.usedAtPurchase > 0 ? Math.trunc(a.usedAtPurchase) : 0;
  if (used >= a.lifetimeUnits) throw new RangeError("najeto při koupi je víc než celková životnost – zvyšte životnost");
  const remaining = a.lifetimeUnits - used;
  const perYear = a.unitsPerYear && a.unitsPerYear > 0 ? Math.trunc(a.unitsPerYear) : 0;
  const depreciation = mulDivRound(a.purchasePrice - a.residualValue, 1, remaining);
  const running = Math.max(0, a.runningCostPerUnit ?? 0);
  const fixed = perYear ? mulDivRound(Math.max(0, a.annualCosts ?? 0), 1, perYear) : 0;
  return {
    depreciation, running, fixed, total: depreciation + running + fixed,
    years: perYear ? Math.round((remaining / perYear) * 10) / 10 : null,
    remainingUnits: remaining,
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

/** Sazba DPH u pohonných hmot (§ 47 ZDPH, základní sazba). */
export const FUEL_VAT_PCT = 21;

/**
 * Cena paliva bez DPH pro plátce DPH (DPH si odečtou): 43,41 Kč s DPH → 35,88 Kč bez DPH.
 * Haléře, zaokrouhlení „půl nahoru“ stejně jako v databázi (app.asset_fuel_cost).
 */
export function fuelPriceWithoutVat(priceWithVat: Money): Money {
  return mulDivRound(priceWithVat, 100, 100 + FUEL_VAT_PCT);
}

/** Náklad za použití: sazba × množství (množství v setinách jako jinde v kalkulaci). */
export function assetUsageCost(rate: Money, qtyHundredths: number): Money {
  return mulDivRound(rate, qtyHundredths, 100);
}
