import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { PlanFeature } from "@/lib/pricing";

export interface CompanyPlan {
  planId: string | null;
  planName: string | null;
  /** Chybějící předplatné, zkušební období a dřívější tarify mají všechny funkce (stejně jako app.plan_has). */
  has: (f: PlanFeature) => boolean;
  contactsMonth: number | null;
}

/** Tarif firmy pro serverové stránky; v jednom požadavku se načte jen jednou. */
export const getPlan = cache(async (companyId: string): Promise<CompanyPlan> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_subscription", { p_company: companyId });
  const s = data as { plan_id?: string; plan_name?: string | null; features?: string[] | null; contacts_month?: number | null } | null;
  const features = s?.features ?? null;
  return {
    planId: s?.plan_id ?? null,
    planName: s?.plan_name ?? null,
    has: (f) => features === null || features.includes(f),
    contactsMonth: s?.contacts_month ?? null,
  };
});
