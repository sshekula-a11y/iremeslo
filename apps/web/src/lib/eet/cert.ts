import "server-only";
import { createPrivateKey, createPublicKey, X509Certificate } from "node:crypto";
import forge from "node-forge";
import { isEic } from "@iremeslo/core";

export class CertError extends Error {}

export interface ParsedCert {
  keyPem: string;
  certB64: string;
  eic: string;
  subject: string;
  notAfter: Date;
}

/**
 * Přečte pokladní certifikát z DIS+ (PKCS#12, .p12/.pfx) chráněný heslem. Certifikáty EET používají
 * i staré šifrování (RC2-40), které Node neumí – proto node-forge.
 */
export function parseP12(bytes: Uint8Array, password: string): ParsedCert {
  if (bytes.length < 100 || bytes.length > 50_000) throw new CertError("Soubor nevypadá jako certifikát .p12.");
  let p12: forge.pkcs12.Pkcs12Pfx;
  try {
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(Buffer.from(bytes).toString("binary")));
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, password);
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    throw new CertError(/password|MAC/i.test(m) ? "Heslo k certifikátu nesedí." : "Soubor se nepodařilo přečíst – nahrajte certifikát .p12 stažený z DIS+.");
  }
  const keyBags = [
    ...(p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? []),
    ...(p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] ?? []),
  ];
  const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [];
  const key = keyBags.find((b) => b.key)?.key;
  if (!key) throw new CertError("V souboru chybí soukromý klíč.");
  const keyPem = forge.pki.privateKeyToPem(key);
  const pub = createPublicKey(createPrivateKey(keyPem)).export({ type: "spki", format: "der" });
  // certifikát poplatníka = ten, jehož veřejný klíč patří k soukromému klíči (ostatní jsou certifikáty CA)
  for (const b of certBags) {
    if (!b.cert) continue;
    const der = Buffer.from(forge.asn1.toDer(forge.pki.certificateToAsn1(b.cert)).getBytes(), "binary");
    const x = new X509Certificate(der);
    if (!x.publicKey.export({ type: "spki", format: "der" }).equals(pub)) continue;
    const cn = x.subject.split("\n").find((l) => l.startsWith("CN="))?.slice(3) ?? "";
    if (!isEic(cn)) throw new CertError("Certifikát není pokladní certifikát EET (jméno neobsahuje DIČ).");
    const notAfter = new Date(x.validTo);
    if (notAfter.getTime() < Date.now()) throw new CertError("Platnost certifikátu už skončila – vygenerujte v DIS+ nový.");
    return { keyPem, certB64: der.toString("base64"), eic: cn, subject: x.subject.replace(/\n/g, ", "), notAfter };
  }
  throw new CertError("V souboru chybí certifikát k soukromému klíči.");
}
