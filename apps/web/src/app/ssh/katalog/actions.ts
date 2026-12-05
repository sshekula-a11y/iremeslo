"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { categoryInput, type ImportRow } from "@/lib/catalog/admin";
import type { AdminState } from "../actions";

const ID = /^[0-9a-f-]{36}$/;

/** Hlášky z databáze (česky) předáme, technické nahradíme obecnou. */
function fail(e: { message?: string; code?: string } | null, fallback: string): AdminState {
  const m = e?.message ?? "";
  if (e?.code === "23505") return { error: "Kategorie se stejným slugem už pod tímto rodičem existuje – zvolte jiný slug." };
  return { error: /^[a-zěščřžýáíéůúťďň]/i.test(m) && m.length < 160 && !/violates|column|relation|syntax/.test(m) ? m.charAt(0).toUpperCase() + m.slice(1) + (m.endsWith(".") ? "" : ".") : fallback };
}

function refresh(path?: string) {
  revalidatePath("/ssh/katalog", "layout");
  revalidatePath("/obory", "layout");
  revalidatePath("/sitemap.xml");
  if (path) revalidatePath(`/obory/${path}`);
}

const str = (f: FormData, k: string) => (f.has(k) ? String(f.get(k) ?? "").trim() : undefined);

/** Hodnoty kategorie z formuláře (prázdné pole = beze změny jen u slugu; texty se vyprázdní na null). */
function fromForm(f: FormData) {
  const v: Record<string, unknown> = {};
  for (const k of ["name", "slug", "description", "icon", "image_url", "seo_title", "seo_description"]) { const x = str(f, k); if (x !== undefined) v[k] = x; }
  const parent = str(f, "parent_id"); if (parent !== undefined) v.parent_id = parent || null;
  const legacy = str(f, "legacy_category"); if (legacy !== undefined) v.legacy_category = legacy || null;
  const sort = str(f, "sort_order"); if (sort) v.sort_order = Number(sort);
  if (f.has("flags")) { v.is_active = f.get("is_active") === "on"; v.is_featured = f.get("is_featured") === "on"; }
  return v;
}

export async function createCategory(_: AdminState, f: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const parsed = categoryInput({ ...fromForm(f), is_active: f.get("is_active") === "on" || !f.has("flags") }, true);
  if ("error" in parsed) return { error: parsed.error };
  const { data, error } = await supabase.from("categories").insert(parsed.value).select("id, path").single();
  if (error) return fail(error, "Kategorii se nepodařilo vytvořit.");
  refresh(data.path);
  redirect(`/ssh/katalog/${data.id}?nova=1`);
}

export async function updateCategory(_: AdminState, f: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const id = String(f.get("id") ?? "");
  if (!ID.test(id)) return { error: "Neplatné ID." };
  const parsed = categoryInput(fromForm(f), false);
  if ("error" in parsed) return { error: parsed.error };
  const { data, error } = await supabase.from("categories").update(parsed.value).eq("id", id).select("path").maybeSingle();
  if (error) return fail(error, "Změny se nepodařilo uložit.");
  if (!data) return { error: "Kategorie neexistuje." };
  refresh(data.path);
  return { ok: true, message: "Uloženo. Adresa: /obory/" + data.path };
}

/** Přesun ve stromu (přetažením): nový rodič nebo kořen. Cyklus a hloubku hlídá databáze. */
export async function moveCategory(id: string, parent: string | null): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!ID.test(id) || (parent !== null && !ID.test(parent))) return { error: "Neplatné ID." };
  if (id === parent) return { error: "Kategorii nejde přesunout pod sebe samu." };
  const { data, error } = await supabase.from("categories").update({ parent_id: parent }).eq("id", id).select("path").maybeSingle();
  if (error) return fail(error, "Přesun se nepodařil.");
  if (!data) return { error: "Kategorie neexistuje." };
  refresh(data.path);
  return { ok: true, message: `Přesunuto: /obory/${data.path}` };
}

/**
 * Pořadí přetažením: položku dá před `before` (nebo na konec) pod rodiče `parent` a sourozence přečísluje po 10.
 * Když se mění rodič, jde o přesun (stará adresa se přesměruje).
 */
export async function reorderCategory(id: string, parent: string | null, before: string | null): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!ID.test(id) || (parent !== null && !ID.test(parent)) || (before !== null && !ID.test(before))) return { error: "Neplatné ID." };
  if (id === before) return { ok: true, message: "Beze změny." };
  const { data: cur } = await supabase.from("categories").select("parent_id").eq("id", id).maybeSingle();
  if (!cur) return { error: "Kategorie neexistuje." };
  if (cur.parent_id !== parent) {
    const { error } = await supabase.from("categories").update({ parent_id: parent }).eq("id", id);
    if (error) return fail(error, "Přesun se nepodařil.");
  }
  const sib = supabase.from("categories").select("id, sort_order, name");
  const { data: list, error: e2 } = await (parent ? sib.eq("parent_id", parent) : sib.is("parent_id", null)).order("sort_order").order("name");
  if (e2 || !list) return { error: "Pořadí se nepodařilo načíst." };
  const order = list.map((x) => x.id as string).filter((x) => x !== id);
  const at = before ? order.indexOf(before) : -1;
  order.splice(at >= 0 ? at : order.length, 0, id);
  const old = new Map(list.map((x) => [x.id as string, x.sort_order as number]));
  for (const [i, cid] of order.entries()) {
    if (old.get(cid) === (i + 1) * 10) continue;
    const { error } = await supabase.from("categories").update({ sort_order: (i + 1) * 10 }).eq("id", cid);
    if (error) return fail(error, "Pořadí se nepodařilo uložit.");
  }
  const { data } = await supabase.from("categories").select("path").eq("id", id).maybeSingle();
  refresh(data?.path);
  return { ok: true, message: "Pořadí uloženo." };
}

/** Rychlé přepnutí ve stromu: aktivní / doporučená. */
export async function toggleCategory(id: string, field: "is_active" | "is_featured", value: boolean): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  if (!ID.test(id) || !["is_active", "is_featured"].includes(field)) return { error: "Neplatné údaje." };
  const { data, error } = await supabase.from("categories").update({ [field]: value }).eq("id", id).select("path, name").maybeSingle();
  if (error) return fail(error, "Změnu se nepodařilo uložit.");
  if (!data) return { error: "Kategorie neexistuje." };
  refresh(data.path);
  const what = field === "is_active" ? (value ? "aktivována" : "deaktivována (zmizí z webu i našeptávače)") : (value ? "označena jako doporučená" : "už není doporučená");
  return { ok: true, message: `„${data.name}“ ${what}.` };
}

export async function deleteCategory(_: AdminState, f: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const id = String(f.get("id") ?? "");
  if (!ID.test(id)) return { error: "Neplatné ID." };
  const { data, error } = await supabase.from("categories").delete().eq("id", id).select("id");
  if (error) return fail(error, "Kategorii nejde smazat – deaktivujte ji.");
  if (!data?.length) return { error: "Kategorie neexistuje." };
  refresh();
  redirect("/ssh/katalog?smazano=1");
}

const lines = (v: FormDataEntryValue | null) =>
  [...new Set(String(v ?? "").split(/[\n;]/).map((x) => x.trim().replace(/\s+/g, " ")).filter((x) => x.length >= 2 && x.length <= 180))];

/** Synonyma a klíčová slova: jeden výraz na řádek; uložení nahradí dosavadní seznam. */
export async function saveTerms(_: AdminState, f: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const id = String(f.get("id") ?? "");
  if (!ID.test(id)) return { error: "Neplatné ID." };
  const syn = lines(f.get("synonyms"));
  const kw = lines(f.get("keywords"));
  if (syn.length > 300 || kw.length > 300) return { error: "Nejvýše 300 výrazů v každém seznamu." };
  for (const [table, col, list] of [["category_synonyms", "synonym", syn], ["category_keywords", "keyword", kw]] as const) {
    const { data: cur, error } = await supabase.from(table).select(`id, ${col}`).eq("category_id", id);
    if (error) return fail(error, "Výrazy se nepodařilo načíst.");
    const have = (cur ?? []) as unknown as ({ id: string } & Record<string, string>)[];
    const del = have.filter((r) => !list.includes(r[col]!)).map((r) => r.id);
    const add = list.filter((x) => !have.some((r) => r[col] === x)).map((x) => ({ category_id: id, [col]: x }));
    if (del.length) { const r = await supabase.from(table).delete().in("id", del); if (r.error) return fail(r.error, "Výrazy se nepodařilo uložit."); }
    if (add.length) { const r = await supabase.from(table).insert(add); if (r.error) return fail(r.error, "Výrazy se nepodařilo uložit."); }
  }
  refresh();
  return { ok: true, message: `Uloženo: ${syn.length} synonym, ${kw.length} klíčových slov.` };
}

const fieldSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, "Klíč: malá písmena, číslice a podtržítko, začíná písmenem."),
  label: z.string().trim().min(2, "Vyplňte popisek.").max(150),
  type: z.enum(["text", "number", "select", "multiselect", "date", "textarea", "file"]),
  placeholder: z.string().trim().max(150).nullable(),
  help: z.string().trim().max(500).nullable(),
  required: z.boolean(), repeatable: z.boolean(), is_active: z.boolean(),
  sort_order: z.number().int().min(-10000).max(10000),
  options: z.array(z.string().trim().min(1).max(100)).max(50),
  validation: z.object({ min: z.number().optional(), max: z.number().optional(), maxLength: z.number().int().min(1).max(5000).optional(), pattern: z.string().max(200).optional() }),
  show_if: z.object({ key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), equals: z.array(z.string()).min(1) }).nullable(),
});

/** Pole formuláře služby: přidání nebo úprava (podle klíče v rámci kategorie). */
export async function saveField(_: AdminState, f: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const category = String(f.get("category_id") ?? "");
  const fieldId = String(f.get("field_id") ?? "");
  if (!ID.test(category) || (fieldId && !ID.test(fieldId))) return { error: "Neplatné ID." };
  const num = (k: string) => { const v = String(f.get(k) ?? "").trim().replace(",", "."); return v === "" ? undefined : Number(v); };
  const showKey = String(f.get("show_key") ?? "").trim();
  const raw = {
    key: String(f.get("key") ?? "").trim(), label: String(f.get("label") ?? ""), type: String(f.get("type") ?? ""),
    placeholder: String(f.get("placeholder") ?? "").trim() || null, help: String(f.get("help") ?? "").trim() || null,
    required: f.get("required") === "on", repeatable: f.get("repeatable") === "on", is_active: f.get("is_active") !== null ? f.get("is_active") === "on" : true,
    sort_order: Number(f.get("sort_order") || 0),
    options: String(f.get("options") ?? "").split("\n").map((x) => x.trim()).filter(Boolean),
    validation: Object.fromEntries(Object.entries({ min: num("min"), max: num("max"), maxLength: num("maxLength") }).filter(([, v]) => v !== undefined && Number.isFinite(v))),
    show_if: showKey ? { key: showKey, equals: String(f.get("show_equals") ?? "").split("\n").map((x) => x.trim()).filter(Boolean) } : null,
  };
  const p = fieldSchema.safeParse(raw);
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Neplatné pole." };
  if ((p.data.type === "select" || p.data.type === "multiselect") && p.data.options.length === 0) return { error: "Výběr potřebuje aspoň jednu možnost (jedna na řádek)." };
  const row = { ...p.data, category_id: category, options: p.data.type === "select" || p.data.type === "multiselect" ? p.data.options : [] };
  const { error } = fieldId
    ? await supabase.from("category_form_fields").update(row).eq("id", fieldId)
    : await supabase.from("category_form_fields").insert(row);
  if (error) return error.code === "23505" ? { error: "Pole s tímto klíčem už v kategorii je." } : fail(error, "Pole se nepodařilo uložit.");
  refresh();
  return { ok: true, message: fieldId ? "Pole uloženo." : "Pole přidáno." };
}

export async function deleteField(_: AdminState, f: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const id = String(f.get("field_id") ?? "");
  if (!ID.test(id)) return { error: "Neplatné ID." };
  const { error } = await supabase.from("category_form_fields").delete().eq("id", id);
  if (error) return fail(error, "Pole se nepodařilo smazat.");
  refresh();
  return { ok: true, message: "Pole smazáno." };
}

export type ImportResult = {
  error?: string;
  ok?: boolean; applied?: boolean; new?: number; updated?: number;
  errors?: { row: number; error: string }[];
  preview?: { row: number; path: string; name: string; action: "nová" | "úprava" }[];
};

/** Import CSV/JSON: nejdřív náhled (apply = false), pak uložení. Ověřuje databáze (admin_catalog_import). */
export async function importCatalog(rows: ImportRow[], apply: boolean): Promise<ImportResult> {
  const { supabase } = await requireAdmin();
  if (!Array.isArray(rows) || rows.length === 0) return { error: "Soubor neobsahuje žádné kategorie." };
  if (rows.length > 5000) return { error: "Najednou nejvýše 5000 řádků." };
  const { data, error } = await supabase.rpc("admin_catalog_import", { p_rows: rows, p_apply: apply });
  if (error) return { error: fail(error, "Import se nepodařil.").error };
  if (apply) refresh();
  return data as ImportResult;
}
