import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { CatalogTreeAdmin, type AdminNode } from "./CatalogTreeAdmin";

export const metadata: Metadata = { title: { absolute: "Katalog oborů · Administrace iRemeslo" } };

type Stats = Record<string, { providers: number; inquiries: number; fields: number; synonyms: number }>;

/** Katalog oborů a služeb: strom (přesun přetažením), počty, odkazy na úpravu, import/export a historii. */
export default async function AdminCatalog({ searchParams }: PageProps<"/ssh/katalog">) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const [{ data: cats, error }, { data: stats }] = await Promise.all([
    supabase.from("categories").select("id, parent_id, name, slug, path, level, type, sort_order, is_active, is_featured").order("level").order("sort_order").order("name").limit(10000),
    supabase.rpc("admin_catalog_stats"),
  ]);
  if (error) throw new Error("Katalog se nepodařilo načíst.");
  const st = (stats ?? {}) as Stats;
  const nodes: AdminNode[] = (cats ?? []).map((c) => ({ ...c, ...(st[c.id] ?? { providers: 0, inquiries: 0, fields: 0, synonyms: 0 }) })) as AdminNode[];
  const active = nodes.filter((n) => n.is_active).length;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-extrabold">Katalog oborů a služeb</h1>
          <p className="text-[14px] text-muted">
            {nodes.filter((n) => n.level === 1).length} hlavních oborů, {nodes.length} položek ({active} aktivních).
            Stránky /obory/…, našeptávač v poptávce a párování s firmami se řídí tímto stromem.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/ssh/katalog/nova" className="btn-primary min-h-10">Přidat hlavní kategorii</Link>
          <Link href="/ssh/katalog/nova?typ=pod" className="btn-ghost min-h-10">Přidat podkategorii nebo službu</Link>
          <Link href="/ssh/katalog/formulare" className="btn-ghost min-h-10">Formuláře a synonyma</Link>
          <Link href="/ssh/katalog/import" className="btn-ghost min-h-10">Import</Link>
          <a href="/ssh/katalog/export?format=json" className="btn-ghost min-h-10" download>Export JSON</a>
          <a href="/ssh/katalog/export?format=csv" className="btn-ghost min-h-10" download>Export CSV</a>
          <Link href="/ssh/katalog/historie" className="btn-ghost min-h-10">Historie změn</Link>
        </div>
      </div>
      {sp.smazano === "1" && <p className="rounded-xl bg-ok-soft px-4 py-2 text-[14px] text-ok" role="status">Kategorie smazána.</p>}
      <CatalogTreeAdmin nodes={nodes} initialQuery={q} />
    </div>
  );
}
