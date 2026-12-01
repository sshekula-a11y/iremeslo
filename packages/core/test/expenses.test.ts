import { test } from "node:test";
import assert from "node:assert/strict";
import { expenseNet, expensePeriod, summarizeExpenses } from "../src/index.ts";

test("bez DPH: z rozpisu, ze součtů, jinak celá částka", () => {
  assert.deepEqual(expenseNet({ total: "1434.00", category: "material", vat_rows: [{ rate: 21, base: 1000, vat: 210 }, { rate: 12, base: 200, vat: 24 }] }).base, 120000);
  assert.equal(expenseNet({ total: "1210.00", vat_base: "1000.00", vat: "210.00", category: "x" }).vat, 21000);
  assert.deepEqual(expenseNet({ total: "250", category: "x" }), { gross: 25000, base: 25000, vat: 0, rows: [] });
});

test("součty za období po kategoriích a sazbách, cizí měna se nesčítá", () => {
  const s = summarizeExpenses([
    { total: "1434.00", category: "material", vat_rows: [{ rate: 21, base: 1000, vat: 210 }, { rate: 12, base: 200, vat: 24 }] },
    { total: "605.00", category: "material", vat_rows: [{ rate: 21, base: 500, vat: 105 }] },
    { total: "1520.00", category: "phm" },
    { total: "99.90", category: "jine", currency: "EUR" },
  ]);
  assert.equal(s.count, 4);
  assert.equal(s.czkCount, 3);
  assert.equal(s.gross, 355900);
  assert.equal(s.base, 322000);
  assert.equal(s.vat, 33900);
  assert.deepEqual(s.byRate, [{ rate: 21, base: 150000, vat: 31500 }, { rate: 12, base: 20000, vat: 2400 }]);
  assert.equal(s.withoutBreakdown, 152000);
  assert.deepEqual(s.byCategory.map((c) => [c.category, c.count, c.gross]), [["material", 2, 203900], ["phm", 1, 152000]]);
});

test("období: měsíc, čtvrtletí, rok, neplatné = aktuální měsíc", () => {
  const T = "2026-11-30";
  assert.deepEqual(expensePeriod("2026-02", T), { key: "2026-02", from: "2026-02-01", to: "2026-02-28", label: "únor 2026", kind: "month" });
  assert.deepEqual(expensePeriod("2024-02", T).to, "2024-02-29");
  assert.deepEqual(expensePeriod("2026-Q4", T), { key: "2026-Q4", from: "2026-10-01", to: "2026-12-31", label: "4. čtvrtletí 2026", kind: "quarter" });
  assert.deepEqual(expensePeriod("2025", T).to, "2025-12-31");
  assert.equal(expensePeriod("blbost", T).key, "2026-11");
  assert.equal(expensePeriod("1999-01", T).key, "2026-11");
});

test("náklad účtenky pro zakázku: plátce bez DPH, neplátce s DPH, cizí měna 0", async () => {
  const { expenseJobCost } = await import("../src/index.ts");
  const r = { total: "1210.00", category: "material", vat_rows: [{ rate: 21, base: 1000, vat: 210 }] };
  assert.equal(expenseJobCost(r, true), 100000);
  assert.equal(expenseJobCost(r, false), 121000);
  assert.equal(expenseJobCost({ total: "50", category: "x", currency: "EUR" }, false), 0);
});
