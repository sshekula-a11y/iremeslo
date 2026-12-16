import { catalogIcon } from "@/lib/catalog-icons";
import type { Metadata } from "next";
import Link from "next/link";
import { AddFirmCta } from "@/components/AddFirmCta";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { catalogTree } from "@/lib/catalog/server";
import { catalogHref, childrenOf } from "@/lib/catalog";
import { SITE_URL } from "@/lib/site";
import { CatalogSearch } from "./CatalogSearch";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Obory a služby – najděte firmu nebo řemeslníka",
  description: "Katalog oborů a služeb: od autoservisu a opravy převodovek přes stavbu, úklid a elektro až po IT a reklamu. Vyberte službu a zadejte poptávku zdarma.",
  alternates: { canonical: "/obory" },
};

/** Přehled katalogu: hlavní obory a jejich kategorie, hledání služby. */
export default async function CatalogIndex() {
  const tree = await catalogTree();
  const roots = childrenOf(tree, null);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "iRemeslo.cz", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Obory a služby", item: `${SITE_URL}/obory` },
    ],
  };
  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <SiteHeader />
      <header className="bg-ink text-white">
        <div className="mx-auto max-w-5xl px-5 pb-10 pt-6 sm:pt-8">
          <nav aria-label="Drobečková navigace" className="text-[13px] text-white/60">
            <Link href="/" className="hover:text-white">Úvod</Link> › <span className="text-white/85">Obory a služby</span>
          </nav>
          <h1 className="mt-4 font-display text-[32px] font-extrabold leading-[1.1] tracking-tight sm:text-[44px]">Obory a služby</h1>
          <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-white/80">
            Napište, co potřebujete – najdeme správný obor a poptávku pošleme firmám, které se na danou službu specializují ve vašem kraji.
          </p>
          <div className="mt-6 max-w-xl"><CatalogSearch /></div>
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-5 py-10">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="obory-seznam">
          {roots.map((r) => {
            const kids = childrenOf(tree, r.id);
            return (
              <li key={r.id} className="card p-5">
                <h2 className="font-display text-[19px] font-bold"><Link href={catalogHref(r.path)} className="hover:underline">{catalogIcon(r.icon) ? <span aria-hidden="true">{catalogIcon(r.icon)} </span> : null}{r.name}</Link></h2>
                <ul className="mt-2 space-y-1 text-[14px]">
                  {kids.slice(0, 6).map((k) => <li key={k.id}><Link href={catalogHref(k.path)} className="text-ink/80 hover:text-ink hover:underline">{k.name}</Link></li>)}
                  {kids.length > 6 && <li><Link href={catalogHref(r.path)} className="font-semibold text-accent-ink hover:underline">a dalších {kids.length - 6} →</Link></li>}
                </ul>
              </li>
            );
          })}
        </ul>
        <AddFirmCta className="mt-8" title="Děláte některý z těchto oborů? Přidejte firmu zdarma" />
      </div>
      <SiteFooter />
    </main>
  );
}
