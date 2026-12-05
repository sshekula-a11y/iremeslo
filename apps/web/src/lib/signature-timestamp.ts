import "server-only";
import { randomBytes } from "node:crypto";
import { buildTimestampRequest, parseTimestampResponse } from "@iremeslo/core";
import type { createClient } from "@/lib/supabase/server";

/**
 * Časové razítko RFC 3161 k podpisu prstem. Veřejné autority bez poplatku: DigiCert, záložně FreeTSA.
 * Nejde o kvalifikované razítko podle eIDAS; dokazuje čas existence podpisu a ověří ho kdokoli (openssl ts -verify).
 */
const AUTHORITIES = [
  { name: "DigiCert", url: "http://timestamp.digicert.com" },
  { name: "FreeTSA", url: "https://freetsa.org/tsr" },
] as const;

export type Stamp = { tsa: (typeof AUTHORITIES)[number]["name"]; token: string; genTime: string };

export async function requestTimestamp(hashHex: string): Promise<Stamp | null> {
  const body = buildTimestampRequest(hashHex, randomBytes(8));
  for (const a of AUTHORITIES) {
    try {
      const res = await fetch(a.url, {
        method: "POST",
        headers: { "content-type": "application/timestamp-query" },
        body: Buffer.from(body),
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) continue;
      const r = parseTimestampResponse(new Uint8Array(await res.arrayBuffer()), hashHex);
      return { tsa: a.name, token: Buffer.from(r.token).toString("base64"), genTime: r.genTime.toISOString() };
    } catch {
      // další autorita
    }
  }
  return null;
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Firma: orazítkuje podpisy dokladu, které razítko ještě nemají. Selhání podpis neruší (zkusí se znovu při otevření dokladu). */
export async function stampDocumentSignatures(supabase: Supabase, documentId: string): Promise<number> {
  const { data } = await supabase.rpc("signatures_to_stamp", { p_document: documentId });
  let n = 0;
  for (const s of (data ?? []) as { side: string; signature_hash: string }[]) {
    const stamp = await requestTimestamp(s.signature_hash);
    if (!stamp) continue;
    const { data: ok } = await supabase.rpc("attach_signature_timestamp", {
      p_document: documentId, p_side: s.side, p_tsa: stamp.tsa, p_token: stamp.token, p_gen_time: stamp.genTime,
    });
    if (ok) n++;
  }
  return n;
}

/** Zákazník po podpisu přes odkaz: razítko k jeho podpisu. */
export async function stampByToken(supabase: Supabase, token: string): Promise<boolean> {
  const { data } = await supabase.rpc("get_sign_request", { p_token: token });
  const sig = ((data as { signatures?: { side: string; signature_hash: string; tsa: string | null }[] } | null)?.signatures ?? [])
    .find((s) => s.side === "customer" && !s.tsa);
  if (!sig) return false;
  const stamp = await requestTimestamp(sig.signature_hash);
  if (!stamp) return false;
  const { data: ok } = await supabase.rpc("attach_signature_timestamp_by_token", {
    p_token: token, p_tsa: stamp.tsa, p_stamp: stamp.token, p_gen_time: stamp.genTime,
  });
  return ok === true;
}
