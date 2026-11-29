"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { loadBillingInvoice } from "@/lib/billing-invoice";
import { renderBillingInvoicePdf } from "@/lib/billing-invoice-pdf";
import { currentOrigin } from "@/lib/origin";

export type BillingState = { ok?: boolean; error?: string; orderId?: number };

const msg = (m: string | undefined, fallback: string) =>
  m && /^[a-zěščřžýáíéůúťďň –]/i.test(m) && m.length < 160 ? m.charAt(0).toUpperCase() + m.slice(1) + "." : fallback;

function refresh() {
  revalidatePath("/app/predplatne");
  revalidatePath("/app", "layout");
}

/**
 * Majitel vybere tarif → hned vznikne zálohová faktura (logo iRemeslo, obě strany, QR platba),
 * pošle se mu e-mailem jako PDF a aplikace ji otevře.
 */
export async function orderPlan(plan: string, interval: "month" | "year"): Promise<BillingState> {
  const company = await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billing_order", { p_company: company.id, p_plan: plan, p_interval: interval });
  if (error || !data) return { error: msg(error?.message, "Objednávku se nepodařilo vytvořit. Zkuste to prosím znovu.") };
  const orderId = Number((data as { id: number }).id);
  let pdf: string | null = null;
  try {
    const inv = await loadBillingInvoice(company.id, orderId);
    if (inv) pdf = (await renderBillingInvoicePdf(inv, await currentOrigin())).toString("base64");
  } catch (e) {
    console.error("PDF faktury za předplatné se nepodařilo vytvořit", e);
  }
  // E-mail s fakturou (bez PDF jen s odkazem). Chyba e-mailu objednávku nezruší – faktura je v aplikaci.
  await supabase.rpc("billing_send_invoice", { p_company: company.id, p_order: orderId, p_pdf: pdf });
  refresh();
  return { ok: true, orderId };
}

export async function cancelPendingOrder(): Promise<BillingState> {
  const company = await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.rpc("billing_cancel_order", { p_company: company.id });
  if (error) return { error: msg(error.message, "Nepodařilo se zrušit.") };
  refresh();
  return { ok: true };
}

/** Neprodlužovat (true) / znovu prodlužovat (false). */
export async function setRenewal(cancel: boolean): Promise<BillingState> {
  const company = await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.rpc("billing_set_cancel", { p_company: company.id, p_cancel: cancel });
  if (error) return { error: msg(error.message, "Nepodařilo se uložit.") };
  refresh();
  return { ok: true };
}
