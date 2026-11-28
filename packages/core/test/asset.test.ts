import { test } from "node:test";
import assert from "node:assert/strict";
import { assetRate, assetUsageCost } from "../src/index.ts";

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
