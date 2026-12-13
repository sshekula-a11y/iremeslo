"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { buildCreditNote, buildDdpp, buildQuote, DocumentError, toDecimalString, type InvoiceSnapshot, type VatRate } from "@iremeslo/core";
import { requireStaff, type ActiveCompany } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { toHundredths } from "@/lib/money";
import { addDays, todayInPrague } from "@/lib/calendar";
import { loadDraft } from "@/app/app/zakazky/load";
import { draftToJob } from "@/app/app/zakazky/summary";
import { loadParties } from "@/lib/documents/parties";
import { registerSale, saleMoment } from "@/lib/eet/service";
import { currentUser, insertAndIssue, issueDateProblem, manualNumberProblem, type CreateResult } from "@/lib/documents/issue";
import { prepareAdvance, prepareInvoice, type AdvanceSpec, type Prepared } from "@/lib/documents/prepare";
import { buildContract, buildHandover, ContractError, type ContractSnapshot } from "@/lib/documents/contract";

export type { CreateResult } from "@/lib/documents/issue";

const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// ---------------------------------------------------------------------------
// Cenová nabídka
// ---------------------------------------------------------------------------

/** Obsah nabídky pro porovnání verzí (bez čísla a dat vystavení). */
function quoteContent(snap: unknown): string {
  const q = (snap ?? {}) as Record<string, unknown>;
  // Databáze (jsonb) ukládá klíče v jiném pořadí a vynechá nedefinované – porovnáváme normalizovaně.
  const sorted = (v: unknown): unknown => Array.isArray(v) ? v.map(sorted)
    : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).filter((k) => (v as Record<string, unknown>)[k] !== undefined).sort().map((k) => [k, sorted((v as Record<string, unknown>)[k])]))
    : v ?? null;
  return JSON.stringify(sorted([q.title, q.customer, q.siteAddress, q.dateFrom, q.dateTo, q.vatMode, q.lines, q.totals, q.notes]));
}

/**
 * Vystaví cenovou nabídku z uložené zakázky (reuse: když se obsah od poslední nerozhodnuté nabídky nezměnil, vrátí ji): obsah se zamrazí do snapshotu, doklad dostane číslo
 * z řady CN a od té chvíle ho nejde změnit. Novou cenu = nová nabídka.
 */
export async function createQuote(jobId: string, reuse = false): Promise<CreateResult> {
  const company = await requireStaff();
  if (!uuid.safeParse(jobId).success) return { ok: false, error: "Neplatná zakázka" };
  const draft = await loadDraft(company.id, jobId);
  const parties = await loadParties(company.id, draft.clientId || null);

  let snapshot;
  try {
    snapshot = buildQuote({
      job: draftToJob(draft, company.minMarginPct),
      title: draft.title,
      supplier: parties.supplier,
      customer: parties.customer,
      vatPayer: parties.vatPayer,
      siteAddress: draft.siteAddress,
      dateFrom: draft.dateFrom,
      dateTo: draft.dateTo,
    });
  } catch (e) {
    return { ok: false, error: e instanceof DocumentError || e instanceof RangeError ? e.message : "Nabídku se nepodařilo spočítat." };
  }

  if (reuse) {
    // Stejný obsah jako poslední nabídka, o které zákazník ještě nerozhodl → žádné nové číslo, jen ji pošleme znovu.
    const supabase = await createClient();
    const { data: last } = await supabase.from("documents").select("id, status, snapshot")
      .eq("company_id", company.id).eq("job_id", jobId).eq("type", "quote").not("number", "is", null)
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (last && last.status !== "canceled" && quoteContent(last.snapshot) === quoteContent(snapshot)) {
      const { data: decided } = await supabase.rpc("quote_status", { p_document: last.id });
      if (!(decided as { decision?: unknown } | null)?.decision) return { ok: true, id: last.id };
    }
  }

  const res = await insertAndIssue(company, {
    job_id: jobId,
    client_id: draft.clientId || null,
    type: "quote",
    vat_mode: snapshot.vatMode,
    total_due: toDecimalString(snapshot.totals.gross),
    snapshot,
  });
  if (res.ok) revalidatePath(`/app/zakazky/${jobId}`);
  return res;
}

// ---------------------------------------------------------------------------
// Faktura a zálohová faktura
// ---------------------------------------------------------------------------

function draftRow(jobId: string, p: Extract<Prepared, { ok: true }>, extra: Record<string, unknown> = {}) {
  return {
    job_id: jobId,
    client_id: p.draft.clientId,
    type: p.type,
    vat_mode: p.snapshot.vatMode,
    total_due: toDecimalString(p.snapshot.amountDue),
    snapshot: p.snapshot,
    ...extra,
  };
}

/** Konečná faktura ze zakázky; zaplacené zálohy se odečtou. DUZP volí uživatel v náhledu. */
export async function createInvoice(jobId: string, taxableDate: string, number = "", issueDate = ""): Promise<CreateResult> {
  const company = await requireStaff();
  if (!uuid.safeParse(jobId).success) return { ok: false, error: "Neplatná zakázka" };
  if (!isoDate.safeParse(taxableDate).success) return { ok: false, error: "Vyplňte datum zdanitelného plnění." };
  const today = todayInPrague();
  if (typeof issueDate !== "string") return { ok: false, error: "Neplatné datum vystavení." };
  const dateProblem = issueDateProblem(issueDate, company.vatPayer, today);
  if (dateProblem) return { ok: false, error: dateProblem };
  // Neplátce: zapomenutá faktura se zpětným datem – plnění nemůže být až po vystavení.
  if (issueDate && issueDate < taxableDate) taxableDate = issueDate;
  if (taxableDate < addDays(today, -366) || taxableDate > addDays(today, 31)) {
    return { ok: false, error: "Datum zdanitelného plnění může být nejvýše rok zpětně a měsíc dopředu." };
  }

  const p = await prepareInvoice(company, jobId);
  if (!p.ok) return { ok: false, error: p.error };
  const numberProblem = await manualNumberProblem(company.id, p.type, number);
  if (numberProblem) return { ok: false, error: numberProblem };

  const supabase = await createClient();
  const res = await insertAndIssue(company, draftRow(jobId, p, { taxable_date: taxableDate }), async (invoiceId) => {
    if (!p.deductions.length) return null;
    const { error } = await supabase.from("advance_deductions").insert(
      p.deductions.map((d) => ({ company_id: company.id, invoice_id: invoiceId, advance_id: d.advanceId, base: d.base, vat: d.vat, vat_rate: d.rate })),
    );
    return error ? "Zálohy se nepodařilo odečíst: " + error.message : null;
  }, number, issueDate);
  if (!res.ok) return res;

  // Faktura uhrazená celá zálohami je rovnou zaplacená.
  if (p.snapshot.amountDue === 0) await supabase.from("documents").update({ status: "paid" }).eq("company_id", company.id).eq("id", res.id);
  await supabase.from("jobs").update({ status: p.snapshot.amountDue === 0 ? "paid" : "invoiced" }).eq("company_id", company.id).eq("id", jobId);
  revalidateMoney(jobId);
  return res;
}

export async function createAdvance(jobId: string, spec: AdvanceSpec, number = ""): Promise<CreateResult> {
  const company = await requireStaff();
  if (!uuid.safeParse(jobId).success) return { ok: false, error: "Neplatná zakázka" };
  if (!z.object({ kind: z.enum(["percent", "amount"]), value: z.string().max(20) }).safeParse(spec).success) {
    return { ok: false, error: "Zadejte výši zálohy." };
  }
  const p = await prepareAdvance(company, jobId, spec);
  if (!p.ok) return { ok: false, error: p.error };
  const numberProblem = await manualNumberProblem(company.id, "advance", number);
  if (numberProblem) return { ok: false, error: numberProblem };
  const res = await insertAndIssue(company, draftRow(jobId, p), undefined, number);
  if (res.ok) revalidateMoney(jobId);
  return res;
}

// ---------------------------------------------------------------------------
// Platby
// ---------------------------------------------------------------------------

const METHODS = ["bank", "cash", "card", "other"] as const;

/**
 * Označí fakturu nebo zálohu jako zaplacenou (celou částkou). U zálohy plátce DPH se hned
 * vystaví daňový doklad k přijaté platbě (DDPP) s datem přijetí platby.
 */
export async function markPaid(documentId: string, paidOn: string, method: string, eet = false): Promise<CreateResult & { eet?: string }> {
  const company = await requireStaff();
  if (!uuid.safeParse(documentId).success) return { ok: false, error: "Neplatný doklad" };
  if (!isoDate.safeParse(paidOn).success) return { ok: false, error: "Vyplňte datum platby." };
  if (paidOn > todayInPrague()) return { ok: false, error: "Datum platby nemůže být v budoucnosti." };
  if (!(METHODS as readonly string[]).includes(method)) return { ok: false, error: "Neplatný způsob platby." };

  const supabase = await createClient();
  const { data: d } = await supabase
    .from("documents")
    .select("id, type, number, status, total_due, job_id, client_id, issue_date, snapshot")
    .eq("company_id", company.id)
    .eq("id", documentId)
    .single();
  if (!d || !["invoice", "invoice_non_payer", "advance"].includes(d.type)) return { ok: false, error: "Tento doklad se neplatí." };
  if (d.status === "paid") return { ok: false, error: "Doklad už je zaplacený." };
  if (d.status !== "issued" && d.status !== "sent") return { ok: false, error: "Doklad není vystavený." };
  if (d.issue_date && paidOn < addDays(d.issue_date, -60)) return { ok: false, error: "Datum platby je příliš dlouho před vystavením dokladu." };

  const { error: payErr } = await supabase.from("payments").insert({
    company_id: company.id, document_id: d.id, paid_on: paidOn, amount: String(d.total_due), method, created_by: await currentUser(),
  });
  if (payErr) return { ok: false, error: "Platbu se nepodařilo uložit." };
  const { error: stErr } = await supabase.from("documents").update({ status: "paid" }).eq("company_id", company.id).eq("id", d.id);
  if (stErr) return { ok: false, error: "Stav dokladu se nepodařilo změnit." };

  if (d.type !== "advance" && d.job_id) {
    await supabase.from("jobs").update({ status: "paid" }).eq("company_id", company.id).eq("id", d.job_id);
  }
  // Platba při osobním kontaktu (hotově, kartou, QR na místě) = evidovaná tržba podle zákona o EET.
  const eetNote = eet ? await registerPaymentEet(company.id, d.id, toHundredths(String(d.total_due)), paidOn) : undefined;
  const snap = d.snapshot as InvoiceSnapshot;
  if (d.type === "advance" && snap.vatPayer && snap.vatMode === "standard") {
    const dd = await issueDdppFor(company, { ...d, total_due: String(d.total_due) }, paidOn);
    if (!dd.ok) {
      revalidateMoney(d.job_id);
      return { ok: false, error: `Platba je uložená, ale daňový doklad k platbě se nevystavil: ${dd.error} Zkuste to tlačítkem na stránce zálohy.` };
    }
  }
  revalidateMoney(d.job_id);
  return { ok: true, id: d.id, eet: eetNote };
}

/** Zaeviduje platbu dokladu v EET (když je u firmy zapnuté) a vrátí krátkou zprávu pro uživatele. */
async function registerPaymentEet(companyId: string, documentId: string, amount: number, paidOn: string): Promise<string | undefined> {
  try {
    const r = await registerSale(companyId, { amount, saleAt: saleMoment(paidOn), documentId });
    revalidatePath("/app/eet");
    if (r.status === "off") return undefined;
    if (r.status === "ok") return `Tržba zaevidována v EET, POK ${r.record.pok}.`;
    if (r.status === "pending") return "EET teď neodpovídá – tržba je uložená a odešle se dodatečně (Evidence tržeb).";
    return `EET tržbu odmítlo: ${r.record.error_text}. Opravte nastavení EET a odešlete ji znovu.`;
  } catch {
    return "Tržbu se nepodařilo připravit pro EET – zkontrolujte Nastavení EET.";
  }
}

/** Ruční vystavení DDPP k zaplacené záloze (když se při zaplacení nepovedlo). */
export async function issueDdpp(advanceId: string): Promise<CreateResult> {
  const company = await requireStaff();
  if (!uuid.safeParse(advanceId).success) return { ok: false, error: "Neplatný doklad" };
  const supabase = await createClient();
  const { data: d } = await supabase
    .from("documents")
    .select("id, type, number, status, total_due, job_id, client_id, snapshot, payments(paid_on)")
    .eq("company_id", company.id)
    .eq("id", advanceId)
    .single();
  if (!d || d.type !== "advance" || d.status !== "paid") return { ok: false, error: "Daňový doklad k přijaté platbě lze vystavit jen k zaplacené záloze." };
  const paidOn = ((d as unknown as { payments: { paid_on: string }[] }).payments ?? []).map((p) => p.paid_on).sort().at(-1) ?? todayInPrague();
  const res = await issueDdppFor(company, { ...d, total_due: String(d.total_due) }, paidOn);
  revalidateMoney(d.job_id);
  return res;
}

async function issueDdppFor(
  company: ActiveCompany,
  adv: { id: string; number: string | null; total_due: string; job_id: string | null; client_id: string | null; snapshot: unknown },
  paidOn: string,
): Promise<CreateResult> {
  const supabase = await createClient();
  const { data: existing } = await supabase.from("documents").select("id").eq("company_id", company.id).eq("related_document_id", adv.id).not("number", "is", null).maybeSingle();
  if (existing) return { ok: true, id: existing.id };
  let snapshot;
  try {
    snapshot = buildDdpp(adv.snapshot as InvoiceSnapshot, adv.number ?? "", toHundredths(adv.total_due));
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Daňový doklad k přijaté platbě se nepodařilo spočítat." };
  }
  return insertAndIssue(company, {
    job_id: adv.job_id,
    client_id: adv.client_id,
    type: "ddpp",
    vat_mode: "standard",
    taxable_date: paidOn,
    total_due: toDecimalString(snapshot.amountDue),
    related_document_id: adv.id,
    snapshot,
  });
}

/**
 * Neplátce DPH: smazání nezaplacené faktury, nebo „Upravit“ = smazat a otevřít zakázku k úpravě;
 * fakturu pak vystaví znovu se stejným číslem a datem. Plátce DPH smí smazat jen poslední nezaplacenou fakturu v řadě (DB to hlídá).
 */
export async function deleteInvoice(documentId: string, reopen: boolean): Promise<{ ok: true; href: string } | { ok: false; error: string }> {
  const company = await requireStaff();
  if (!uuid.safeParse(documentId).success) return { ok: false, error: "Neplatný doklad" };
  // Plátce DPH: databáze pustí jen poslední nezaplacenou fakturu v řadě a jen smazání (ne „Upravit“).
  if (company.vatPayer && reopen) return { ok: false, error: "Plátce DPH fakturu neupravuje – smazat jde jen poslední v řadě, jinak opravný doklad." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delete_invoice", { p_document: documentId });
  if (error) return { ok: false, error: rpcError(error.message) };
  const r = data as { job_id: string | null; number: string; issue_date: string };
  revalidateMoney(r.job_id);
  revalidatePath("/app/doklady");
  if (reopen && r.job_id) {
    return { ok: true, href: `/app/zakazky/${r.job_id}?upravit=${encodeURIComponent(r.number)}&datum=${r.issue_date}` };
  }
  return { ok: true, href: "/app/doklady" };
}

function rpcError(message: string): string {
  if (message.includes("jen pro čtení")) return "Účet je v režimu jen pro čtení.";
  return message.charAt(0).toUpperCase() + message.slice(1) + ".";
}

/** Zaplaceno → čeká na platbu (odebere zapsanou platbu). DB hlídá DDPP, EET a odečtené zálohy. */
export async function unmarkPaid(documentId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireStaff();
  if (!uuid.safeParse(documentId).success) return { ok: false, error: "Neplatný doklad" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("unmark_paid", { p_document: documentId });
  if (error) return { ok: false, error: rpcError(error.message) };
  revalidateMoney((data as { job_id: string | null }).job_id);
  revalidatePath(`/app/doklady/${documentId}`);
  return { ok: true };
}

/** Storno nezaplacené faktury nebo zálohy: číslo zůstane v řadě, doklad se označí jako stornovaný. */
export async function cancelInvoice(documentId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireStaff();
  if (!uuid.safeParse(documentId).success) return { ok: false, error: "Neplatný doklad" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cancel_invoice", { p_document: documentId });
  if (error) return { ok: false, error: rpcError(error.message) };
  revalidateMoney((data as { job_id: string | null }).job_id);
  revalidatePath("/app/doklady");
  revalidatePath(`/app/doklady/${documentId}`);
  return { ok: true };
}

const LISTINA_STATUS = z.enum(["issued", "sent", "canceled", "accepted", "rejected"]);

/** Ruční stav listiny (nabídka, smlouva, protokol…). U nabídky i přijetí/odmítnutí zákazníkem mimo odkaz. */
export async function setDocumentStatus(documentId: string, status: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireStaff();
  if (!uuid.safeParse(documentId).success || !LISTINA_STATUS.safeParse(status).success) return { ok: false, error: "Neplatný stav" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_document_status", { p_document: documentId, p_status: status });
  if (error) return { ok: false, error: rpcError(error.message) };
  const { data: d } = await supabase.from("documents").select("job_id").eq("id", documentId).maybeSingle();
  revalidatePath("/app/doklady");
  revalidatePath(`/app/doklady/${documentId}`);
  revalidatePath("/app/zakazky");
  if (d?.job_id) revalidatePath(`/app/zakazky/${d.job_id}`);
  return { ok: true };
}

/** Smazání listiny i s podpisy a odkazy ke schválení. Faktury a pokladní doklady takto smazat nejdou (DB). */
export async function deleteDocument(documentId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireStaff();
  if (!uuid.safeParse(documentId).success) return { ok: false, error: "Neplatný doklad" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delete_document", { p_document: documentId });
  if (error) return { ok: false, error: rpcError(error.message) };
  const jobId = (data as { job_id: string | null }).job_id;
  revalidatePath("/app/doklady");
  revalidatePath("/app/zakazky");
  revalidatePath("/app/listiny");
  if (jobId) revalidatePath(`/app/zakazky/${jobId}`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Opravný daňový doklad (dobropis) k faktuře plátce DPH
// ---------------------------------------------------------------------------

export interface CreditLineForm { vatRate: number; amount: string }

/**
 * Vystaví opravný daňový doklad. lines = null → oprava celé faktury (nezaplacená faktura se tím
 * vyrovná a označí jako stornovaná); jinak snížení základu po sazbách (jen u zaplacené faktury).
 */
export async function createCreditNote(invoiceId: string, reason: string, lines: CreditLineForm[] | null): Promise<CreateResult & { settled?: boolean }> {
  const company = await requireStaff();
  if (!uuid.safeParse(invoiceId).success) return { ok: false, error: "Neplatný doklad" };
  if (typeof reason !== "string") return { ok: false, error: "Napište důvod opravy." };
  const supabase = await createClient();
  const { data: inv } = await supabase
    .from("documents")
    .select("id, type, number, status, issue_date, taxable_date, job_id, client_id, vat_mode, snapshot")
    .eq("company_id", company.id)
    .eq("id", invoiceId)
    .single();
  if (!inv || inv.type !== "invoice" || !inv.number) return { ok: false, error: "Opravný daňový doklad se vystavuje jen k faktuře plátce DPH." };
  if (!["issued", "sent", "paid"].includes(inv.status)) return { ok: false, error: "Stornovanou fakturu nejde opravit." };

  let parsed: { description: string; base: number; vatRate: VatRate }[] | null = null;
  if (lines !== null) {
    if (!Array.isArray(lines) || lines.length === 0 || lines.length > 5) return { ok: false, error: "Zadejte, o kolik se snižuje základ." };
    parsed = [];
    for (const l of lines) {
      const base = toHundredths(String(l?.amount ?? ""));
      if (base <= 0) continue;
      parsed.push({ description: "", base, vatRate: Number(l.vatRate) as VatRate });
    }
    if (!parsed.length) return { ok: false, error: "Zadejte, o kolik se snižuje základ." };
  }
  let snapshot: InvoiceSnapshot;
  try {
    snapshot = buildCreditNote(inv.snapshot as InvoiceSnapshot, inv.number, inv.taxable_date, reason, parsed);
  } catch (e) {
    return { ok: false, error: e instanceof DocumentError ? e.message : "Opravný doklad se nepodařilo spočítat." };
  }
  snapshot = { ...snapshot, relatedIssueDate: inv.issue_date ?? undefined };

  const { data: doc, error } = await supabase
    .from("documents")
    .insert({
      company_id: company.id, created_by: await currentUser(), type: "credit_note", status: "draft",
      job_id: inv.job_id, client_id: inv.client_id, vat_mode: inv.vat_mode, related_document_id: inv.id,
      total_due: toDecimalString(snapshot.amountDue), snapshot,
    })
    .select("id")
    .single();
  if (error || !doc) return { ok: false, error: "Opravný doklad se nepodařilo uložit." };
  const { data, error: rpcErr } = await supabase.rpc("issue_credit_note", { p_document: doc.id });
  if (rpcErr) {
    await supabase.from("documents").delete().eq("company_id", company.id).eq("id", doc.id);
    if (rpcErr.message.includes("potvrďte svůj e-mail")) return { ok: false, error: "Opravný doklad vystavíte po potvrzení e-mailu." };
    return { ok: false, error: rpcError(rpcErr.message) };
  }
  revalidateMoney(inv.job_id);
  revalidatePath("/app/doklady");
  revalidatePath(`/app/doklady/${inv.id}`);
  return { ok: true, id: doc.id, settled: Boolean((data as { settled?: boolean })?.settled) };
}

/** Peníze z opravného dokladu vrácené zákazníkovi (zapíše zápornou platbu). */
export async function markCreditRefunded(documentId: string, paidOn: string, method: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireStaff();
  if (!uuid.safeParse(documentId).success) return { ok: false, error: "Neplatný doklad" };
  if (!isoDate.safeParse(paidOn).success) return { ok: false, error: "Vyplňte datum vrácení." };
  if (paidOn > todayInPrague()) return { ok: false, error: "Datum vrácení nemůže být v budoucnosti." };
  if (!(METHODS as readonly string[]).includes(method)) return { ok: false, error: "Neplatný způsob platby." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("mark_credit_refunded", { p_document: documentId, p_paid_on: paidOn, p_method: method });
  if (error) return { ok: false, error: rpcError(error.message) };
  revalidateMoney((data as { job_id: string | null }).job_id);
  revalidatePath("/app/doklady");
  revalidatePath(`/app/doklady/${documentId}`);
  return { ok: true };
}

/** Zrušení zápisu o vrácení peněz (omyl). */
export async function unmarkCreditRefunded(documentId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireStaff();
  if (!uuid.safeParse(documentId).success) return { ok: false, error: "Neplatný doklad" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("unmark_credit_refunded", { p_document: documentId });
  if (error) return { ok: false, error: rpcError(error.message) };
  revalidateMoney((data as { job_id: string | null }).job_id);
  revalidatePath("/app/doklady");
  revalidatePath(`/app/doklady/${documentId}`);
  return { ok: true };
}

function revalidateMoney(jobId: string | null) {
  revalidatePath("/app/faktury");
  revalidatePath("/app");
  if (jobId) revalidatePath(`/app/zakazky/${jobId}`);
}

// ---------------------------------------------------------------------------
// Smlouva o dílo + předávací protokol
// ---------------------------------------------------------------------------

export interface ContractForm {
  title: string;
  subject: string;
  price: string;
  dateFrom: string;
  dateTo: string;
  siteAddress: string;
  advancePct: string;
  paymentTermsDays: string;
  warrantyMonths: string;
  notes: string;
}

const optDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal(""));
const contractSchema = z.object({
  title: z.string().trim().max(200),
  subject: z.string().trim().max(5000),
  price: z.string().max(30),
  dateFrom: optDate,
  dateTo: optDate,
  siteAddress: z.string().trim().max(300),
  advancePct: z.string().regex(/^\d{0,3}$/, "Záloha se zadává v celých procentech."),
  paymentTermsDays: z.string().regex(/^\d{1,3}$/, "Splatnost zadejte ve dnech."),
  warrantyMonths: z.string().regex(/^\d{1,3}$/, "Záruku zadejte v měsících."),
  notes: z.string().trim().max(3000),
});

/**
 * Vystaví smlouvu o dílo (řada SOD) ze zakázky a hned k ní předávací protokol (řada PP).
 * Logo, razítko a podpis se doplní z nastavení firmy stejně jako na nabídkách a fakturách.
 */
export async function createContract(jobId: string, form: ContractForm): Promise<CreateResult & { warning?: string }> {
  const company = await requireStaff();
  if (!uuid.safeParse(jobId).success) return { ok: false, error: "Neplatná zakázka" };
  const parsed = contractSchema.safeParse(form);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Zkontrolujte údaje." };
  const f = parsed.data;

  const draft = await loadDraft(company.id, jobId);
  const parties = await loadParties(company.id, draft.clientId || null);
  let snapshot: ContractSnapshot;
  try {
    snapshot = buildContract({
      input: {
        title: f.title,
        subject: f.subject,
        priceNet: toHundredths(f.price),
        dateFrom: f.dateFrom || null,
        dateTo: f.dateTo || null,
        siteAddress: f.siteAddress || null,
        advancePct: Number(f.advancePct || "0"),
        paymentTermsDays: Number(f.paymentTermsDays),
        warrantyMonths: Number(f.warrantyMonths),
        notes: f.notes,
      },
      supplier: parties.supplier,
      customer: parties.customer,
      vatPayer: parties.vatPayer,
      vatMode: draft.vatMode,
      vatRate: draft.vatRate as VatRate,
    });
  } catch (e) {
    return { ok: false, error: e instanceof ContractError ? e.message : "Smlouvu se nepodařilo připravit." };
  }

  const price = toDecimalString(snapshot.vatMode === "standard" ? snapshot.gross : snapshot.priceNet);
  const contract = await insertAndIssue(company, {
    job_id: jobId,
    client_id: draft.clientId || null,
    type: "contract",
    vat_mode: snapshot.vatMode,
    total_due: price,
    snapshot,
  });
  if (!contract.ok) return contract;
  revalidatePath(`/app/zakazky/${jobId}`);

  const supabase = await createClient();
  const { data: issued } = await supabase.from("documents").select("number").eq("company_id", company.id).eq("id", contract.id).single();
  const handover = await insertAndIssue(company, {
    job_id: jobId,
    client_id: draft.clientId || null,
    type: "handover",
    vat_mode: snapshot.vatMode,
    total_due: price,
    related_document_id: contract.id,
    snapshot: buildHandover(snapshot, issued?.number ?? ""),
  });
  if (!handover.ok) return { ...contract, warning: "Smlouva je vystavená, ale předávací protokol se nepodařilo vytvořit." };
  return contract;
}
