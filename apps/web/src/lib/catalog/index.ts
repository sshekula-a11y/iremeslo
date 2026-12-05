/**
 * Katalog oborů a služeb – sdílené typy a čisté funkce (prohlížeč i server).
 * Samostatný modul: data žijí v databázi (tabulky categories…, migrace 073), nové obory a služby přidává
 * provozovatel v /ssh/katalog bez úprav kódu. Zbytek webu katalog používá jen přes tento modul.
 */

export type CatalogType = "industry" | "category" | "subcategory" | "service";

export type CatalogHit = {
  id: string; name: string; path: string; breadcrumb: string; level: number; type: CatalogType; score: number; matched: string | null;
};

export type TreeNode = {
  id: string; parent_id: string | null; name: string; slug: string; path: string; level: number; type: CatalogType;
  icon: string | null; featured: boolean; sort: number;
};

export type FieldType = "text" | "number" | "select" | "multiselect" | "date" | "textarea" | "file";

export type FormField = {
  key: string; label: string; type: FieldType; placeholder: string | null; help: string | null; required: boolean;
  options: string[]; validation: { min?: number; max?: number; maxLength?: number; pattern?: string };
  show_if: { key: string; equals: string[] } | null; repeatable: boolean;
};

export type Suggestion = { id: string; name: string; path: string; breadcrumb: string; score: number; confidence: number };

export type CatalogNode = {
  id: string; name: string; slug: string; path: string; level: number; type: CatalogType; description: string | null;
  icon: string | null; image_url: string | null; seo_title: string | null; seo_description: string | null; updated_at: string;
  breadcrumbs: { name: string; path: string }[];
  children: { id: string; name: string; path: string; description: string | null; children: number }[];
  siblings: { name: string; path: string }[];
  synonyms: string[];
  professions: { slug: string; name: string }[];
  providers: number;
  open_inquiries: number;
};

export type Specialization = { category_id: string; name: string; path: string; breadcrumb: string; regions: string[]; active: boolean; legacy?: string };

export const TYPE_LABEL: Record<CatalogType, string> = {
  industry: "Hlavní obor", category: "Kategorie", subcategory: "Podkategorie", service: "Služba",
};

export const MAX_SPECIALIZATIONS = 30;
export const MAX_EXTRA_CATEGORIES = 3;

/** Adresa veřejné stránky kategorie. */
export const catalogHref = (path: string) => `/obory/${path}`;

/** Je pole vidět při daných odpovědích (podmíněná pole „zobrazit jen když…“)? */
export function fieldVisible(f: FormField, answers: Record<string, unknown>): boolean {
  if (!f.show_if) return true;
  const v = answers[f.show_if.key];
  if (typeof v === "string") return f.show_if.equals.includes(v);
  if (Array.isArray(v)) return v.some((x) => typeof x === "string" && f.show_if!.equals.includes(x));
  return false;
}

/** Název formulářového pole odpovědi (prefix, ať se nepletou s pevnými poli poptávky). */
export const answerName = (key: string) => `a_${key}`;

/**
 * Odpovědi dynamického formuláře z FormData: jen známá a viditelná pole (soubory se nahrávají jako fotky poptávky).
 * Opakovatelná pole a výběr více možností jsou seznamy. Databáze vše kontroluje znovu (app.validate_form_answers).
 */
export function collectAnswers(form: FormData, fields: FormField[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    if (f.type === "file") continue;
    const all = form.getAll(answerName(f.key)).map((v) => String(v).trim()).filter(Boolean);
    if (f.type === "multiselect" || f.repeatable) { if (all.length) out[f.key] = all; }
    else if (all[0]) out[f.key] = all[0];
  }
  for (const f of fields) if (!fieldVisible(f, out)) delete out[f.key];
  return out;
}

/** Chybějící povinná pole (pro okamžitou kontrolu v prohlížeči). */
export function missingRequired(fields: FormField[], answers: Record<string, unknown>, hasFiles: boolean): FormField | null {
  for (const f of fields) {
    if (!f.required || !fieldVisible(f, answers)) continue;
    if (f.type === "file") { if (!hasFiles) return f; continue; }
    const v = answers[f.key];
    if (v === undefined || v === "" || (Array.isArray(v) && v.length === 0)) return f;
  }
  return null;
}

/** Strom z ploché tabulky (rodič → děti, seřazené). */
export function childrenOf(tree: TreeNode[], parent: string | null): TreeNode[] {
  return tree.filter((n) => n.parent_id === parent).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, "cs"));
}

/** Čitelná hodnota odpovědi (seznam → „a, b“). */
export function answerText(v: unknown): string {
  if (Array.isArray(v)) return v.map(String).join(", ");
  return v == null ? "" : String(v);
}
