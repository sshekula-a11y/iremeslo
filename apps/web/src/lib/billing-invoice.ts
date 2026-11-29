import "server-only";
import QRCode from "qrcode";
import { buildSpayd } from "@iremeslo/core";
import { toHundredths } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

/** Zálohová faktura za předplatné (RPC billing_invoice). Částky v Kč. */
export interface BillingInvoice {
  id: number; vs: string; status: "pending" | "paid" | "canceled"; issued_on: string; due_date: string;
  plan_name: string; billing_interval: "month" | "year"; kind: string; starts: "payment" | "period_end";
  price: number; credit: number; base: number; vat: number; total: number; vat_pct: number; start_date: string | null;
  operator: { name: string; ico: string; dic: string; address: string }; account: string; iban: string;
  customer: { name: string; ico: string | null; dic: string | null; street: string | null; city: string | null; zip: string | null };
}

export async function loadBillingInvoice(companyId: string, orderId: number): Promise<BillingInvoice | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("billing_invoice", { p_company: companyId, p_order: orderId });
  return (data as BillingInvoice | null) ?? null;
}

/** Text QR Platby (SPAYD) k faktuře; null, když účet chybí nebo údaje nesedí. */
export function invoiceSpayd(inv: BillingInvoice): string | null {
  if (!inv.iban) return null;
  try {
    return buildSpayd({ iban: inv.iban, amount: toHundredths(String(inv.total)), variableSymbol: inv.vs, dueDate: inv.due_date,
      message: `iRemeslo ${inv.plan_name} ${inv.customer.name}`.slice(0, 60), recipientName: inv.operator.name });
  } catch { return null; }
}

/** QR Platba jako PNG data URL (stránka v aplikaci). */
export async function invoiceQr(inv: BillingInvoice, width = 360): Promise<string | null> {
  const spayd = invoiceSpayd(inv);
  return spayd ? await QRCode.toDataURL(spayd, { errorCorrectionLevel: "M", margin: 1, width }) : null;
}

/** Moduly QR kódu (true = černý) pro vektorové vykreslení v PDF. */
export function invoiceQrMatrix(inv: BillingInvoice): boolean[][] | null {
  const spayd = invoiceSpayd(inv);
  if (!spayd) return null;
  const m = QRCode.create(spayd, { errorCorrectionLevel: "M" }).modules;
  return Array.from({ length: m.size }, (_, y) => Array.from({ length: m.size }, (_, x) => !!m.data[y * m.size + x]));
}

/** 499 → „499,00 Kč“ (na faktuře vždy s haléři, pevná mezera). */
export const invoiceMoney = (n: number) =>
  `${Number(n).toLocaleString("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\s/g, " ")} Kč`;

export const invoiceDate = (iso: string | null) => {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${Number(d)}. ${Number(m)}. ${y}`;
};

/** Popis položky na faktuře. */
export function invoiceItem(inv: BillingInvoice) {
  return `Předplatné iRemeslo.cz – tarif ${inv.plan_name}, ${inv.billing_interval === "year" ? "1 rok" : "1 měsíc"}`
    + (inv.start_date ? ` od ${invoiceDate(inv.start_date)}` : "");
}
