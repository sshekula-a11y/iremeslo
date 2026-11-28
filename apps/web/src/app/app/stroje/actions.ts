"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { fromHundredths, parseInput } from "@/lib/money";

export type AssetState = { ok?: boolean; error?: string; message?: string };

const t = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const money = (f: FormData, k: string) => fromHundredths(Math.max(0, parseInput(t(f, k, 20))));
const int = (f: FormData, k: string) => { const n = Number(t(f, k, 12).replace(/\s/g, "")); return Number.isInteger(n) && n > 0 ? n : null; };

function fields(f: FormData): { error: string } | { row: Record<string, unknown> } {
  const name = t(f, "name", 120);
  const unit = t(f, "unit", 3);
  const kind = t(f, "kind", 10);
  const lifetime = int(f, "lifetime_units");
  if (!name) return { error: "Vyplňte název." };
  if (!["km", "hod", "den"].includes(unit)) return { error: "Vyberte, za co se počítá (km, hodina, den)." };
  if (!lifetime) return { error: "Zadejte životnost jako celé číslo (např. 250000 km nebo 1500 hodin)." };
  const purchase = parseInput(t(f, "purchase_price", 20)), residual = parseInput(t(f, "residual_value", 20));
  if (purchase <= 0) return { error: "Zadejte pořizovací cenu." };
  if (residual > purchase) return { error: "Prodejní cena na konci nemůže být vyšší než pořizovací." };
  const date = t(f, "purchased_on", 10);
  return { row: {
    name, unit, kind: ["vehicle", "machine", "tool"].includes(kind) ? kind : "machine", lifetime_units: lifetime,
    purchase_price: money(f, "purchase_price"), residual_value: money(f, "residual_value"), running_cost: money(f, "running_cost"),
    annual_costs: money(f, "annual_costs"), units_per_year: int(f, "units_per_year"),
    purchased_on: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null, note: t(f, "note", 500) || null,
  } };
}

export async function saveAsset(_: AssetState, form: FormData): Promise<AssetState> {
  const company = await requireStaff();
  const r = fields(form);
  if ("error" in r) return { error: r.error };
  const id = t(form, "id", 36);
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("assets").update({ ...r.row, updated_at: new Date().toISOString() }).eq("id", id).eq("company_id", company.id)
    : await supabase.from("assets").insert({ company_id: company.id, ...r.row });
  if (error) return { error: "Uložení se nepodařilo." };
  revalidatePath("/app/stroje");
  return { ok: true, message: id ? "Uloženo." : `Přidáno: ${r.row.name}` };
}

export async function deleteAsset(form: FormData) {
  const company = await requireStaff();
  const supabase = await createClient();
  await supabase.from("assets").delete().eq("id", t(form, "id", 36)).eq("company_id", company.id);
  revalidatePath("/app/stroje");
}
