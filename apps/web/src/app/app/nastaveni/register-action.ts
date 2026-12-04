"use server";

import { revalidatePath } from "next/cache";
import { requireCompany } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { lookupAres } from "@/lib/ares";

export type RegisterFill = { ok: true; value: string } | { ok: false; error: string };

/**
 * Zápis v rejstříku z ARES podle IČO firmy (obchodní rejstřík: soud, oddíl, vložka; živnostník:
 * „Zapsán v živnostenském rejstříku“). Doplní jen prázdný údaj – vyplněný se nepřepisuje.
 */
export async function fillRegisterEntryFromAres(): Promise<RegisterFill> {
  const company = await requireCompany();
  if (company.role !== "owner") return { ok: false, error: "Údaje firmy může měnit jen majitel." };
  const supabase = await createClient();
  const { data: firm } = await supabase.from("companies").select("ico, register_entry").eq("id", company.id).single();
  if (!firm?.ico) return { ok: false, error: "Ve firmě chybí IČO – doplňte ho v nastavení." };
  if (firm.register_entry?.trim()) return { ok: true, value: firm.register_entry };

  const ares = await lookupAres(firm.ico);
  if (!ares.ok) {
    return { ok: false, error: ares.reason === "unavailable" ? "ARES teď neodpovídá, zkuste to za chvíli." : "Firmu s tímto IČO jsme v ARES nenašli – zápis doplňte ručně v nastavení." };
  }
  const value = ares.company.registerEntry;
  if (!value) return { ok: false, error: "ARES u firmy zápis v rejstříku neuvádí – doplňte ho ručně v nastavení." };

  const { error } = await supabase.from("companies").update({ register_entry: value }).eq("id", company.id);
  if (error) return { ok: false, error: "Zápis se nepodařilo uložit." };
  revalidatePath("/app", "layout");
  return { ok: true, value };
}
