import { lineTotal, type Money, type Qty } from "./money.ts";
import { materialBilledQty, summarizeJob, workQty, type Job } from "./job.ts";
import { effectiveRate, vatFromBase, VAT_TEXTS, type VatMode, type VatRate } from "./vat.ts";
import { advanceAmount, computeInvoice, ddppFromPayment, type AdvanceToDeduct, type DeductionRow, type RecapRow } from "./invoice.ts";

/**
 * Obsah dokladu tak, jak se v okamžiku vystavení uloží do documents.snapshot.
 * Z něj se kreslí náhled i PDF; pozdější změny firmy, zákazníka nebo zakázky už vystavený doklad nezmění.
 * Peníze jsou v haléřích, množství v setinách jednotky (celá čísla).
 */

export interface Party {
  name: string;
  ico?: string | null;
  dic?: string | null;
  street?: string | null;
  city?: string | null;
  zip?: string | null;
  email?: string | null;
  phone?: string | null;
  web?: string | null;
  /** zápis v obchodním / živnostenském rejstříku */
  registerEntry?: string | null;
}

export interface DocumentLine {
  description: string;
  qty: Qty;
  unit: string;
  /** bez DPH */
  unitPrice: Money;
  /** bez DPH */
  total: Money;
}

export interface QuoteSnapshot {
  version: 1;
  kind: "quote";
  title: string;
  supplier: Party;
  customer: Party | null;
  siteAddress: string | null;
  dateFrom: string | null;
  dateTo: string | null;
  vatMode: VatMode;
  vatPayer: boolean;
  lines: DocumentLine[];
  totals: {
    subtotal: Money;
    discount: Money;
    net: Money;
    vatRate: VatRate;
    vat: Money;
    gross: Money;
  };
  /** povinné texty podle režimu DPH */
  notes: string[];
  /** poznámka pro zákazníka */
  note: string | null;
}

export interface QuoteInput {
  job: Job;
  title: string;
  supplier: Party;
  customer: Party | null;
  vatPayer: boolean;
  siteAddress?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  note?: string | null;
}

export class DocumentError extends Error {}

/**
 * Cenová nabídka ze zakázky: zákazník vidí jen práce a účtovaný materiál, ne náklady, lidi ani výdaje.
 * Součty se berou ze stejného výpočtu jako souhrn zakázky, takže nabídka vždy sedí se zakázkou.
 */
export function buildQuote(input: QuoteInput): QuoteSnapshot {
  const { job } = input;
  const lines: DocumentLine[] = [];
  for (const w of job.work) {
    if (w.extra) continue; // vícepráce nejsou v původní nabídce
    const total = lineTotal(w.qty, w.unitPrice);
    if (!w.description.trim() && total === 0) continue;
    lines.push({ description: w.description.trim(), qty: w.qty, unit: w.unit, unitPrice: w.unitPrice, total });
  }
  for (const m of job.materials) {
    if (!m.billable || m.extra) continue;
    const total = lineTotal(m.qtyPlanned, m.salePrice);
    if (!m.description.trim() && total === 0) continue;
    lines.push({ description: m.description.trim(), qty: m.qtyPlanned, unit: m.unit, unitPrice: m.salePrice, total });
  }
  if (lines.length === 0) throw new DocumentError("Nabídka nemá žádnou položku – doplňte práce nebo materiál.");
  if (lines.some((l) => !l.description)) throw new DocumentError("Každá položka nabídky musí mít popis.");

  const s = summarizeJob(job, "plan");
  if (s.revenue.net <= 0) throw new DocumentError("Cena nabídky musí být kladná.");

  const notes: string[] = [];
  if (job.vatMode === "reverse_charge") notes.push(VAT_TEXTS.reverse_charge);
  if (job.vatMode === "non_payer" || !input.vatPayer) notes.push(VAT_TEXTS.non_payer);

  return {
    version: 1,
    kind: "quote",
    title: input.title.trim(),
    supplier: input.supplier,
    customer: input.customer,
    siteAddress: input.siteAddress?.trim() || null,
    dateFrom: input.dateFrom || null,
    dateTo: input.dateTo || null,
    vatMode: input.vatPayer ? job.vatMode : "non_payer",
    vatPayer: input.vatPayer,
    lines,
    totals: {
      subtotal: s.revenue.subtotal,
      discount: s.revenue.discount,
      net: s.revenue.net,
      vatRate: input.vatPayer ? s.vatRate : 0,
      vat: input.vatPayer ? s.vat : 0,
      gross: input.vatPayer ? s.gross : s.revenue.net,
    },
    notes: [...new Set(notes)],
    note: input.note?.trim() || null,
  };
}

// ---------------------------------------------------------------------------
// Faktura, zálohová faktura, daňový doklad k přijaté platbě
// ---------------------------------------------------------------------------

export interface PaymentInfo {
  bankAccount: string | null;
  iban: string | null;
  bic: string | null;
}

export interface InvoiceLine extends DocumentLine {
  vatRate: VatRate;
}

export interface InvoiceSnapshot {
  version: 1;
  kind: "invoice" | "advance" | "ddpp" | "credit_note";
  title: string;
  supplier: Party;
  customer: Party;
  siteAddress: string | null;
  vatMode: VatMode;
  vatPayer: boolean;
  lines: InvoiceLine[];
  subtotal: Money;
  discount: Money;
  /** rekapitulace DPH po slevě (u zálohy prázdná – není to daňový doklad) */
  recap: RecapRow[];
  /** celkem včetně DPH před odečtem záloh */
  total: Money;
  deductions: DeductionRow[];
  recapAfterDeductions: RecapRow[];
  rounding: Money;
  /** k úhradě (u DDPP přijatá částka) */
  amountDue: Money;
  notes: string[];
  payment: PaymentInfo | null;
  /** záloha: sazba DPH, ze které se po zaplacení spočítá DDPP */
  advanceVatRate?: VatRate;
  /** DDPP: k jaké zálohové faktuře patří; opravný doklad: číslo opravované faktury */
  relatedNumber?: string;
  /** opravný doklad: datum vystavení opravované faktury */
  relatedIssueDate?: string;
  /** opravný doklad: DUZP opravované faktury */
  relatedTaxableDate?: string;
  /** opravný doklad: důvod opravy (zákonná náležitost) */
  reason?: string;
  /** opravný doklad: oprava celé faktury (všechny položky se odečtou) */
  fullCredit?: boolean;
}

interface Common {
  title: string;
  supplier: Party;
  customer: Party | null;
  vatPayer: boolean;
  siteAddress?: string | null;
  payment?: PaymentInfo | null;
}

export interface InvoiceRequirements {
  /** bez těchto údajů fakturu nevystavíme */
  errors: string[];
  /** upozornění před vystavením (doklad jde vystavit, ale něco na něm může chybět) */
  warnings: string[];
}

const blank = (v: string | null | undefined) => !v || v.trim() === "";

/**
 * Povinné údaje faktury: § 435 občanského zákoníku (název, sídlo, IČO, zápis v rejstříku – všichni)
 * a § 29 zákona o DPH (DIČ dodavatele, u plátce odběratele jeho DIČ, jméno a adresa odběratele).
 * Daňový doklad do 10 000 Kč včetně DPH může být zjednodušený – adresa odběratele pak není nutná.
 */
export function checkInvoiceRequirements(i: { supplier: Party; customer: Party | null; vatPayer: boolean; vatMode: VatMode; total?: Money }): InvoiceRequirements {
  const errors: string[] = [];
  const warnings: string[] = [];
  const s = i.supplier;
  if (blank(s.name)) errors.push("Doplňte v nastavení název firmy – je povinný na faktuře.");
  if (blank(s.ico)) errors.push("Doplňte v nastavení IČO – je povinné na faktuře.");
  if (blank(s.street) && blank(s.city)) errors.push("Doplňte v nastavení sídlo firmy (ulici a obec) – je povinné na faktuře.");
  if (i.vatPayer && blank(s.dic)) errors.push("Plátce DPH musí mít na daňovém dokladu své DIČ – doplňte ho v nastavení.");
  if (blank(s.registerEntry)) {
    warnings.push("Na faktuře chybí zápis v rejstříku, který vyžaduje občanský zákoník. Doplňte ho v nastavení – živnostníkovi stačí „Zapsán v živnostenském rejstříku“.");
  }
  const c = i.customer;
  if (c && i.vatPayer && i.vatMode === "standard") {
    if (!blank(c.ico) && blank(c.dic)) {
      warnings.push("Odběratel má IČO, ale ne DIČ. Pokud je plátcem DPH, musí být jeho DIČ na daňovém dokladu – doplňte ho u zákazníka.");
    }
    if (blank(c.street) && blank(c.city) && (i.total ?? 0) > 1_000_000) {
      warnings.push("U odběratele chybí adresa. Daňový doklad nad 10 000 Kč musí obsahovat jméno a adresu odběratele – doplňte ji u zákazníka.");
    }
  }
  return { errors, warnings };
}

function requireSupplier(i: { supplier: Party; customer: Party | null; vatPayer: boolean; vatMode: VatMode }) {
  const first = checkInvoiceRequirements(i).errors[0];
  if (first) throw new DocumentError(first);
}

function requireCustomer(c: Party | null): Party {
  if (!c || !c.name.trim()) throw new DocumentError("Faktura musí mít odběratele – vyberte u zakázky zákazníka.");
  return c;
}

/**
 * Řádky faktury = skutečnost: práce a účtovaný materiál podle skutečného množství (kde je zapsané, jinak plán)
 * a vícepráce. Součty sedí se summarizeJob(job, "actual").
 */
function jobLines(job: Job): InvoiceLine[] {
  const rate = effectiveRate(job.vatMode, job.vatRate);
  const lines: InvoiceLine[] = [];
  for (const w of job.work) {
    const qty = workQty(w, "actual");
    const total = lineTotal(qty, w.unitPrice);
    if (!w.description.trim() && total === 0) continue;
    lines.push({ description: `${w.description.trim()}${w.extra ? " (vícepráce)" : ""}`, qty, unit: w.unit, unitPrice: w.unitPrice, total, vatRate: rate });
  }
  for (const m of job.materials) {
    if (!m.billable) continue;
    const qty = materialBilledQty(m, "actual");
    const total = lineTotal(qty, m.salePrice);
    if (!m.description.trim() && total === 0) continue;
    lines.push({ description: `${m.description.trim()}${m.extra ? " (vícepráce)" : ""}`, qty, unit: m.unit, unitPrice: m.salePrice, total, vatRate: rate });
  }
  if (lines.length === 0) throw new DocumentError("Faktura nemá žádnou položku – doplňte práce nebo materiál.");
  if (lines.some((l) => l.description === "" || l.description === "(vícepráce)")) throw new DocumentError("Každá položka faktury musí mít popis.");
  return lines;
}

function modeOf(job: Job, vatPayer: boolean): VatMode {
  return vatPayer ? job.vatMode : "non_payer";
}

/**
 * Konečná faktura ze zakázky. Položky a sleva jsou stejné jako v nabídce a souhrnu zakázky;
 * zaplacené zálohy se odečtou (u plátce podle vystavených DDPP).
 */
export function buildInvoice(input: Common & { job: Job; deductions?: AdvanceToDeduct[] }): InvoiceSnapshot {
  const customer = requireCustomer(input.customer);
  const mode = modeOf(input.job, input.vatPayer);
  requireSupplier({ ...input, vatMode: mode });
  if (mode === "reverse_charge" && !customer.dic) {
    throw new DocumentError("U přenesené daňové povinnosti musí mít odběratel DIČ – doplňte ho u zákazníka.");
  }
  const lines = jobLines(input.job);
  const d = input.job.discount;
  const totals = computeInvoice({
    mode,
    lines,
    ...(d?.kind === "percent" ? { discountBp: d.bp } : d?.kind === "amount" ? { discountAmount: d.amount } : {}),
    deductions: input.deductions ?? [],
  });
  if (totals.total <= 0) throw new DocumentError("Cena faktury musí být kladná.");
  return {
    version: 1,
    kind: "invoice",
    title: input.title.trim(),
    supplier: input.supplier,
    customer,
    siteAddress: input.siteAddress?.trim() || null,
    vatMode: mode,
    vatPayer: input.vatPayer,
    lines,
    subtotal: totals.subtotal,
    discount: totals.discount,
    recap: totals.recap,
    total: totals.total,
    deductions: totals.deductions,
    recapAfterDeductions: totals.recapAfterDeductions,
    rounding: totals.rounding,
    amountDue: totals.amountDue,
    notes: totals.notes,
    payment: input.payment ?? null,
  };
}

/**
 * Zálohová faktura: výzva k platbě, není to daňový doklad. Výše jako % z ceny s DPH nebo částka.
 */
export function buildAdvance(input: Common & { job: Job; spec: { percentBp: number } | { amount: Money } }): InvoiceSnapshot {
  const customer = requireCustomer(input.customer);
  const mode = modeOf(input.job, input.vatPayer);
  requireSupplier({ ...input, vatMode: mode });
  const s = summarizeJob(input.job, "plan");
  const gross = mode === "standard" ? s.gross : s.revenue.net;
  if (gross <= 0) throw new DocumentError("Zakázka nemá žádnou cenu, ze které by šla spočítat záloha.");
  const amount = advanceAmount(gross, input.spec);
  const title = input.title.trim();
  const notes: string[] = [VAT_TEXTS.advance];
  if (mode === "non_payer") notes.push(VAT_TEXTS.non_payer);
  return {
    version: 1,
    kind: "advance",
    title,
    supplier: input.supplier,
    customer,
    siteAddress: input.siteAddress?.trim() || null,
    vatMode: mode,
    vatPayer: input.vatPayer,
    lines: [{ description: `Záloha na zakázku: ${title}`, qty: 100, unit: "ks", unitPrice: amount, total: amount, vatRate: 0 }],
    subtotal: amount,
    discount: 0,
    recap: [],
    total: amount,
    deductions: [],
    recapAfterDeductions: [],
    rounding: 0,
    amountDue: amount,
    notes,
    payment: input.payment ?? null,
    advanceVatRate: effectiveRate(mode, input.job.vatRate),
  };
}

/**
 * Daňový doklad k přijaté platbě (jen plátce DPH, režim „standard“): DPH z přijaté zálohy.
 * Vychází ze snapshotu zaplacené zálohové faktury.
 */
export function buildDdpp(advance: InvoiceSnapshot, advanceNumber: string, received: Money): InvoiceSnapshot {
  if (advance.kind !== "advance") throw new DocumentError("DDPP se vystavuje jen k zálohové faktuře.");
  if (!advance.vatPayer || advance.vatMode !== "standard") throw new DocumentError("DDPP vystavuje jen plátce DPH.");
  const rate = advance.advanceVatRate ?? 21;
  const { base, vat, total } = ddppFromPayment(received, rate);
  const row: RecapRow = { rate, base, vat, total };
  return {
    version: 1,
    kind: "ddpp",
    title: advance.title,
    supplier: advance.supplier,
    customer: advance.customer,
    siteAddress: advance.siteAddress,
    vatMode: "standard",
    vatPayer: true,
    lines: [{ description: `Přijatá platba k zálohové faktuře ${advanceNumber}`, qty: 100, unit: "ks", unitPrice: base, total: base, vatRate: rate }],
    subtotal: base,
    discount: 0,
    recap: [row],
    total,
    deductions: [],
    recapAfterDeductions: [row],
    rounding: 0,
    amountDue: total,
    notes: [],
    payment: null,
    relatedNumber: advanceNumber,
  };
}

export interface CreditLineInput {
  description: string;
  /** o kolik se snižuje základ (bez DPH), kladné číslo v haléřích */
  base: Money;
  vatRate: VatRate;
}

/**
 * Opravný daňový doklad (dobropis) k faktuře plátce DPH:
 * - celá faktura (lines = null): všechny položky, sleva i rekapitulace se odečtou,
 * - částečná oprava: zadané snížení základu po sazbách (jen sazby z původní faktury).
 * Částky jsou záporné. Fakturu s odečtenou zálohou takto opravit nejde (DDPP by nesedělo).
 */
export function buildCreditNote(invoice: InvoiceSnapshot, invoiceNumber: string, invoiceTaxableDate: string | null,
  reason: string, lines: CreditLineInput[] | null): InvoiceSnapshot {
  if (invoice.kind !== "invoice" || !invoice.vatPayer) throw new DocumentError("Opravný daňový doklad se vystavuje jen k faktuře plátce DPH.");
  if (invoice.deductions.length) throw new DocumentError("Fakturu s odečtenou zálohou opravným dokladem opravit nejde – kontaktujte podporu.");
  const why = reason.trim();
  if (why.length < 3) throw new DocumentError("Napište důvod opravy.");
  if (why.length > 300) throw new DocumentError("Důvod opravy je příliš dlouhý.");
  const common = {
    version: 1 as const, kind: "credit_note" as const, title: invoice.title, supplier: invoice.supplier, customer: invoice.customer,
    siteAddress: invoice.siteAddress, vatMode: invoice.vatMode, vatPayer: true, deductions: [], payment: null,
    relatedNumber: invoiceNumber, relatedTaxableDate: invoiceTaxableDate ?? undefined, reason: why,
    notes: [`Opravný daňový doklad k faktuře ${invoiceNumber}. Důvod opravy: ${why}`],
  };
  if (!lines) {
    const neg = (r: RecapRow): RecapRow => ({ rate: r.rate, base: -r.base, vat: -r.vat, total: -r.total });
    const recap = invoice.recap.map(neg);
    return {
      ...common, fullCredit: true,
      lines: invoice.lines.map((l) => ({ ...l, unitPrice: -l.unitPrice, total: -l.total })),
      subtotal: -invoice.subtotal, discount: -invoice.discount, recap, total: -invoice.total,
      recapAfterDeductions: recap, rounding: -invoice.rounding, amountDue: -invoice.amountDue,
    };
  }
  if (!lines.length || lines.length > 10) throw new DocumentError("Zadejte, o kolik se faktura snižuje.");
  const rates = new Set(invoice.recap.map((r) => r.rate));
  const out: InvoiceLine[] = [];
  const byRate = new Map<VatRate, Money>();
  for (const l of lines) {
    if (!Number.isInteger(l.base) || l.base <= 0) throw new DocumentError("Částka opravy musí být kladná.");
    const rate = effectiveRate(invoice.vatMode, l.vatRate);
    if (!rates.has(rate)) throw new DocumentError(`Faktura nemá plnění v sazbě ${l.vatRate} %.`);
    const desc = l.description.trim() || why;
    out.push({ description: desc.slice(0, 300), qty: 100, unit: "ks", unitPrice: -l.base, total: -l.base, vatRate: rate });
    byRate.set(rate, (byRate.get(rate) ?? 0) + l.base);
  }
  const recap: RecapRow[] = [];
  for (const orig of invoice.recap) {
    const base = byRate.get(orig.rate);
    if (base == null) continue;
    if (base > orig.base) throw new DocumentError(`Oprava v sazbě ${orig.rate} % je vyšší než základ na faktuře.`);
    const vat = invoice.vatMode === "standard" ? vatFromBase(base, orig.rate) : 0;
    recap.push({ rate: orig.rate, base: -base, vat: -vat, total: -(base + vat) });
  }
  const sumBase = recap.reduce((a, r) => a + r.base, 0);
  const total = recap.reduce((a, r) => a + r.total, 0);
  if (-total > invoice.total) throw new DocumentError("Oprava je vyšší než celá faktura.");
  return { ...common, fullCredit: false, lines: out, subtotal: sumBase, discount: 0, recap, total, recapAfterDeductions: recap, rounding: 0, amountDue: total };
}

/** Variabilní symbol z čísla dokladu: jen číslice (FV-2026-001 → 2026001), nejvýš 10. */
export function variableSymbol(documentNumber: string): string {
  const digits = documentNumber.replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}
