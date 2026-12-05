import "server-only";
import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";
import type { PublicInquiry } from "@/lib/inquiries";
import type { CatalogHit, CatalogNode, FormField, Suggestion, TreeNode } from "./index";

/** Veřejné čtení katalogu bez přihlášení (stránky /obory, API, mapa webu). */
function db() {
  return createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
}

export async function catalogTree(): Promise<TreeNode[]> {
  const { data } = await db().rpc("catalog_tree");
  return (data ?? []) as TreeNode[];
}

/** Detail podle cesty; `{ redirect }` u staré adresy (po přejmenování nebo přesunu), null když neexistuje. */
export const catalogNode = cache(async (path: string): Promise<CatalogNode | { redirect: string } | null> => {
  if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(path) || path.length > 600) return null;
  const { data } = await db().rpc("catalog_node", { p_path: path });
  return (data ?? null) as CatalogNode | { redirect: string } | null;
});

export async function catalogSearch(q: string, limit = 10): Promise<CatalogHit[]> {
  const { data } = await db().rpc("search_categories", { q: q.slice(0, 100), lim: limit });
  return (data ?? []) as CatalogHit[];
}

export async function categoryForm(id: string): Promise<FormField[]> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return [];
  const { data } = await db().rpc("category_form", { p_category: id });
  return (data ?? []) as FormField[];
}

export async function classify(text: string): Promise<Suggestion[]> {
  const { data } = await db().rpc("classify_text", { t: text.slice(0, 4000), lim: 3 });
  return (data ?? []) as Suggestion[];
}

/**
 * Stránka kategorie stojí za indexaci, jen když má obsah: vlastní popis (aspoň 150 znaků), nebo podkategorie,
 * dodavatele či otevřené poptávky. Ostatní („tenké“) stránky mají noindex a nejsou v mapě webu.
 */
export function indexable(n: Pick<CatalogNode, "description" | "children" | "providers" | "open_inquiries">): boolean {
  return (n.description?.length ?? 0) >= 150 || n.children.length >= 3 || n.providers > 0 || n.open_inquiries > 0;
}

/** Kategorie katalogu pro pevný obor poptávky (?obor=malovani → „Malíři a natěrači“). */
export async function categoryForLegacy(legacy: string): Promise<{ id: string; name: string; path: string } | null> {
  if (!/^[a-z]{2,20}$/.test(legacy)) return null;
  const { data } = await db().from("categories").select("id, name, path, level, sort_order").eq("legacy_category", legacy)
    .eq("is_active", true).order("level").order("sort_order").limit(1);
  const c = (data ?? [])[0] as { id: string; name: string; path: string } | undefined;
  return c ? { id: c.id, name: c.name, path: c.path } : null;
}

export async function categoryByPath(path: string): Promise<{ id: string; name: string; path: string } | null> {
  if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(path)) return null;
  const { data } = await db().from("categories").select("id, name, path").eq("path", path).eq("is_active", true).maybeSingle();
  return (data ?? null) as { id: string; name: string; path: string } | null;
}

/** Otevřené poptávky v kategorii a podkategoriích (karty na stránce /obory/…). */
export async function catalogInquiries(path: string, limit = 6): Promise<PublicInquiry[]> {
  const { data } = await db().rpc("catalog_inquiries", { p_path: path, p_limit: limit });
  return (data ?? []) as PublicInquiry[];
}

/** Indexovatelné stránky katalogu pro mapu webu. */
export async function catalogSitemap(): Promise<{ path: string; updated_at: string; level: number }[]> {
  const { data } = await db().rpc("catalog_sitemap");
  return (data ?? []) as { path: string; updated_at: string; level: number }[];
}
