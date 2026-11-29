import { test } from "node:test";
import assert from "node:assert/strict";
import { assetRate, assetUsageCost, fuelCostPerKm, fuelPriceWithoutVat } from "../src/index.ts";

test("dodávka: cena za 1 km", () => {
  // 900 000 Kč, po 250 000 km prodám za 200 000 Kč, nafta 3,50 Kč/km, pojištění+servis 36 000 Kč/rok při 40 000 km/rok
  const r = assetRate({ purchasePrice: 90_000_000, residualValue: 20_000_000, lifetimeUnits: 250_000, unit: "km",
    runningCostPerUnit: 350, annualCosts: 3_600_000, unitsPerYear: 40_000 });
  assert.equal(r.depreciation, 280);   // 2,80 Kč/km
  assert.equal(r.running, 350);        // 3,50 Kč/km
  assert.equal(r.fixed, 90);           // 0,90 Kč/km
  assert.equal(r.total, 720);          // 7,20 Kč/km
  assert.equal(r.years, 6.3);
  assert.equal(assetUsageCost(r.total, 12_000), 86_400); // 120 km = 864 Kč
});

test("stříkací stroj airless: cena za hodinu", () => {
  const r = assetRate({ purchasePrice: 12_000_000, residualValue: 0, lifetimeUnits: 1_500, unit: "hod", runningCostPerUnit: 1_500 });
  assert.equal(r.depreciation, 8_000); // 80 Kč/hod
  assert.equal(r.total, 9_500);        // 95 Kč/hod
  assert.equal(r.years, null);
  assert.equal(assetUsageCost(r.total, 650), 61_750); // 6,5 hod = 617,50 Kč
});

test("zaokrouhlení na haléře a nesmyslné vstupy", () => {
  assert.equal(assetRate({ purchasePrice: 100_000, residualValue: 0, lifetimeUnits: 3, unit: "den" }).depreciation, 33_333);
  assert.throws(() => assetRate({ purchasePrice: 100, residualValue: 0, lifetimeUnits: 0, unit: "km" }));
  assert.throws(() => assetRate({ purchasePrice: 100, residualValue: 200, lifetimeUnits: 10, unit: "km" }));
});

test("palivo na 1 km z ceny za litr a spotřeby", () => {
  assert.equal(fuelCostPerKm(3_890, 950), 370);   // 38,90 Kč/l × 9,5 l/100 km = 3,6955 → 3,70 Kč/km
  assert.equal(fuelCostPerKm(3_650, 700), 256);   // 36,50 × 7 l = 2,555 → 2,56 Kč/km
  assert.equal(fuelCostPerKm(0, 950), 0);
  assert.throws(() => fuelCostPerKm(-1, 950));
  // dodávka: odpis 2,80 + palivo 3,70 + roční náklady 0,90 = 7,40 Kč/km
  const r = assetRate({ purchasePrice: 90_000_000, residualValue: 20_000_000, lifetimeUnits: 250_000, unit: "km",
    runningCostPerUnit: fuelCostPerKm(3_890, 950), annualCosts: 3_600_000, unitsPerYear: 40_000 });
  assert.equal(r.total, 740);
});

test("ojeté auto: odpis jen na zbývající kilometry", () => {
  // koupeno za 400 000 Kč s najetými 120 000 km, vydrží celkem 300 000 km, na konci prodám za 50 000 Kč
  const r = assetRate({ purchasePrice: 40_000_000, residualValue: 5_000_000, lifetimeUnits: 300_000, usedAtPurchase: 120_000, unit: "km", unitsPerYear: 30_000 });
  assert.equal(r.remainingUnits, 180_000);
  assert.equal(r.depreciation, 194);    // 350 000 Kč ÷ 180 000 km = 1,94 Kč/km
  assert.equal(r.years, 6);             // 180 000 km při 30 000 km za rok
  // totéž auto jako nové by mělo nižší odpis na km
  const nove = assetRate({ purchasePrice: 40_000_000, residualValue: 5_000_000, lifetimeUnits: 300_000, unit: "km" });
  assert.equal(nove.depreciation, 117); // 350 000 ÷ 300 000 = 1,17 Kč/km
  assert.throws(() => assetRate({ purchasePrice: 100, residualValue: 0, lifetimeUnits: 1000, usedAtPurchase: 1000, unit: "km" }));
});

test("plátce DPH: palivo bez DPH", () => {
  assert.equal(fuelPriceWithoutVat(4_341), 3_588);              // 43,41 Kč s DPH → 35,88 Kč bez DPH
  assert.equal(fuelPriceWithoutVat(3_835), 3_169);              // 38,35 → 31,69
  assert.equal(fuelCostPerKm(fuelPriceWithoutVat(4_341), 950), 341); // 35,88 × 9,5 l = 3,41 Kč/km (s DPH 4,12)
});
