import "server-only";
import { createHash, createSign, randomUUID } from "node:crypto";
import { buildEetEnvelope, EET_URL, eetDateTime, eetWithinLateLimit, EetError, parseEetResponse, type EetEnvironment, type EetSale } from "@iremeslo/core";
import { createClient } from "@/lib/supabase/server";
import { currentUser } from "@/lib/documents/issue";
import { todayInPrague } from "@/lib/calendar";
import { toHundredths } from "@/lib/money";
import { eetConfigured, openSecret } from "./secret";

export interface EetSettings {
  company_id: string;
  enabled: boolean;
  environment: EetEnvironment;
  eic: string | null;
  unit_id: number | null;
  register_id: string;
  timeout_ms: number;
  cert_der: string | null;
  cert_subject: string | null;
  cert_not_after: string | null;
  key_enc: string | null;
}

export interface EetRecord {
  id: string;
  company_id: string;
  document_id: string | null;
  storno_of: string | null;
  environment: EetEnvironment;
  eic: string;
  unit_id: number;
  register_id: string;
  seq: string;
  sale_at: string;
  amount: string;
  message_uuid: string;
  status: "pending" | "ok" | "error";
  pok: string | null;
  test: boolean | null;
  error_code: number | null;
  error_text: string | null;
  warnings: { code: number; text: string }[];
  attempts: number;
  last_attempt_at: string | null;
  received_at: string | null;
  created_at: string;
}

/** Kontext šifry klíče – zašifrovaný klíč jedné firmy nejde použít u jiné. */
export const keyContext = (companyId: string) => `eet-key:${companyId}`;

export async function loadEet(companyId: string): Promise<EetSettings | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("eet_settings")
    .select("company_id, enabled, environment, eic, unit_id, register_id, timeout_ms, cert_der, cert_subject, cert_not_after, key_enc")
    .eq("company_id", companyId).maybeSingle();
  return (data as EetSettings | null) ?? null;
}

/** Proč firma (zatím) neeviduje – null = vše připraveno. */
export function eetMissing(s: EetSettings | null): string | null {
  if (!eetConfigured()) return "EET zatím není v aplikaci zapnuté provozovatelem.";
  if (!s) return "EET není nastavené.";
  if (!s.cert_der || !s.key_enc || !s.eic) return "Chybí pokladní certifikát.";
  if (!s.unit_id) return "Chybí označení evidenční jednotky z DIS+.";
  if (s.cert_not_after && new Date(s.cert_not_after).getTime() < Date.now()) return "Platnost certifikátu skončila.";
  return null;
}

/** Končí platnost certifikátu do 30 dnů? (upozornění v nastavení) */
export const certExpiresSoon = (s: EetSettings | null, now = Date.now()) =>
  !!s?.cert_not_after && new Date(s.cert_not_after).getTime() - now < 30 * 86_400_000;

/** Je EET u firmy zapnuté a připravené odesílat? */
export const eetActive = (s: EetSettings | null): s is EetSettings => !!s?.enabled && eetMissing(s) === null;

/** Okamžik tržby z data platby: dnes = teď, jinak poledne toho dne v pražském čase. */
export function saleMoment(paidOn: string, now = new Date()): Date {
  if (paidOn === todayInPrague()) return now;
  for (const off of ["+01:00", "+02:00"]) {
    const d = new Date(`${paidOn}T12:00:00${off}`);
    if (eetDateTime(d).endsWith(off)) return d;
  }
  return new Date(`${paidOn}T11:00:00Z`);
}

interface SendResult { kind: "ok" | "verified" | "error" | "retry"; pok?: string; code?: number; text: string; test?: boolean; warnings: { code: number; text: string }[]; receivedAt?: string | null }

/** Podepíše a odešle jednu zprávu; chyby sítě a dočasné chyby EET vrací jako „retry“. */
async function transmit(s: EetSettings, sale: EetSale): Promise<SendResult> {
  const keyPem = openSecret(s.key_enc!, keyContext(s.company_id));
  const xml = buildEetEnvelope(sale, {
    certB64: s.cert_der!,
    sha256B64: (d) => createHash("sha256").update(d, "utf8").digest("base64"),
    signB64: (d) => createSign("RSA-SHA256").update(d, "utf8").sign(keyPem, "base64"),
  });
  let body: string;
  try {
    const res = await fetch(EET_URL[s.environment], {
      method: "POST",
      headers: { "content-type": "text/xml; charset=utf-8", SOAPAction: "http://fs.gov.cz/eet/OdeslaniTrzby" },
      body: xml,
      signal: AbortSignal.timeout(s.timeout_ms),
      cache: "no-store",
    });
    body = await res.text();
    if (!res.ok && !body.includes("Odpoved")) return { kind: "retry", text: `EET neodpovědělo (HTTP ${res.status}).`, warnings: [] };
  } catch (e) {
    const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return { kind: "retry", text: timeout ? `EET neodpovědělo do ${s.timeout_ms / 1000} s.` : "Spojení s EET se nepodařilo navázat.", warnings: [] };
  }
  let r;
  try {
    r = parseEetResponse(body);
  } catch (e) {
    return { kind: "retry", text: e instanceof EetError ? e.message : "Odpověď EET se nepodařilo přečíst.", warnings: [] };
  }
  if (r.kind === "ok") return { kind: "ok", pok: r.pok, text: "Přijato", test: r.test, warnings: r.warnings, receivedAt: r.receivedAt };
  if (r.code === 0) return { kind: "verified", code: 0, text: r.text, test: r.test, warnings: r.warnings };
  // záporné kódy = dočasná technická chyba na straně EET → poslat později
  return { kind: r.code < 0 ? "retry" : "error", code: r.code, text: r.text || `Chyba ${r.code}`, test: r.test, warnings: r.warnings };
}

/** Odešle (nebo znovu odešle) uloženou tržbu a zapíše výsledek. */
export async function sendRecord(s: EetSettings, rec: EetRecord): Promise<EetRecord> {
  const supabase = await createClient();
  const sale: EetSale = {
    uuid: rec.message_uuid, sentAt: new Date(), first: rec.attempts === 0,
    eic: rec.eic, unitId: rec.unit_id, registerId: rec.register_id, seq: rec.seq,
    saleAt: new Date(rec.sale_at), amount: toHundredths(rec.amount),
  };
  let r: SendResult;
  try {
    r = await transmit({ ...s, environment: rec.environment }, sale);
  } catch (e) {
    r = { kind: "retry", text: e instanceof EetError ? e.message : "Zprávu se nepodařilo podepsat – nahrajte certifikát znovu.", warnings: [] };
  }
  const patch = {
    status: r.kind === "ok" ? "ok" : r.kind === "error" ? "error" : "pending",
    pok: r.pok ?? null,
    test: r.test ?? null,
    error_code: r.kind === "ok" ? null : r.code ?? null,
    error_text: r.kind === "ok" ? null : r.text.slice(0, 500),
    warnings: r.warnings,
    attempts: rec.attempts + 1,
    last_attempt_at: new Date().toISOString(),
    received_at: r.kind === "ok" ? (r.receivedAt ? new Date(r.receivedAt).toISOString() : new Date().toISOString()) : null,
  } as const;
  const { data } = await supabase.from("eet_records").update(patch).eq("company_id", rec.company_id).eq("id", rec.id).select("*").single();
  return (data as EetRecord | null) ?? { ...rec, ...patch };
}

export type RegisterOutcome =
  | { status: "off" }
  | { status: "ok" | "pending" | "error"; record: EetRecord };

/**
 * Zaeviduje tržbu (kladnou, nebo zápornou při stornu). Když EET u firmy není zapnuté, nic nedělá.
 * Tržba se uloží dřív, než se odešle – při výpadku zůstane ve frontě k dodatečnému odeslání.
 */
export async function registerSale(companyId: string, input: { amount: number; saleAt: Date; documentId?: string | null; stornoOf?: string | null }): Promise<RegisterOutcome> {
  const s = await loadEet(companyId);
  if (!eetActive(s)) return { status: "off" };
  const supabase = await createClient();
  const { data: seq, error: seqErr } = await supabase.rpc("eet_next_seq", { p_company: companyId });
  if (seqErr || typeof seq !== "string") throw new Error("Pořadové číslo tržby se nepodařilo přidělit.");
  const { data, error } = await supabase.from("eet_records").insert({
    company_id: companyId, document_id: input.documentId ?? null, storno_of: input.stornoOf ?? null,
    environment: s.environment, eic: s.eic, unit_id: s.unit_id, register_id: s.register_id, seq,
    sale_at: input.saleAt.toISOString(), amount: (input.amount / 100).toFixed(2),
    message_uuid: randomUUID(), created_by: await currentUser(),
  }).select("*").single();
  if (error || !data) throw new Error("Tržbu se nepodařilo uložit pro EET.");
  const rec = await sendRecord(s, data as EetRecord);
  // EET je zase dostupné → rovnou dožene tržby, které čekají z dřívějška
  if (rec.status === "ok") await retryPending(companyId, 5).catch(() => {});
  return { status: rec.status, record: rec };
}

/** Dodatečné odeslání tržeb, které čekají (nejstarší první, jen v zákonné lhůtě + rezerva). */
export async function retryPending(companyId: string, limit = 10): Promise<{ sent: number; left: number }> {
  const s = await loadEet(companyId);
  if (!s || eetMissing(s)) return { sent: 0, left: 0 };
  const supabase = await createClient();
  const { data } = await supabase.from("eet_records").select("*").eq("company_id", companyId).eq("status", "pending")
    .order("sale_at", { ascending: true }).limit(limit);
  let sent = 0;
  for (const rec of (data ?? []) as EetRecord[]) {
    // čerstvě vytvořenou tržbu právě odesílá jiný požadavek
    if (rec.last_attempt_at && Date.now() - new Date(rec.last_attempt_at).getTime() < 30_000) continue;
    const r = await sendRecord(s, rec);
    if (r.status === "ok") sent++;
    else if (r.status === "pending") break; // EET pořád nedostupné – nemá smysl zkoušet další
  }
  const { count } = await supabase.from("eet_records").select("id", { count: "exact", head: true }).eq("company_id", companyId).eq("status", "pending");
  return { sent, left: count ?? 0 };
}

/** Zkouška spojení a certifikátu: zpráva v ověřovacím módu (nic se neeviduje). */
export async function verifyConnection(s: EetSettings): Promise<{ ok: boolean; message: string }> {
  const missing = eetMissing(s);
  if (missing) return { ok: false, message: missing };
  let r: SendResult;
  try {
    r = await transmit(s, {
      uuid: randomUUID(), sentAt: new Date(), first: true, verifyOnly: true,
      eic: s.eic!, unitId: s.unit_id!, registerId: s.register_id, seq: "OVERENI-1", saleAt: new Date(), amount: 100,
    });
  } catch (e) {
    return { ok: false, message: e instanceof EetError ? e.message : "Zprávu se nepodařilo podepsat – nahrajte certifikát znovu." };
  }
  const warn = r.warnings.length ? ` Upozornění EET: ${r.warnings.map((w) => w.text).join("; ")}.` : "";
  if (r.kind === "verified") return { ok: true, message: `Spojení i certifikát fungují (${s.environment === "playground" ? "zkušební prostředí" : "ostré prostředí"}).${warn}` };
  if (r.kind === "ok") return { ok: true, message: `Spojení funguje.${warn}` };
  return { ok: false, message: `${r.text}${r.code != null ? ` (kód ${r.code})` : ""}` };
}

/** Lze ještě dodatečně odeslat? (pro upozornění v přehledu) */
export const lateOk = (rec: Pick<EetRecord, "sale_at">) => eetWithinLateLimit(new Date(rec.sale_at), new Date());
