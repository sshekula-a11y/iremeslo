import { test } from "node:test";
import assert from "node:assert/strict";
import { suggestEmail } from "../src/index.ts";

test("překlepy v e-mailu: návrh opravy", () => {
  const cases: [string, string][] = [
    ["jan@gmail.cz", "jan@gmail.com"], ["jan@gmail.con", "jan@gmail.com"], ["jan@gmial.com", "jan@gmail.com"], ["jan@gmai.com", "jan@gmail.com"],
    ["jan@gnail.com", "jan@gmail.com"], ["jan@gamil.com", "jan@gmail.com"], ["jan@seznam.com", "jan@seznam.cz"], ["jan@sezanm.cz", "jan@seznam.cz"],
    ["jan@seznma.cz", "jan@seznam.cz"], ["jan@seznam.cy", "jan@seznam.cz"], ["jan@seznam", "jan@seznam.cz"], ["jan@centrum.com", "jan@centrum.cz"],
    ["jan@cetrum.cz", "jan@centrum.cz"], ["jan@icloud.cz", "jan@icloud.com"], ["jan@hotmial.com", "jan@hotmail.com"], ["jan@outlook.con", "jan@outlook.com"],
    ["Jan.Novak@Gmail.CZ ", "jan.novak@gmail.com"], ["jan@seznam.cz.", "jan@seznam.cz"], ["jan@seznam,cz", "jan@seznam.cz"],
  ];
  for (const [i, o] of cases) assert.equal(suggestEmail(i), o, i);
});

test("správné nebo neznámé adresy se nechají být", () => {
  for (const e of ["jan@gmail.com", "jan@seznam.cz", "jan@email.cz", "jan@outlook.cz", "info@cistis.cz", "info@iremeslo.cz", "petr@firma-novak.cz",
    "jan@post.cz", "a@b.cz", "jan@centrum.cz", "nesmysl", "jan@", "@seznam.cz", "a@b@seznam.cz"]) {
    assert.equal(suggestEmail(e), null, e);
  }
});
