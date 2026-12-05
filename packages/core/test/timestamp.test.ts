import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { buildTimestampRequest, parseTimestampResponse } from "../src/index.ts";

// skutečná odpověď DigiCert TSA na otisk SHA-256("iremeslo-test"), čas 5. 12. 2026 01:05:22 UTC
const HASH = "51dbbb3c31f253896efd28db31811c6ce4135d506fc6415ba5ec5caf737b8f0a";
const resp = new Uint8Array(readFileSync(new URL("./fixtures/tsa-digicert.tsr", import.meta.url)));

test("odpověď TSA: token a čas razítka", () => {
  const r = parseTimestampResponse(resp, HASH);
  assert.equal(r.genTime.toISOString().slice(0, 19), "2026-12-05T01:05:22");
  assert.ok(r.token.length > 1000 && r.token[0] === 0x30);
});

test("odpověď TSA na jiný otisk se odmítne", () => {
  assert.throws(() => parseTimestampResponse(resp, "0".repeat(64)), /otisk/);
});

test("odmítnuté razítko (status 2) a nesmysl se odmítnou", () => {
  assert.throws(() => parseTimestampResponse(Uint8Array.from([0x30, 0x05, 0x30, 0x03, 0x02, 0x01, 0x02]), HASH), /odmítla/);
  assert.throws(() => parseTimestampResponse(Uint8Array.from([0x01, 0x02]), HASH));
});

test("žádost o razítko je platné DER (ověří openssl, je-li k dispozici)", () => {
  const req = buildTimestampRequest(HASH, Uint8Array.from([0x80, 1, 2, 3, 4, 5, 6, 7]));
  assert.equal(req[0], 0x30);
  assert.ok(Buffer.from(req).includes(Buffer.from(HASH, "hex")));
  assert.throws(() => buildTimestampRequest("abc", new Uint8Array(8)));
  let text: string;
  try {
    text = execFileSync("openssl", ["ts", "-query", "-in", "/dev/stdin", "-text"], { input: Buffer.from(req) }).toString();
  } catch {
    return; // bez openssl jen strukturální kontrola
  }
  assert.match(text, /Hash Algorithm: sha256/);
  assert.match(text, /Certificate required: yes/);
  assert.match(text.replace(/[\s:-]/g, "").toLowerCase(), new RegExp(HASH.slice(0, 16)));
});
