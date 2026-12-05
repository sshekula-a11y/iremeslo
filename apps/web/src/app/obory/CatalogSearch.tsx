"use client";

import { useRouter } from "next/navigation";
import { ServicePicker } from "@/components/catalog/ServicePicker";
import { catalogHref } from "@/lib/catalog";

/** Hledání služby na stránkách katalogu – výběr otevře stránku oboru. */
export function CatalogSearch() {
  const router = useRouter();
  return (
    <div className="rounded-2xl bg-white p-3 text-ink">
      <label className="label" htmlFor="obory-hledat">Co potřebujete?</label>
      <ServicePicker id="obory-hledat" value={null} onPick={(c) => { if (c) router.push(catalogHref(c.path)); }} />
    </div>
  );
}
