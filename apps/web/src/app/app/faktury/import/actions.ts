"use server";

import { revalidatePath } from "next/cache";
import { isValidIco } from "@iremeslo/core";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { parseInvoiceLines, toLines, type ParsedInvoice } from "@/lib/documents/pdf-import";
import { pdfText } from "@/lib/documents/pdf-text";
import { parseIsdoc } from "@/lib/documents/isdoc-import";
import { todayInPrague } from "@/lib/calendar";

export type ParseResult = { ok: true; invoice: ParsedInvoice; duplicate: boolean } | { ok: false; error: string };

const MAX_BYTES = 10 * 1024 * 1024;

/** Přečte jednu fakturu (PDF nebo ISDOC) a řekne, jestli už ve firmě je. Nic neukládá. */
export async function parseInvoiceFile(form: FormData): Promise<ParseResult> {
  const company = await requireStaff();
  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Chybí soubor." };
  if (file.size > MAX_BYTES) return { ok: false, error: "Soubor je větší než 10 MB." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const name = file.name.toLowerCase();
  let invoice: ParsedInvoice | null = null;
  try {
    if (name.endsWith(".pdf")) invoice = parseInvoiceLines(toLines((await pdfText(bytes))[0] ?? []), file.name);
    else if (name.endsWith(".isdoc") || name.endsWith(".xml")) invoice = parseIsdoc(new TextDecoder().decode(bytes));
  } catch {
    return { ok: false, error: "Soubor se nepodařilo přečíst." };
  }
  if (!invoice) return { ok: false, error: "Tohle není faktura v PDF ani ISDOC." };
  const supabase = await createClient();
  const { count } = await supabase.from("imported_invoices").select("id", { count: "exact", head: true })
    .eq("company_id", company.id).eq("kind", invoice.kind).eq("number", invoice.number);
  return { ok: true, invoice, duplicate: (count ?? 0) > 0 };
}

export type SaveResult = { ok: true; clientCreated: boolean } | { ok: false; error: string };

/** Uloží převzatou fakturu (a její PDF). Odběratele najde mezi zákazníky, jinak ho založí. */
export async function saveImportedInvoice(form: FormData): Promise<SaveResult> {
  const company = await requireStaff();
  let v: ParsedInvoice;
  try { v = JSON.parse(String(form.get("data") ?? "")); } catch { return { ok: false, error: "Neplatná data." }; }
  const number = String(v.number ?? "").trim().slice(0, 40);
  const customer = String(v.customerName ?? "").trim().slice(0, 200);
  const total = Number(v.total);
  const date = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d ?? "") ? d : null);
  let ico = String(v.customerIco ?? "").replace(/\D/g, "");
  if (ico) ico = ico.padStart(8, "0");
  if (ico && !isValidIco(ico)) ico = "";
  if (!number) return { ok: false, error: "Chybí číslo faktury." };
  if (!customer) return { ok: false, error: "Chybí odběratel." };
  if (!Number.isFinite(total)) return { ok: false, error: "Chybí částka." };

  const supabase = await createClient();
  // odběratel: podle IČO, jinak podle jména; když není, založí se
  let clientId: string | null = null;
  let clientCreated = false;
  const byIco = ico ? await supabase.from("clients").select("id").eq("company_id", company.id).eq("ico", ico).limit(1) : null;
  clientId = byIco?.data?.[0]?.id ?? null;
  if (!clientId) {
    const { data } = await supabase.from("clients").select("id").eq("company_id", company.id).ilike("name", customer).limit(1);
    clientId = data?.[0]?.id ?? null;
  }
  if (!clientId) {
    const { data, error } = await supabase.from("clients")
      .insert({ company_id: company.id, kind: ico ? "company" : "person", name: customer, ico: ico || null, marketing_consent: false })
      .select("id").single();
    if (!error && data) { clientId = data.id; clientCreated = true; }
  }

  // PDF do soukromého úložiště firmy
  let pdfPath: string | null = null;
  const file = form.get("file");
  if (file instanceof File && file.name.toLowerCase().endsWith(".pdf")) {
    if (file.size > MAX_BYTES) return { ok: false, error: "PDF je větší než 10 MB." };
    pdfPath = `${company.id}/imports/${crypto.randomUUID()}.pdf`;
    const { error } = await supabase.storage.from("files").upload(pdfPath, file, { contentType: "application/pdf", upsert: false });
    if (error) return { ok: false, error: "PDF se nepodařilo uložit." };
  }

  const paid = v.paid === true;
  const { error } = await supabase.from("imported_invoices").insert({
    company_id: company.id, kind: v.kind === "advance" ? "advance" : "invoice", number,
    issue_date: date(v.issueDate), due_date: date(v.dueDate), customer_name: customer, customer_ico: ico || null,
    client_id: clientId, total: total.toFixed(2), source: String(v.source ?? "").slice(0, 60) || null, pdf_path: pdfPath,
    ...extras(v),
    payment_status: paid ? "paid" : "unknown",
    paid_on: paid ? date(v.dueDate) ?? date(v.issueDate) ?? todayInPrague() : null,
  });
  if (error) {
    if (pdfPath) await supabase.storage.from("files").remove([pdfPath]);
    return { ok: false, error: error.code === "23505" ? "Faktura s tímto číslem už je uložená." : "Fakturu se nepodařilo uložit." };
  }
  revalidatePath("/app/faktury");
  return { ok: true, clientCreated };
}

/** Odkaz na PDF převzaté faktury (platí 10 minut). */
export async function importedPdfUrl(id: string): Promise<string | null> {
  const company = await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase.from("imported_invoices").select("pdf_path").eq("company_id", company.id).eq("id", id).single();
  if (!data?.pdf_path) return null;
  const { data: s } = await supabase.storage.from("files").createSignedUrl(data.pdf_path, 600);
  return s?.signedUrl ?? null;
}

const isoDate = (d: unknown) => (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
const money = (n: unknown) => { const x = Number(n); return n !== "" && n != null && Number.isFinite(x) && Math.abs(x) < 1e12 ? x.toFixed(2) : null; };

/** Doplňkové údaje z dokladu: variabilní symbol, DUZP, základ a DPH. */
function extras(v: Partial<ParsedInvoice>) {
  const vs = String(v.variableSymbol ?? "").trim();
  return {
    variable_symbol: /^\d{1,10}$/.test(vs) ? vs : null,
    taxable_date: isoDate(v.taxableDate),
    vat_base: money(v.vatBase),
    vat_amount: money(v.vatAmount),
  };
}

export type RereadResult = { ok: true; read: number; updated: number; paid: number } | { ok: false; error: string };

/**
 * Znovu přečte uložená PDF převzatých faktur a doplní, co chybí: variabilní symbol, DUZP, základ a DPH,
 * splatnost, IČO odběratele a případně „uhrazeno“, když to doklad sám uvádí. Nic už vyplněného nepřepíše.
 */
export async function rereadImportedInvoices(): Promise<RereadResult> {
  const company = await requireStaff();
  const supabase = await createClient();
  const { data: rows } = await supabase.from("imported_invoices")
    .select("id, pdf_path, due_date, issue_date, customer_ico, variable_symbol, taxable_date, vat_base, vat_amount, payment_status")
    .eq("company_id", company.id).not("pdf_path", "is", null).limit(300);
  let read = 0, updated = 0, paid = 0;
  for (const r of rows ?? []) {
    const { data: blob } = await supabase.storage.from("files").download(r.pdf_path!);
    if (!blob) continue;
    let inv: ParsedInvoice;
    try { inv = parseInvoiceLines(toLines((await pdfText(new Uint8Array(await blob.arrayBuffer())))[0] ?? [])); } catch { continue; }
    read++;
    const x = extras(inv);
    const patch: Record<string, string | null> = {};
    if (!r.variable_symbol && x.variable_symbol) patch.variable_symbol = x.variable_symbol;
    if (!r.taxable_date && x.taxable_date) patch.taxable_date = x.taxable_date;
    if (r.vat_base == null && x.vat_base) patch.vat_base = x.vat_base;
    if (r.vat_amount == null && x.vat_amount) patch.vat_amount = x.vat_amount;
    if (!r.due_date && isoDate(inv.dueDate)) patch.due_date = inv.dueDate;
    const ico = String(inv.customerIco ?? "").replace(/\D/g, "");
    if (!r.customer_ico && ico.length === 8 && isValidIco(ico)) patch.customer_ico = ico;
    if (r.payment_status === "unknown" && inv.paid === true) {
      patch.payment_status = "paid";
      patch.paid_on = r.due_date ?? isoDate(inv.dueDate) ?? r.issue_date ?? todayInPrague();
      paid++;
    }
    if (!Object.keys(patch).length) continue;
    const { error } = await supabase.from("imported_invoices").update(patch).eq("company_id", company.id).eq("id", r.id);
    if (!error) updated++;
  }
  revalidatePath("/app/faktury");
  return { ok: true, read, updated, paid };
}

export type MarkResult = { ok: true; changed: number } | { ok: false; error: string };

/**
 * Stav platby převzatých faktur: zaplaceno (k datu splatnosti, nebo dnes), čeká na platbu, nebo neověřeno.
 */
export async function markImportedInvoices(form: FormData): Promise<MarkResult> {
  const company = await requireStaff();
  const ids = form.getAll("ids").map(String).filter((id) => /^[0-9a-f-]{36}$/.test(id)).slice(0, 500);
  const status = String(form.get("status") ?? "");
  const when = String(form.get("when") ?? "due");
  const exact = String(form.get("date") ?? "");
  if (exact && (!/^\d{4}-\d{2}-\d{2}$/.test(exact) || exact > todayInPrague())) return { ok: false, error: "Datum úhrady nemůže být v budoucnosti." };
  if (!ids.length) return { ok: false, error: "Vyberte aspoň jednu fakturu." };
  if (!["paid", "unpaid", "unknown"].includes(status)) return { ok: false, error: "Neplatný stav." };
  const supabase = await createClient();
  const { data: rows } = await supabase.from("imported_invoices").select("id, due_date, issue_date")
    .eq("company_id", company.id).in("id", ids);
  const today = todayInPrague();
  let changed = 0;
  for (const r of rows ?? []) {
    // bez přesného data: k datu splatnosti, pokud už minula, jinak dnes
    const paidOn = status !== "paid" ? null : exact || (when === "today" ? today : r.due_date && r.due_date < today ? r.due_date : today);
    const { error } = await supabase.from("imported_invoices").update({ payment_status: status, paid_on: paidOn })
      .eq("company_id", company.id).eq("id", r.id);
    if (!error) changed++;
  }
  revalidatePath("/app/faktury");
  revalidatePath("/app");
  return { ok: true, changed };
}
