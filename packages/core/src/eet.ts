/**
 * EET 2.0 – datová zpráva evidované tržby podle rozhraní v4.1 (SOAP 1.1 + WS-Security, RSA-SHA256).
 *
 * Zprávu skládáme rovnou v kanonickém tvaru (exc-c14n): tělo i SignedInfo jsou přesně ty řetězce,
 * ze kterých se počítá otisk a podpis, takže není potřeba XML knihovna. Postup je ověřený na vzorové
 * zprávě Finanční správy (CZ00000019.eet.v4.req.xml – shodný otisk i platný podpis).
 * Kryptografii (SHA-256, podpis RSA) dodává volající, jádro zůstává bez závislostí.
 */

export const EET_URL = {
  production: "https://trzbyeet.gov.cz/eet/services/EETServiceSOAP/v4",
  playground: "https://pg.trzbyeet.gov.cz/eet/services/EETServiceSOAP/v4",
} as const;
export type EetEnvironment = keyof typeof EET_URL;

/** Zákonná lhůta pro dodatečné odeslání po výpadku (§ 20 zákona o evidenci tržeb). */
export const EET_LATE_HOURS = 48;

export interface EetSale {
  uuid: string;
  /** okamžik odeslání (pro opakované odeslání nový) */
  sentAt: Date;
  first: boolean;
  verifyOnly?: boolean;
  eic: string;
  unitId: number;
  registerId: string;
  seq: string;
  saleAt: Date;
  /** celková částka v haléřích (záporná = storno/vratka) */
  amount: number;
}

export class EetError extends Error {}

const NS = {
  soap: "http://schemas.xmlsoap.org/soap/envelope/",
  v4: "http://fs.gov.cz/eet/schema/v4",
  wsse: "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd",
  wsu: "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd",
  ds: "http://www.w3.org/2000/09/xmldsig#",
  c14n: "http://www.w3.org/2001/10/xml-exc-c14n#",
};

const ID_RE = /^[0-9a-zA-Z.,:;/#\-_ ]{1,20}$/;
const SEQ_RE = /^[0-9a-zA-Z.,:;/#\-_ ]{1,25}$/;
const EIC_RE = /^CZ[0-9]{8,10}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const isEic = (s: string) => EIC_RE.test(s);
export const isEetRegisterId = (s: string) => ID_RE.test(s);

/** EIČ z IČO/DIČ firmy: „CZ“ + číslice (u fyzické osoby bez DIČ to vyplní uživatel sám). */
export function eicFromDic(dic: string | null | undefined): string | null {
  const s = (dic ?? "").replace(/\s+/g, "").toUpperCase();
  return EIC_RE.test(s) ? s : null;
}

/** Datum a čas v pražském čase s povinnou zónou: 2027-01-15T14:05:09+01:00 (zima) / +02:00 (léto). */
export function eetDateTime(d: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZoneName: "longOffset",
    }).formatToParts(d).map((p) => [p.type, p.value]),
  ) as Record<string, string>;
  const off = (parts.timeZoneName ?? "GMT").replace("GMT", "") || "+00:00";
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${off}`;
}

/** Částka v haléřích → „1234.50“ / „-80.00“ (přesně dvě desetinná místa). */
export function eetAmount(hundredths: number): string {
  if (!Number.isInteger(hundredths)) throw new EetError("Částka musí být v celých haléřích.");
  if (Math.abs(hundredths) >= 10_000_000_000) throw new EetError("Částka je mimo povolený rozsah.");
  const sign = hundredths < 0 ? "-" : "";
  const a = Math.abs(hundredths);
  return `${sign}${Math.floor(a / 100)}.${String(a % 100).padStart(2, "0")}`;
}

/** Kontrola údajů před sestavením zprávy (kritické kontroly, které jde ověřit u nás). */
export function validateSale(s: EetSale): void {
  if (!UUID_RE.test(s.uuid)) throw new EetError("Neplatný identifikátor zprávy.");
  if (!EIC_RE.test(s.eic)) throw new EetError("EIČ musí mít tvar CZ a 8–10 číslic (DIČ).");
  if (!Number.isInteger(s.unitId) || s.unitId < 1 || s.unitId > 999_999_999) throw new EetError("Označení evidenční jednotky musí být číslo z DIS+ (1–999999999).");
  if (!ID_RE.test(s.registerId)) throw new EetError("Označení pokladního zařízení: 1–20 znaků (písmena bez diakritiky, číslice, - _ / . , : ; # mezera).");
  if (!SEQ_RE.test(s.seq)) throw new EetError("Neplatné pořadové číslo tržby.");
  eetAmount(s.amount);
}

const attrs = (o: Record<string, string>) => Object.keys(o).sort().map((k) => ` ${k}="${o[k]}"`).join("");

/** Tělo SOAP zprávy v kanonickém tvaru (exc-c14n s InclusiveNamespaces „v4“). */
export function eetBody(s: EetSale, bodyId: string): string {
  validateSale(s);
  const head: Record<string, string> = {
    dat_odesl: eetDateTime(s.sentAt),
    prvni_zaslani: s.first ? "true" : "false",
    uuid_zpravy: s.uuid.toLowerCase(),
  };
  if (s.verifyOnly) head.overeni = "true";
  const data: Record<string, string> = {
    celk_trzba: eetAmount(s.amount),
    dat_trzby: eetDateTime(s.saleAt),
    eic_popl: s.eic,
    id_jednotky: String(s.unitId),
    id_pokl: s.registerId,
    porad_cis: s.seq,
  };
  return `<soapenv:Body xmlns:soapenv="${NS.soap}" xmlns:v4="${NS.v4}" xmlns:wsu="${NS.wsu}" wsu:Id="${bodyId}">`
    + `<v4:Trzba><v4:Hlavicka${attrs(head)}></v4:Hlavicka><v4:Data${attrs(data)}></v4:Data></v4:Trzba></soapenv:Body>`;
}

/** SignedInfo v kanonickém tvaru (exc-c14n s InclusiveNamespaces „soapenv v4“). */
export function eetSignedInfo(bodyId: string, digestB64: string): string {
  return `<ds:SignedInfo xmlns:ds="${NS.ds}" xmlns:soapenv="${NS.soap}" xmlns:v4="${NS.v4}">`
    + `<ds:CanonicalizationMethod Algorithm="${NS.c14n}"><ec:InclusiveNamespaces xmlns:ec="${NS.c14n}" PrefixList="soapenv v4"></ec:InclusiveNamespaces></ds:CanonicalizationMethod>`
    + `<ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"></ds:SignatureMethod>`
    + `<ds:Reference URI="#${bodyId}"><ds:Transforms><ds:Transform Algorithm="${NS.c14n}"><ec:InclusiveNamespaces xmlns:ec="${NS.c14n}" PrefixList="v4"></ec:InclusiveNamespaces></ds:Transform></ds:Transforms>`
    + `<ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"></ds:DigestMethod><ds:DigestValue>${digestB64}</ds:DigestValue></ds:Reference></ds:SignedInfo>`;
}

export interface EetCrypto {
  /** certifikát poplatníka (DER v base64) */
  certB64: string;
  sha256B64(data: string): string;
  /** podpis RSA-SHA256, výsledek v base64 */
  signB64(data: string): string;
}

/** Celá podepsaná SOAP zpráva připravená k odeslání. */
export function buildEetEnvelope(s: EetSale, c: EetCrypto): string {
  const tag = s.uuid.replace(/-/g, "").toUpperCase();
  const bodyId = `id-${tag}`, tokId = `X509-${tag}`;
  const body = eetBody(s, bodyId);
  const signedInfo = eetSignedInfo(bodyId, c.sha256B64(body));
  const sig = c.signB64(signedInfo);
  return `<soapenv:Envelope xmlns:soapenv="${NS.soap}"><soapenv:Header>`
    + `<wsse:Security xmlns:wsse="${NS.wsse}" xmlns:wsu="${NS.wsu}">`
    + `<wsse:BinarySecurityToken EncodingType="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary" ValueType="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-x509-token-profile-1.0#X509v3" wsu:Id="${tokId}">${c.certB64}</wsse:BinarySecurityToken>`
    + `<ds:Signature xmlns:ds="${NS.ds}" Id="SIG-${tag}">${signedInfo}<ds:SignatureValue>${sig}</ds:SignatureValue>`
    + `<ds:KeyInfo Id="KI-${tag}"><wsse:SecurityTokenReference wsu:Id="STR-${tag}"><wsse:Reference URI="#${tokId}" ValueType="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-x509-token-profile-1.0#X509v3"/></wsse:SecurityTokenReference></ds:KeyInfo>`
    + `</ds:Signature></wsse:Security></soapenv:Header>${body}</soapenv:Envelope>`;
}

export interface EetWarning { code: number; text: string }
export type EetResponse =
  | { kind: "ok"; uuid: string | null; receivedAt: string | null; pok: string; test: boolean; warnings: EetWarning[] }
  | { kind: "error"; uuid: string | null; code: number; text: string; test: boolean; warnings: EetWarning[] };

const unescape = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&amp;/g, "&").trim();
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`))?.[1] ?? null;

/** Rozbor odpovědi: potvrzení s POK, nebo chyba s kódem (kód 0 = ověřovací mód bez chyb). */
export function parseEetResponse(xml: string): EetResponse {
  const head = xml.match(/<(?:[\w-]+:)?Hlavicka\b[^>]*>/)?.[0] ?? "";
  const uuid = attr(head, "uuid_zpravy");
  const warnings: EetWarning[] = [...xml.matchAll(/<(?:[\w-]+:)?Varovani\b([^>]*)>([\s\S]*?)<\/(?:[\w-]+:)?Varovani>/g)]
    .map((m) => ({ code: Number(attr(m[1]!, "kod_varov") ?? 0), text: unescape(m[2]!) }));
  const ok = xml.match(/<(?:[\w-]+:)?Potvrzeni\b[^>]*>/)?.[0];
  if (ok) {
    const pok = attr(ok, "pok");
    if (!pok) throw new EetError("Odpověď EET neobsahuje potvrzovací kód.");
    return { kind: "ok", uuid, receivedAt: attr(head, "dat_prij"), pok, test: attr(ok, "test") === "true", warnings };
  }
  const err = xml.match(/<(?:[\w-]+:)?Chyba\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[\w-]+:)?Chyba>)/);
  if (err) {
    return { kind: "error", uuid, code: Number(attr(err[1]!, "kod") ?? -999), text: unescape(err[2] ?? ""), test: attr(err[1]!, "test") === "true", warnings };
  }
  const fault = xml.match(/<faultstring>([\s\S]*?)<\/faultstring>/)?.[1];
  throw new EetError(fault ? `EET odmítlo zprávu: ${unescape(fault).slice(0, 200)}` : "Odpověď EET se nepodařilo přečíst.");
}

/** Smí se tržba ještě odeslat dodatečně? (do 48 hodin od uskutečnění) */
export function eetWithinLateLimit(saleAt: Date, now: Date): boolean {
  return now.getTime() - saleAt.getTime() <= EET_LATE_HOURS * 3600_000;
}
