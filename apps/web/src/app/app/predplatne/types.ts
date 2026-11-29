/** Data stránky Předplatné a platby (RPC billing_info). Částky z databáze jako text/číslo v Kč. */
export interface BillingCalc {
  plan_id: string; billing_interval: "month" | "year"; kind: "order" | "renewal" | "upgrade"; starts: "payment" | "period_end";
  price: number; credit: number; base: number; vat: number; total: number; start_date: string | null;
}
export interface BillingInfo {
  is_owner: boolean;
  subscription: {
    plan_id: string; plan_name: string | null; status: string; period_start: string | null; period_end: string | null;
    billing_interval: "month" | "year" | null; cancel_at_period_end: boolean; paid: boolean; ok: boolean; grace_days: number;
    pending_plan_name: string | null; pending_from: string | null;
  } | null;
  options: { plan_id: string; name: string; month: BillingCalc; year: BillingCalc }[];
  pending: {
    id: number; plan_id: string; plan_name: string; billing_interval: "month" | "year"; kind: string; starts: string;
    credit: number; base: number; vat: number; total: number; vs: string; due_date: string;
  } | null;
  account: string; iban: string; vat_pct: number;
  payments: { id: number; paid_on: string; amount: number; doc_number: string | null; plan_name: string; period_start: string; period_end: string }[];
}
