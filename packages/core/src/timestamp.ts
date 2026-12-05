/**
 * Časové razítko RFC 3161: sestavení žádosti (TimeStampReq) a čtení odpovědi (TimeStampResp) bez knihoven.
 * Razítkuje se otisk SHA-256 (32 bajtů); autorita (TSA) vrátí podepsaný token s časem (genTime).
 */

const SHA256_OID = [0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01];

function hexToBytes(hex: string): Uint8Array {
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("otisk musí být SHA-256 v hex");
  return Uint8Array.from(hex.match(/../g)!.map((b) => parseInt(b, 16)));
}

const byte = (b: Uint8Array | number[], i: number): number => b[i] ?? 0;

function derLength(n: number): number[] {
  if (n < 0x80) return [n];
  const out: number[] = [];
  while (n > 0) { out.unshift(n & 0xff); n >>= 8; }
  return [0x80 | out.length, ...out];
}

function tlv(tag: number, body: number[]): number[] {
  return [tag, ...derLength(body.length), ...body];
}

/** TimeStampReq { version 1, messageImprint (SHA-256), nonce, certReq TRUE } */
export function buildTimestampRequest(hashHex: string, nonce: Uint8Array): Uint8Array {
  const hash = Array.from(hexToBytes(hashHex));
  const algo = tlv(0x30, [...SHA256_OID, 0x05, 0x00]);
  const imprint = tlv(0x30, [...algo, ...tlv(0x04, hash)]);
  let n = Array.from(nonce.slice(0, 8));
  while (n.length > 1 && byte(n, 0) === 0) n = n.slice(1);
  if (byte(n, 0) & 0x80) n = [0, ...n]; // kladné číslo
  return Uint8Array.from(tlv(0x30, [...tlv(0x02, [1]), ...imprint, ...tlv(0x02, n), 0x01, 0x01, 0xff]));
}

interface Node { tag: number; start: number; body: number; end: number }

function readNode(b: Uint8Array, at: number): Node {
  if (at + 2 > b.length) throw new Error("zkrácená odpověď");
  const tag = byte(b, at);
  let len = byte(b, at + 1);
  let body = at + 2;
  if (len & 0x80) {
    const k = len & 0x7f;
    if (k === 0 || k > 4) throw new Error("neplatná délka");
    len = 0;
    for (let i = 0; i < k; i++) len = len * 256 + byte(b, at + 2 + i);
    body += k;
  }
  if (body + len > b.length) throw new Error("zkrácená odpověď");
  return { tag, start: at, body, end: body + len };
}

function indexOf(hay: Uint8Array, needle: Uint8Array, from = 0): number {
  outer: for (let i = from; i <= hay.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (byte(hay, i + j) !== byte(needle, j)) continue outer;
    return i;
  }
  return -1;
}

/** "20261205010421Z" / "20261205010421.123Z" → Date */
function parseGeneralizedTime(s: string): Date | null {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\.(\d{1,6}))?Z$/.exec(s);
  if (!m) return null;
  const [, y, mo, d, h, mi, se, frac] = m;
  const ms = frac ? Math.round(Number(`0.${frac}`) * 1000) : 0;
  return new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(se), ms));
}

export type TimestampToken = { token: Uint8Array; genTime: Date };

/**
 * Z odpovědi TSA vytáhne token (ContentInfo) a čas razítka. Kontroluje stav „granted“ a že token
 * obsahuje náš otisk (messageImprint) – čas (genTime) je první GeneralizedTime za otiskem v TSTInfo.
 */
export function parseTimestampResponse(resp: Uint8Array, hashHex: string): TimestampToken {
  const hash = hexToBytes(hashHex);
  const outer = readNode(resp, 0);
  if (outer.tag !== 0x30) throw new Error("neplatná odpověď TSA");
  const status = readNode(resp, outer.body);
  const code = readNode(resp, status.body);
  if (code.tag !== 0x02 || code.end - code.body !== 1 || byte(resp, code.body) > 1) throw new Error("TSA razítko odmítla");
  if (status.end >= outer.end) throw new Error("odpověď TSA bez tokenu");
  const tok = readNode(resp, status.end);
  if (tok.tag !== 0x30) throw new Error("neplatný token TSA");
  const token = resp.slice(tok.start, tok.end);
  const at = indexOf(token, hash);
  if (at < 0) throw new Error("token neobsahuje otisk podpisu");
  for (let i = at + hash.length; i < token.length - 2; i++) {
    if (byte(token, i) !== 0x18) continue;
    const n = readNode(token, i);
    const t = parseGeneralizedTime(new TextDecoder().decode(token.slice(n.body, n.end)));
    if (t) return { token, genTime: t };
  }
  throw new Error("token bez času razítka");
}
