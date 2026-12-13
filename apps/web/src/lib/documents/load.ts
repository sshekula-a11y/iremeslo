import "server-only";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { buildSpayd, variableSymbol, type InvoiceSnapshot, type QuoteSnapshot } from "@iremeslo/core";
import { createClient } from "@/lib/supabase/server";
import { invoiceView, quoteView, type DocumentView } from "./view";
import { contractView, handoverView, type ContractSnapshot, type HandoverSnapshot } from "./contract";
import {
  amendmentView, cashView, claimView, deliveryView, reminderView,
  type AmendmentSnapshot, type CashSnapshot, type ClaimSnapshot, type DeliverySnapshot, type ReminderSnapshot,
} from "./extra";

export const DOC_TYPE_LABELS: Record<string, string> = {
  quote: "Cenová nabídka",
  advance: "Zálohová faktura",
  ddpp: "Daňový doklad k platbě",
  invoice: "Faktura",
  invoice_non_payer: "Faktura",
  credit_note: "Opravný daňový doklad",
  contract: "Smlouva o dílo",
  handover: "Předávací protokol",
  delivery: "Dodací list",
  cash_in: "Příjmový pokladní doklad",
  cash_out: "Výdajový pokladní doklad",
  reminder: "Upomínka",
  claim: "Reklamační protokol",
  amendment: "Dodatek ke smlouvě",
};

export const DOC_STATUS_LABELS: Record<string, string> = {
  draft: "Koncept",
  issued: "Vystaveno",
  sent: "Odesláno",
  paid: "Zaplaceno",
  canceled: "Stornováno",
};

export const INVOICE_TYPES = ["invoice", "invoice_non_payer", "advance", "ddpp", "credit_note"] as const;
export const AGREEMENT_TYPES = ["contract", "handover", "delivery", "cash_in", "cash_out", "reminder", "claim", "amendment"] as const;

/** Listiny, které jde podepsat prstem (stejný seznam hlídá databáze v sign_document). */
export const SIGNABLE_TYPES = ["contract", "handover", "delivery", "cash_in", "cash_out", "claim", "amendment"] as const;

export interface DocumentSignature { side: "supplier" | "customer"; signerName: string; place: string | null; signedAt: string; valid: boolean; tsa: string | null; tsTime: string | null }

const PRAGUE_TIME = new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
const PRAGUE_SECONDS = new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" });
const PRAGUE_DAY = new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "numeric", year: "numeric" });

export interface RelatedDocument { id: string; type: string; number: string; status: string }

export interface LoadedDocument {
  id: string;
  type: string;
  number: string;
  status: string;
  jobId: string | null;
  issueDate: string | null;
  dueDate: string | null;
  totalDue: string;
  snapshot: QuoteSnapshot | InvoiceSnapshot | ContractSnapshot | HandoverSnapshot | DeliverySnapshot | CashSnapshot | ReminderSnapshot | ClaimSnapshot | AmendmentSnapshot;
  view: DocumentView;
  payments: { paid_on: string; amount: string; method: string }[];
  /** záloha → její DDPP; DDPP → jeho záloha; záloha → faktura, na které je odečtená */
  related: RelatedDocument[];
  /** podpisy prstem (bez obrázků – ty jsou ve view) */
  signatures: DocumentSignature[];
}

/** QR Platba jako obrázek (PNG data URL) – vykreslí se stejně v náhledu i v PDF. */
async function qrPayment(s: InvoiceSnapshot, number: string, dueDate: string | null): Promise<string | null> {
  if (s.kind === "ddpp" || !s.payment?.iban || s.amountDue <= 0) return null;
  try {
    const spayd = buildSpayd({
      iban: s.payment.iban,
      bic: s.payment.bic ?? undefined,
      amount: s.amountDue,
      variableSymbol: variableSymbol(number),
      dueDate: dueDate ?? undefined,
      message: `${s.kind === "advance" ? "Zaloha" : "Faktura"} ${number}`,
      recipientName: s.supplier.name,
    });
    return await QRCode.toDataURL(spayd, { errorCorrectionLevel: "M", margin: 0, width: 360 });
  } catch {
    return null;
  }
}

export interface SignatureRow {
  side: "supplier" | "customer"; signer_name: string; place: string | null; image: string; signed_at: string; doc_hash: string; valid: boolean;
  /** časové razítko RFC 3161 (null = zatím bez razítka) */
  tsa?: string | null; ts_time?: string | null;
}

/** Vloží podpisy prstem do podpisových polí dokladu (náhled i PDF). */
export function withSignatures(view: DocumentView, rows: SignatureRow[]): { view: DocumentView; signatures: DocumentSignature[] } {
  const signatures: DocumentSignature[] = rows.map((r) => ({ side: r.side, signerName: r.signer_name, place: r.place, signedAt: r.signed_at, valid: r.valid, tsa: r.tsa ?? null, tsTime: r.ts_time ?? null }));
  if (!view.signatures || !rows.length) return { view, signatures };
  const sv = { ...view.signatures };
  for (const r of rows) {
    const signed = { image: r.image, caption: `${r.signer_name} · ${PRAGUE_TIME.format(new Date(r.signed_at))}` };
    if (r.side === "supplier") sv.leftSigned = signed; else sv.rightSigned = signed;
  }
  const last = [...rows].sort((a, b) => a.signed_at.localeCompare(b.signed_at)).at(-1)!;
  const place = rows.find((r) => r.side === "customer")?.place ?? last.place;
  if (sv.place) sv.placeText = `Místo a datum podpisu: ${place ? `${place}, ` : ""}${PRAGUE_DAY.format(new Date(last.signed_at))}`;
  sv.note = `Podepsáno elektronicky prstem v aplikaci iRemeslo.cz (prostý elektronický podpis). Otisk dokladu SHA-256: ${rows[0].doc_hash.slice(0, 32)}…`
    + (rows.every((r) => r.valid) ? "" : " POZOR: otisk nesouhlasí s dokladem.")
    + stampNote(rows);
  return { view: { ...view, signatures: sv }, signatures };
}

/** „Časové razítko RFC 3161 (DigiCert): 5. 12. 2026 2:04:21“ u každého orazítkovaného podpisu. */
function stampNote(rows: SignatureRow[]): string {
  const stamped = rows.filter((r) => r.tsa && r.ts_time);
  if (!stamped.length) return "";
  const when = (r: SignatureRow) => PRAGUE_SECONDS.format(new Date(r.ts_time!));
  const parts = stamped.map((r) => `${rows.length > 1 ? `${r.side === "supplier" ? "dodavatel" : "odběratel"} ` : ""}${when(r)}`);
  return ` Časové razítko RFC 3161 (${[...new Set(stamped.map((r) => r.tsa))].join(", ")}): ${parts.join(", ")}.`;
}

type ViewMeta = Parameters<typeof quoteView>[1];

/** Uložený obsah dokladu → model k vykreslení (stejný pro aplikaci i veřejnou stránku podpisu). */
export async function buildView(type: string, snapshot: unknown, number: string, dueDate: string | null, meta: ViewMeta): Promise<DocumentView> {
  if (type === "quote") {
    return quoteView(snapshot as QuoteSnapshot, meta);
  } else if (type === "contract") {
    return contractView(snapshot as ContractSnapshot, meta);
  } else if (type === "handover") {
    return handoverView(snapshot as HandoverSnapshot, meta);
  } else if (type === "delivery") {
    return deliveryView(snapshot as DeliverySnapshot, meta);
  } else if (type === "cash_in" || type === "cash_out") {
    return cashView(snapshot as CashSnapshot, meta);
  } else if (type === "reminder") {
    return reminderView(snapshot as ReminderSnapshot, meta);
  } else if (type === "claim") {
    return claimView(snapshot as ClaimSnapshot, meta);
  } else if (type === "amendment") {
    return amendmentView(snapshot as AmendmentSnapshot, meta);
  } else {
    const snap = snapshot as InvoiceSnapshot;
    return invoiceView(snap, { ...meta, qrDataUrl: await qrPayment(snap, number, dueDate) });
  }
}

export async function loadDocument(companyId: string, id: string): Promise<LoadedDocument> {
  const supabase = await createClient();
  const [{ data: d }, { data: firm }] = await Promise.all([
    supabase
      .from("documents")
      .select("id, type, number, status, job_id, issue_date, taxable_date, due_date, valid_until, total_due, related_document_id, snapshot, payments(paid_on, amount, method)")
      .eq("company_id", companyId)
      .eq("id", id)
      .maybeSingle(),
    supabase.from("companies").select("invoice_theme, logo_path, stamp_path, signature_path").eq("id", companyId).single(),
  ]);
  if (!d || !d.number) notFound();
  const isQuote = d.type === "quote";
  const isAgreement = (AGREEMENT_TYPES as readonly string[]).includes(d.type);
  if (!isQuote && !isAgreement && !(INVOICE_TYPES as readonly string[]).includes(d.type)) notFound();

  // Obrázky leží v soukromém úložišti; odkaz platí hodinu (na náhled i vytvoření PDF stačí).
  const paths = [firm?.logo_path, firm?.stamp_path, firm?.signature_path].filter((p): p is string => !!p);
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await supabase.storage.from("files").createSignedUrls(paths, 60 * 60);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  }
  const url = (p: string | null | undefined) => (p ? signed.get(p) ?? null : null);

  const meta = {
    number: d.number,
    issueDate: d.issue_date,
    validUntil: d.valid_until,
    taxableDate: d.taxable_date,
    dueDate: d.due_date,
    theme: firm?.invoice_theme ?? "oranzova",
    logoUrl: url(firm?.logo_path),
    stampUrl: url(firm?.stamp_path),
    signatureUrl: url(firm?.signature_path),
  };
  let view = await buildView(d.type, d.snapshot, d.number, d.due_date, meta);

  // Podpisy prstem: obrázek a popisek do podpisového pole, místo a datum, poznámka s otiskem dokladu.
  let signatures: DocumentSignature[] = [];
  if ((SIGNABLE_TYPES as readonly string[]).includes(d.type) && view.signatures) {
    const { data: sigs } = await supabase.rpc("document_signatures_of", { p_document: d.id });
    ({ view, signatures } = withSignatures(view, (sigs ?? []) as SignatureRow[]));
  }

  // Navázané doklady
  const related: RelatedDocument[] = [];
  if (d.type === "advance") {
    const [{ data: ddpp }, { data: ded }] = await Promise.all([
      supabase.from("documents").select("id, type, number, status").eq("company_id", companyId).eq("related_document_id", d.id).not("number", "is", null),
      supabase.from("advance_deductions").select("invoice_id").eq("company_id", companyId).eq("advance_id", d.id),
    ]);
    for (const r of ddpp ?? []) related.push(r as RelatedDocument);
    const invoiceIds = (ded ?? []).map((r) => r.invoice_id as string);
    if (invoiceIds.length) {
      const { data: invs } = await supabase.from("documents").select("id, type, number, status").eq("company_id", companyId).in("id", invoiceIds).not("number", "is", null);
      for (const r of invs ?? []) related.push(r as RelatedDocument);
    }
  }
  if (d.type === "contract" || d.type === "invoice" || d.type === "invoice_non_payer") {
    const { data: pp } = await supabase.from("documents").select("id, type, number, status").eq("company_id", companyId).eq("related_document_id", d.id).not("number", "is", null);
    for (const r of pp ?? []) related.push(r as RelatedDocument);
  }
  if (d.related_document_id) {
    const { data: adv } = await supabase.from("documents").select("id, type, number, status").eq("company_id", companyId).eq("id", d.related_document_id).single();
    if (adv) related.push(adv as RelatedDocument);
  }

  return {
    id: d.id,
    type: d.type,
    number: d.number,
    status: d.status,
    jobId: d.job_id,
    issueDate: d.issue_date,
    dueDate: d.due_date,
    totalDue: String(d.total_due),
    snapshot: d.snapshot as LoadedDocument["snapshot"],
    view,
    payments: ((d as unknown as { payments: LoadedDocument["payments"] }).payments ?? []).map((p) => ({ ...p, amount: String(p.amount) })),
    related,
    signatures,
  };
}

/** Doklady k zakázce (nejnovější první). */
export async function listJobDocuments(companyId: string, jobId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("documents")
    .select("id, type, number, status, issue_date, due_date, total_due")
    .eq("company_id", companyId)
    .eq("job_id", jobId)
    .not("number", "is", null)
    .order("created_at", { ascending: false });
  return data ?? [];
}
