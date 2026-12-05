import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { ImportForm } from "./ImportForm";

export const metadata: Metadata = { title: { absolute: "Import katalogu · Administrace iRemeslo" } };

export default async function CatalogImport() {
  await requireAdmin();
  return (
    <div className="max-w-4xl space-y-4">
      <Link href="/ssh/katalog" className="text-[14px] text-muted hover:text-ink">← Katalog</Link>
      <h1 className="font-display text-[26px] font-extrabold">Import katalogu</h1>
      <p className="text-[14px] text-muted">
        Soubor CSV (oddělovač středník, sloupce <code>path;name;description;sort_order;is_active;synonyms;keywords</code>, synonyma oddělená „|“)
        nebo JSON ve formátu exportu (včetně polí formulářů). Řádky se párují podle cesty – existující se upraví, nové přidají.
        Nic se nemaže. Před uložením uvidíte náhled a chyby.
      </p>
      <ImportForm />
    </div>
  );
}
