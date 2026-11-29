"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { fuelCostPerKm } from "@iremeslo/core";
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
  // Ojeté: najeto (km, hodin, dní) při koupi; odpis se rozpočítá jen na zbytek životnosti.
  const used = t(f, "condition", 5) === "used" ? int(f, "used_at_purchase") : null;
  if (t(f, "condition", 5) === "used" && !used) return { error: unit === "km" ? "Zadejte, kolik km mělo auto najeto, když jste ho kupovali." : "Zadejte, kolik už bylo odpracováno při koupi." };
  if (used && used >= lifetime) return { error: unit === "km"
    ? `Celková životnost (${lifetime.toLocaleString("cs-CZ")} km) musí být vyšší než najeto při koupi (${used.toLocaleString("cs-CZ")} km).`
    : "Celková životnost musí být vyšší než odpracováno při koupi." };
  const date = t(f, "purchased_on", 10);
  const yearMade = int(f, "year_made");
  const thisYear = new Date().getFullYear();
  if (t(f, "year_made", 6) && (!yearMade || yearMade < 1950 || yearMade > thisYear + 1)) return { error: `Rok výroby zadejte jako rok, např. ${thisYear - 8}.` };
  // Auto (za km): palivo na 1 km se počítá z ceny za litr a spotřeby na 100 km.
  let running = money(f, "running_cost"), fuelPrice: string | null = null, fuelUse: string | null = null;
  let fuelType: string | null = null;
  if (unit === "km" && ["diesel", "petrol", "lpg"].includes(t(f, "fuel_type", 8))) {
    // Automatická cena paliva (ČSÚ): cenu za litr i za km doplní a dál udržuje databáze.
    const use = parseInput(t(f, "fuel_consumption", 12));
    if (use <= 0) return { error: "Zadejte spotřebu v litrech na 100 km (např. 9,5)." };
    if (use > 20_000) return { error: "Spotřeba vypadá příliš vysoká – zadejte litry na 100 km (např. 9,5)." };
    fuelType = t(f, "fuel_type", 8); fuelUse = fromHundredths(use);
  } else if (unit === "km") {
    const price = parseInput(t(f, "fuel_price", 12)), use = parseInput(t(f, "fuel_consumption", 12));
    if ((price > 0) !== (use > 0)) return { error: "Vyplňte cenu paliva za litr i spotřebu na 100 km (nebo obojí nechte prázdné)." };
    if (use > 20_000) return { error: "Spotřeba vypadá příliš vysoká – zadejte litry na 100 km (např. 9,5)." };
    if (price > 0) {
      fuelPrice = fromHundredths(price); fuelUse = fromHundredths(use);
      running = fromHundredths(fuelCostPerKm(price, use));
    }
  }
  return { row: {
    name, unit, kind: ["vehicle", "machine", "tool"].includes(kind) ? kind : "machine", lifetime_units: lifetime, used_at_purchase: used, year_made: yearMade,
    purchase_price: money(f, "purchase_price"), residual_value: money(f, "residual_value"), running_cost: running, fuel_price: fuelPrice, fuel_consumption: fuelUse, fuel_type: fuelType,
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
