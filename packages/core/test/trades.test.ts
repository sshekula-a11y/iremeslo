import { test } from "node:test";
import assert from "node:assert/strict";
import { checkWork, FREE_TRADE, hasTrade, howToGet, normalizeTradeText, type Trade } from "../src/index.ts";

const ids = (descs: string[], trades: Trade[]) => checkWork(descs, trades).map((c) => `${c.rule.id}:${c.coveredBy ? "ok" : "chybí"}`);

test("normalizace názvů živností (ARES má dvojité mezery)", () => {
  assert.equal(normalizeTradeText("Montáž, opravy, revize a zkoušky  zdvihacích zařízení"), "montaz, opravy, revize a zkousky zdvihacich zarizeni");
});

test("práce bez živnosti → co chybí", () => {
  assert.deepEqual(ids(["Elektroinstalace v kuchyni", "Malování bytu", "Doprava"], []), ["elektro:chybí", "malir:chybí"]);
  // bez diakritiky i velkými písmeny
  assert.deepEqual(ids(["OBKLADY KOUPELNY", "pokladka plovouci podlahy"], []), ["zednictvi:chybí", "podlahy:chybí"]);
  assert.deepEqual(ids(["Hodinová sazba", "Materiál", ""], []), []);
});

test("řemeslná živnost kryje práci", () => {
  const trades: Trade[] = [{ kind: "R", name: "Malířství, lakýrnictví,  natěračství", fields: [] }];
  assert.deepEqual(ids(["Výmalba 2× bílá", "Tapetování obýváku"], trades), ["malir:ok", "tapety:ok"]);
});

test("obor volné živnosti a provádění staveb jako alternativy", () => {
  const free: Trade[] = [{ kind: "L", name: FREE_TRADE, fields: ["Přípravné a dokončovací stavební práce, specializované stavební činnosti"] }];
  assert.deepEqual(ids(["Montáž žaluzií", "Tapetování", "Malování"], free), ["malir:chybí", "tapety:ok", "stineni:ok"]);
  const stavby: Trade[] = [{ kind: "V", name: "Provádění staveb, jejich změn a odstraňování", fields: [] }];
  // stavební řemesla ano, elektro ne (vyhrazená technická zařízení)
  assert.deepEqual(ids(["Zdění příček", "Elektroinstalace"], stavby), ["elektro:chybí", "zednictvi:ok"]);
});

test("hasTrade: volná živnost se kontroluje podle oboru, ne podle názvu", () => {
  const free: Trade[] = [{ kind: "L", name: FREE_TRADE, fields: ["Velkoobchod a maloobchod"] }];
  assert.equal(hasTrade(free, { kind: "L", name: "Velkoobchod a maloobchod" }), true);
  assert.equal(hasTrade(free, { kind: "L", name: FREE_TRADE }), false);
});

test("rady, jak živnost získat", () => {
  assert.match(howToGet({ kind: "R", name: "Zednictví" }, []), /1 000 Kč.*výučním listem.*6 lety praxe.*odpovědného zástupce/s);
  assert.match(howToGet({ kind: "R", name: "Zednictví" }, [{ kind: "R", name: "Kamnářství", fields: [] }]), /500 Kč/);
  assert.match(howToGet({ kind: "L", name: "Sklenářské práce, rámování a paspartování" }, [{ kind: "L", name: FREE_TRADE, fields: [] }]), /bez poplatku/);
  assert.match(howToGet({ kind: "V", name: "Provádění staveb, jejich změn a odstraňování" }, []), /autorizace.*3 roky/s);
});

test("bez falešných shod", () => {
  assert.deepEqual(ids(["Hromosvod"], []), ["elektro:chybí"]);
  assert.deepEqual(ids(["Kámen na dlažbu – materiál"], []), ["zednictvi:chybí"]);
});
