"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export type BillingState = { ok?: boolean; error?: string };

const msg = (m: string | undefined, fallback: string) =>
  m && /^[a-zěščřžýáíéůúťďň –]/i.test(m) && m.length < 160 ? m.charAt(0).toUpperCase() + m.slice(1) + "." : fallback;

function refresh() {
  revalidatePath("/app/predplatne");
  revalidatePath("/app", "layout");
}

/** Majitel objedná tarif → výzva k platbě s QR (stránka i e-mail). */
export async function orderPlan(plan: string, interval: "month" | "year"): Promise<BillingState> {
  const company = await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.rpc("billing_order", { p_company: company.id, p_plan: plan, p_interval: interval });
  if (error) return { error: msg(error.message, "Objednávku se nepodařilo vytvořit. Zkuste to prosím znovu.") };
  refresh();
  return { ok: true };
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
