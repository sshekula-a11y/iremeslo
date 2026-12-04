import { test } from "node:test";
import assert from "node:assert/strict";
import { manualNumberError, previewNextNumber } from "../src/index.ts";

test("ruční číslo faktury: povolené tvary", () => {
  for (const ok of ["FV-2026-045", "2026045", "F2026/12", "2026.001", "A_7"]) assert.equal(manualNumberError(ok), null, ok);
  assert.equal(manualNumberError("  FV-2026-045  "), null);
});

test("ruční číslo faktury: chyby", () => {
  assert.match(manualNumberError("")!, /Zadejte/);
  assert.match(manualNumberError("FV-ABC")!, /číslice/);
  assert.match(manualNumberError("FV 2026 1")!, /jen písmena/);
  assert.match(manualNumberError("Č-2026-1")!, /jen písmena/);
  assert.match(manualNumberError("-2026")!, /jen písmena/);
  assert.match(manualNumberError("12345678901")!, /10 číslic/);
  assert.match(manualNumberError("F".repeat(29) + "12")!, /30 znaků/);
});

test("náhled dalšího čísla v řadě", () => {
  assert.equal(previewNextNumber("FV-{RRRR}-{NNN}", 2026, 4), "FV-2026-004");
  assert.equal(previewNextNumber("{RRRR}{NNN}", 2026, 12), "2026012");
  assert.equal(previewNextNumber("{RRRR}{NNN}", 2026, 1000), "");
});
