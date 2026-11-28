"use server";

import { revalidatePath } from "next/cache";
import { DEFAULT_UNITS } from "@iremeslo/core";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { fromHundredths, parseInput } from "@/lib/money";

export type StockState = { ok?: boolean; error?: string; message?: string };

const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const num = (f: FormData, k: string) => { const v = text(f, k, 20); return v === "" ? null : Math.max(0, parseInput(v)); };
const units = new Set<string>(DEFAULT_UNITS);

function fields(form: FormData) {
  const unit = text(form, "unit", 12);
  return {
    name: text(form, "name", 160), unit: units.has(unit) ? unit : "ks",
    purchase_price: fromHundredths(num(form, "purchase_price") ?? 0),
    min_qty: num(form, "min_qty") === null ? null : fromHundredths(num(form, "min_qty")!),
    location: text(form, "location", 80) || null, code: text(form, "code", 40) || null, note: text(form, "note", 500) || null,
  };
}

function dbError(m: string | undefined, fallback: string) {
  if (m && /^na skladě je jen|^zadejte množství|^zakázka nepatří/.test(m)) return m.charAt(0).toUpperCase() + m.slice(1) + ".";
  return fallback;
}

export async function addStockItem(_: StockState, form: FormData): Promise<StockState> {
  const company = await requireStaff();
  const f = fields(form);
  if (!f.name) return { error: "Vyplňte název položky." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("stock_items").insert({ company_id: company.id, ...f }).select("id").single();
  if (error || !data) return { error: "Položku se nepodařilo uložit." };
  const start = num(form, "qty");
  if (start) {
    const { error: e2 } = await supabase.rpc("stock_move", { p_item: data.id, p_kind: "in", p_qty: fromHundredths(start), p_note: "Počáteční stav" });
    if (e2) return { error: "Položka je založená, ale počáteční stav se nepodařilo zapsat." };
  }
  revalidatePath("/app/sklad");
  return { ok: true, message: `Přidáno: ${f.name}` };
}

export async function updateStockItem(_: StockState, form: FormData): Promise<StockState> {
  const company = await requireStaff();
  const id = text(form, "id", 36);
  const f = fields(form);
  if (!f.name) return { error: "Vyplňte název položky." };
  const supabase = await createClient();
  const { error } = await supabase.from("stock_items").update(f).eq("id", id).eq("company_id", company.id);
  if (error) return { error: "Změny se nepodařilo uložit." };
  revalidatePath("/app/sklad");
  return { ok: true, message: "Uloženo." };
}

export async function moveStock(_: StockState, form: FormData): Promise<StockState> {
  await requireStaff();
  const kind = text(form, "kind", 5);
  const qty = num(form, "qty");
  if (!["in", "out", "count"].includes(kind)) return { error: "Vyberte příjem, výdej nebo inventuru." };
  if (qty === null || (kind !== "count" && qty === 0)) return { error: "Zadejte množství." };
  const job = text(form, "job", 36);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("stock_move", {
    p_item: text(form, "id", 36), p_kind: kind, p_qty: fromHundredths(qty), p_job: kind === "out" && /^[0-9a-f-]{36}$/.test(job) ? job : null, p_note: text(form, "note", 300) || null,
  });
  if (error) return { error: dbError(error.message, "Pohyb se nepodařilo zapsat.") };
  revalidatePath("/app/sklad");
  return { ok: true, message: `Nový stav: ${String(data).replace(".", ",").replace(/,00$/, "")}` };
}

export async function deleteStockItem(form: FormData) {
  const company = await requireStaff();
  const supabase = await createClient();
  await supabase.from("stock_items").delete().eq("id", text(form, "id", 36)).eq("company_id", company.id);
  revalidatePath("/app/sklad");
}
