import { z } from "zod";
import type { FieldType } from "./index";

/** Úprava kategorie v administraci / API. Při vytváření jsou povinné název (a slug se odvodí, pokud chybí). */
const categorySchema = z.object({
  parent_id: z.string().regex(/^[0-9a-f-]{36}$/).nullable().optional(),
  name: z.string().trim().min(2, "Název musí mít aspoň 2 znaky.").max(150, "Název může mít nejvýše 150 znaků.").optional(),
  slug: z.string().trim().max(80).regex(/^([a-z0-9]+(-[a-z0-9]+)*)?$/, "Slug smí obsahovat jen malá písmena bez diakritiky, číslice a pomlčky.").optional(),
  description: z.string().max(5000).nullable().optional(),
  icon: z.string().max(100).nullable().optional(),
  image_url: z.string().max(1000).regex(/^(https:\/\/.+)?$/, "Obrázek musí mít adresu https://").nullable().optional(),
  sort_order: z.number().int().min(-100000).max(100000).optional(),
  is_active: z.boolean().optional(),
  is_featured: z.boolean().optional(),
  seo_title: z.string().max(255).nullable().optional(),
  seo_description: z.string().max(500).nullable().optional(),
  legacy_category: z.string().regex(/^[a-z]{2,20}$/).nullable().optional(),
}).strict();

export type CategoryInput = z.infer<typeof categorySchema>;

export function categoryInput(body: unknown, create: boolean): { value: CategoryInput } | { error: string } {
  const p = categorySchema.safeParse(body);
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Neplatné údaje." };
  const v = { ...p.data };
  for (const k of ["description", "icon", "image_url", "seo_title", "seo_description"] as const) if (v[k] === "") v[k] = null;
  if (v.slug === "") delete v.slug;
  if (create && !v.name) return { error: "Vyplňte název." };
  if (!create && Object.keys(v).length === 0) return { error: "Nic ke změně." };
  return { value: v };
}

export const FIELD_TYPES: [FieldType, string][] = [
  ["text", "Krátký text"], ["textarea", "Delší text"], ["number", "Číslo"], ["select", "Výběr jedné možnosti"],
  ["multiselect", "Výběr více možností"], ["date", "Datum"], ["file", "Fotky / soubory"],
];

/** Řádek importu (CSV/JSON) – stejný formát jako export a db/catalog/katalog.json. */
export type ImportRow = {
  path: string; name: string; description?: string | null; sort_order?: number; is_active?: boolean; is_featured?: boolean;
  icon?: string | null; seo_title?: string | null; seo_description?: string | null; legacy_category?: string | null;
  synonyms?: string[]; keywords?: string[]; fields?: unknown[];
};

/** CSV → řádky importu. Sloupce: path;name;description;sort_order;is_active;synonyms;keywords (synonyma oddělená „|“). */
export function parseCatalogCsv(text: string): ImportRow[] {
  const rows = parseCsv(text.replace(/^﻿/, ""));
  if (rows.length === 0) return [];
  const head = rows[0]!.map((h) => h.trim().toLowerCase());
  const col = (r: string[], name: string) => { const i = head.indexOf(name); return i >= 0 ? (r[i] ?? "").trim() : undefined; };
  return rows.slice(1).filter((r) => r.some((c) => c.trim())).map((r) => {
    const row: ImportRow = { path: col(r, "path") ?? "", name: col(r, "name") ?? "" };
    const d = col(r, "description"); if (d !== undefined) row.description = d || null;
    const s = col(r, "sort_order"); if (s) row.sort_order = Number(s);
    const a = col(r, "is_active"); if (a) row.is_active = !/^(0|false|ne|no)$/i.test(a);
    const f = col(r, "is_featured"); if (f) row.is_featured = /^(1|true|ano|yes)$/i.test(f);
    const syn = col(r, "synonyms"); if (syn !== undefined) row.synonyms = syn.split("|").map((x) => x.trim()).filter(Boolean);
    const kw = col(r, "keywords"); if (kw !== undefined) row.keywords = kw.split("|").map((x) => x.trim()).filter(Boolean);
    for (const k of ["seo_title", "seo_description", "icon", "legacy_category"] as const) { const v = col(r, k); if (v !== undefined) row[k] = v || null; }
    return row;
  });
}

/** Katalog → CSV (bez polí formulářů; ty přenáší JSON). Oddělovač středník kvůli Excelu v češtině. */
export function catalogToCsv(rows: ImportRow[]): string {
  const cols = ["path", "name", "description", "sort_order", "is_active", "is_featured", "synonyms", "keywords", "seo_title", "seo_description", "icon", "legacy_category"] as const;
  const cell = (v: unknown) => {
    const s = Array.isArray(v) ? v.join("|") : v == null ? "" : String(v);
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [cols.join(";"), ...rows.map((r) => cols.map((c) => cell((r as Record<string, unknown>)[c])).join(";"))].join("\r\n") + "\r\n";
}

/** Jednoduchý CSV parser (uvozovky, středník i čárka podle hlavičky). */
function parseCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const out: string[][] = [];
  let row: string[] = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cur); out.push(row); row = []; cur = "";
    } else cur += ch;
  }
  if (cur || row.length) { row.push(cur); out.push(row); }
  return out;
}
