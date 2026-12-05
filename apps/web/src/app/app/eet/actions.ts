"use server";

import { revalidatePath } from "next/cache";
import { eicFromDic, isEetRegisterId, isEic } from "@iremeslo/core";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { toHundredths } from "@/lib/money";
import { CertError, parseP12 } from "@/lib/eet/cert";
import { eetConfigured, sealSecret } from "@/lib/eet/secret";
import { keyContext, loadEet, registerSale, retryPending, sendRecord, verifyConnection, type EetRecord } from "@/lib/eet/service";

export interface EetState { ok?: boolean; error?: string; message?: string }

const refresh = () => { revalidatePath("/app/eet"); revalidatePath("/app/nastaveni/eet"); };

/** Uloží nastavení EET; volitelně nahraje nový pokladní certifikát (.p12 + heslo). Jen majitel. */
export async function saveEetSettings(_: EetState, form: FormData): Promise<EetState> {
  const company = await requireStaff();
  if (company.role !== "owner") return { error: "Nastavení EET mění jen majitel firmy." };
  if (!eetConfigured()) return { error: "EET zatím není v aplikaci zapnuté provozovatelem." };
  const supabase = await createClient();
  const prev = await loadEet(company.id);

  const unitRaw = String(form.get("unit_id") ?? "").trim();
  const unitId = unitRaw ? Number(unitRaw) : null;
  if (unitId !== null && (!Number.isInteger(unitId) || unitId < 1 || unitId > 999_999_999)) return { error: "Označení evidenční jednotky je číslo, které vám přidělil DIS+ (např. 1231)." };
  const registerId = String(form.get("register_id") ?? "").trim() || "iRemeslo";
  if (!isEetRegisterId(registerId)) return { error: "Označení pokladny: nejvýš 20 znaků – písmena bez diakritiky, číslice, mezera a - _ / . , : ; #." };
  const timeoutS = Number(form.get("timeout_s") ?? 5);
  if (!Number.isFinite(timeoutS) || timeoutS < 2 || timeoutS > 20) return { error: "Čekání na odpověď: 2 až 20 sekund (zákon požaduje aspoň 2 s)." };
  const environment = form.get("environment") === "playground" ? "playground" : "production";
  const enabled = form.get("enabled") === "on";

  const row: Record<string, unknown> = {
    company_id: company.id, enabled, environment, unit_id: unitId, register_id: registerId,
    timeout_ms: Math.round(timeoutS * 1000), updated_at: new Date().toISOString(),
  };

  const file = form.get("cert");
  if (file instanceof File && file.size > 0) {
    if (file.size > 50_000) return { error: "Soubor certifikátu je příliš velký – nahrajte soubor .p12 z DIS+." };
    const password = String(form.get("password") ?? "");
    try {
      const c = parseP12(new Uint8Array(await file.arrayBuffer()), password);
      Object.assign(row, {
        eic: c.eic, cert_der: c.certB64, cert_subject: c.subject.slice(0, 290), cert_not_after: c.notAfter.toISOString(),
        key_enc: sealSecret(c.keyPem, keyContext(company.id)),
      });
    } catch (e) {
      return { error: e instanceof CertError ? e.message : "Certifikát se nepodařilo zpracovat." };
    }
  } else if (!prev?.cert_der) {
    const { data: co } = await supabase.from("companies").select("dic").eq("id", company.id).single();
    row.eic = eicFromDic(co?.dic) ?? null;
  }
  const certReady = !!(row.cert_der ?? prev?.cert_der);
  if (enabled && !certReady) return { error: "Pro zapnutí evidence nahrajte pokladní certifikát z DIS+." };
  if (enabled && !unitId) return { error: "Pro zapnutí evidence vyplňte označení evidenční jednotky z DIS+." };
  if (row.eic && !isEic(String(row.eic))) row.eic = null;

  // insert, nebo update bez company_id (sloupec company_id a next_seq nejdou měnit – upsert by je přepisoval)
  const patch = Object.fromEntries(Object.entries(row).filter(([k]) => k !== "company_id"));
  const { error } = prev
    ? await supabase.from("eet_settings").update(patch).eq("company_id", company.id)
    : await supabase.from("eet_settings").insert(row);
  if (error) return { error: "Nastavení se nepodařilo uložit." };
  refresh();
  return { ok: true, message: enabled ? "Uloženo – platby hotově a kartou se budou evidovat v EET." : "Uloženo – evidence tržeb je vypnutá." };
}

/** Zkušební zpráva v ověřovacím módu – ověří certifikát, jednotku i spojení (nic neeviduje). */
export async function verifyEet(_: EetState): Promise<EetState> {
  const company = await requireStaff();
  const s = await loadEet(company.id);
  if (!s) return { error: "Nejdřív uložte nastavení a nahrajte certifikát." };
  const r = await verifyConnection(s);
  return r.ok ? { ok: true, message: r.message } : { error: r.message };
}

/** Dodatečně odešle tržby, které se kvůli výpadku neodeslaly. */
export async function retryEet(_: EetState): Promise<EetState> {
  const company = await requireStaff();
  const r = await retryPending(company.id, 50);
  refresh();
  if (r.left === 0) return { ok: true, message: r.sent ? `Odesláno ${r.sent} – vše je v EET.` : "Nic nečeká na odeslání." };
  return { error: `Odesláno ${r.sent}, stále čeká ${r.left}. EET je asi nedostupné – zkuste to za chvíli.` };
}

/** Znovu odešle jednu tržbu (čekající nebo odmítnutou, např. po nahrání nového certifikátu). */
export async function resendEet(_: EetState, form: FormData): Promise<EetState> {
  const company = await requireStaff();
  const id = String(form.get("id") ?? "");
  const supabase = await createClient();
  const { data: rec } = await supabase.from("eet_records").select("*").eq("company_id", company.id).eq("id", id).maybeSingle();
  if (!rec || rec.status === "ok") return { error: "Tato tržba už je v EET." };
  const s = await loadEet(company.id);
  if (!s?.cert_der || !s.key_enc) return { error: "Chybí certifikát." };
  const r = await sendRecord(s, rec as EetRecord);
  refresh();
  return r.status === "ok" ? { ok: true, message: `Přijato, POK ${r.pok}` } : { error: r.error_text ?? "Neodesláno." };
}

/** Storno tržby (vrácení peněz, chyba v částce): eviduje se stejná částka se záporným znaménkem. */
export async function stornoEet(_: EetState, form: FormData): Promise<EetState> {
  const company = await requireStaff();
  const id = String(form.get("id") ?? "");
  const supabase = await createClient();
  const { data: rec } = await supabase.from("eet_records").select("id, amount, status, storno_of, document_id, environment").eq("company_id", company.id).eq("id", id).maybeSingle();
  if (!rec) return { error: "Tržba nenalezena." };
  if (rec.storno_of) return { error: "Storno nejde znovu stornovat." };
  if (rec.status !== "ok") return { error: "Stornovat jde jen tržbu přijatou v EET. Neodeslanou tržbu stačí odeslat znovu." };
  const { count } = await supabase.from("eet_records").select("id", { count: "exact", head: true }).eq("company_id", company.id).eq("storno_of", rec.id);
  if (count) return { error: "Tato tržba už je stornovaná." };
  const r = await registerSale(company.id, { amount: -toHundredths(String(rec.amount)), saleAt: new Date(), documentId: rec.document_id, stornoOf: rec.id });
  refresh();
  if (r.status === "off") return { error: "Evidence tržeb je vypnutá – storno se neodeslalo." };
  if (r.status === "ok") return { ok: true, message: `Storno přijato, POK ${r.record.pok}` };
  return r.status === "pending" ? { ok: true, message: "Storno je uložené a odešle se, až bude EET dostupné." } : { error: r.record.error_text ?? "Storno EET odmítlo." };
}
