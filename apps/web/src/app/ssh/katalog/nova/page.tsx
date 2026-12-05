import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { ActionForm } from "../../ActionForm";
import { createCategory } from "../actions";
import { CategoryFields } from "../CategoryFields";

export const metadata: Metadata = { title: { absolute: "Nová položka katalogu · Administrace iRemeslo" } };

export default async function NewCategory({ searchParams }: PageProps<"/ssh/katalog/nova">) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("categories").select("id, path, name, level").order("path").limit(10000);
  const parent = typeof sp.rodic === "string" && /^[0-9a-f-]{36}$/.test(sp.rodic) ? sp.rodic : null;
  const sub = sp.typ === "pod" || parent !== null;
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/ssh/katalog" className="text-[14px] text-muted hover:text-ink">← Katalog</Link>
      <h1 className="font-display text-[26px] font-extrabold">{sub ? "Nová podkategorie nebo služba" : "Nová hlavní kategorie"}</h1>
      <p className="text-[14px] text-muted">Úroveň (obor, kategorie, podkategorie, služba) se určí podle umístění ve stromu.</p>
      <ActionForm action={createCategory} submit="Vytvořit" tone="primary" className="card p-4 sm:p-5">
        <CategoryFields parents={(data ?? []) as { id: string; path: string; name: string; level: number }[]} parentId={parent} requireParent={sub} />
      </ActionForm>
    </div>
  );
}
