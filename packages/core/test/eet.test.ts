import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash, createVerify, X509Certificate } from "node:crypto";
import { buildEetEnvelope, eetAmount, eetBody, eetDateTime, eetSignedInfo, eetWithinLateLimit, eicFromDic, EetError, parseEetResponse, validateSale, type EetSale } from "../src/index.ts";

const fx = (n: string) => readFileSync(new URL(`./fixtures/${n}`, import.meta.url), "utf8");
const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("base64");

test("EET: čas v pražské zóně (zima +01:00, léto +02:00)", () => {
  assert.equal(eetDateTime(new Date("2027-01-15T13:05:09Z")), "2027-01-15T14:05:09+01:00");
  assert.equal(eetDateTime(new Date("2027-07-01T09:02:18Z")), "2027-07-01T11:02:18+02:00");
  assert.equal(eetDateTime(new Date("2026-12-31T23:30:00Z")), "2027-01-01T00:30:00+01:00");
});

test("EET: částka na dvě desetinná místa, storno záporné", () => {
  assert.equal(eetAmount(12345), "123.45");
  assert.equal(eetAmount(-8000), "-80.00");
  assert.equal(eetAmount(5), "0.05");
  assert.throws(() => eetAmount(1.5), EetError);
  assert.throws(() => eetAmount(10_000_000_000), EetError);
});

test("EET: EIČ z DIČ", () => {
  assert.equal(eicFromDic("cz 00000019"), "CZ00000019");
  assert.equal(eicFromDic("SK2020123456"), null);
  assert.equal(eicFromDic(null), null);
});

const sample: EetSale = {
  uuid: "03965780-6457-4842-bd80-5f9195c0b8c8", sentAt: new Date("2026-07-01T09:02:18Z"), first: true,
  eic: "CZ00000019", unitId: 303, registerId: "/5604/MA65", seq: "00/2224/SO57", saleAt: new Date("2026-07-01T09:02:18Z"), amount: 18858000,
};

test("EET: kontroly údajů", () => {
  validateSale(sample);
  assert.throws(() => validateSale({ ...sample, eic: "00000019" }), /EIČ/);
  assert.throws(() => validateSale({ ...sample, unitId: 0 }), /evidenční jednotky/);
  assert.throws(() => validateSale({ ...sample, registerId: "Pokladna č.1" }), /pokladního zařízení/);
  assert.throws(() => validateSale({ ...sample, seq: "x".repeat(26) }), /pořadové/);
});

test("EET: kanonický tvar sedí na vzorovou zprávu Finanční správy (otisk i podpis)", () => {
  const req = fx("eet-fs-sample-req.xml");
  const id = "id-73E2DBECC9F62C5AB8177998819768224";
  // vzor má čas v UTC a navíc cerp_zuct/urceno_cerp_zuct – tělo přepíšeme do jeho podoby a porovnáme postup
  const ours = eetBody(sample, id);
  assert.match(ours, /dat_trzby="2026-07-01T11:02:18\+02:00"/);
  const asSample = ours
    .replace(/2026-07-01T11:02:18\+02:00/g, "2026-07-01T09:02:18Z")
    .replace('<v4:Hlavicka dat_odesl="2026-07-01T09:02:18Z"', '<v4:Hlavicka dat_odesl="2026-07-01T09:02:18Z" overeni="false"')
    .replace('<v4:Data celk_trzba="188580.00"', '<v4:Data celk_trzba="188580.00" cerp_zuct="302.00"')
    .replace('porad_cis="00/2224/SO57"', 'porad_cis="00/2224/SO57" urceno_cerp_zuct="25.00"');
  const digest = sha(asSample);
  assert.equal(digest, req.match(/<ds:DigestValue>([^<]+)</)![1]);
  const cert = new X509Certificate(Buffer.from(req.match(/BinarySecurityToken[^>]*>([^<]+)</)![1]!, "base64"));
  const ok = createVerify("RSA-SHA256").update(eetSignedInfo(id, digest)).verify(cert.publicKey, req.match(/<ds:SignatureValue>([^<]+)</)![1]!, "base64");
  assert.equal(ok, true);
});

test("EET: obálka obsahuje podepsané tělo a certifikát", () => {
  const env = buildEetEnvelope({ ...sample, verifyOnly: true }, { certB64: "Q0VSVA==", sha256B64: sha, signB64: () => "U0lH" });
  assert.match(env, /^<soapenv:Envelope /);
  assert.match(env, /overeni="true"/);
  assert.match(env, /<ds:SignatureValue>U0lH<\/ds:SignatureValue>/);
  const body = env.slice(env.indexOf("<soapenv:Body"), env.indexOf("</soapenv:Envelope>"));
  assert.match(env, new RegExp(`<ds:DigestValue>${sha(body).replace(/[+/]/g, "\\$&")}</ds:DigestValue>`));
});

test("EET: odpovědi playgroundu (potvrzení s POK, ověřovací mód)", () => {
  const ok = parseEetResponse(fx("eet-pg-ok.xml"));
  assert.equal(ok.kind, "ok");
  if (ok.kind === "ok") { assert.match(ok.pok, /^[0-9a-f-]{36}-ff$/); assert.equal(ok.test, true); }
  const v = parseEetResponse(fx("eet-pg-verify.xml"));
  assert.equal(v.kind, "error");
  if (v.kind === "error") assert.equal(v.code, 0);
  const bad = parseEetResponse('<x:Odpoved xmlns:x="a"><x:Hlavicka uuid_zpravy="u"/><x:Chyba kod="4" test="true">Neplatny podpis SOAP zpravy</x:Chyba></x:Odpoved>');
  assert.deepEqual(bad, { kind: "error", uuid: "u", code: 4, text: "Neplatny podpis SOAP zpravy", test: true, warnings: [] });
  assert.throws(() => parseEetResponse("<html>Bad gateway</html>"), EetError);
});

test("EET: lhůta 48 hodin pro dodatečné odeslání", () => {
  const sale = new Date("2027-01-10T10:00:00Z");
  assert.equal(eetWithinLateLimit(sale, new Date("2027-01-12T10:00:00Z")), true);
  assert.equal(eetWithinLateLimit(sale, new Date("2027-01-12T10:00:01Z")), false);
});
