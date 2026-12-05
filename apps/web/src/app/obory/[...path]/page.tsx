import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { InquiryCard } from "@/components/InquiryCard";
import { catalogInquiries, catalogNode, indexable } from "@/lib/catalog/server";
import { TYPE_LABEL, catalogHref, type CatalogNode } from "@/lib/catalog";
import { SITE_URL } from "@/lib/site";
import { CatalogSearch } from "../CatalogSearch";

export const revalidate = 300;

async function load(params: Promise<{ path: string[] }>): Promise<CatalogNode> {
  const { path } = await params;
  const p = path.map((x) => decodeURIComponent(x)).join("/");
  const n = await catalogNode(p);
  if (!n) notFound();
  if ("redirect" in n) permanentRedirect(catalogHref(n.redirect)); // stará adresa po přejmenování nebo přesunu
  return n;
}

const pageTitle = (n: CatalogNode) => n.seo_title || `${n.name} – poptávka zdarma, ověřené firmy`;
const pageDescription = (n: CatalogNode) =>
  n.seo_description || (n.description ? n.description.slice(0, 160) :
    `${n.name}: zadejte poptávku zdarma a bez registrace. Pošleme ji firmám a řemeslníkům, kteří se na ${n.name.toLowerCase()} specializují ve vašem kraji.`);

export async function generateMetadata({ params }: PageProps<"/obory/[...path]">): Promise<Metadata> {
  const n = await load(params);
  return {
    title: { absolute: `${pageTitle(n)} · iRemeslo.cz` },
    description: pageDescription(n),
    alternates: { canonical: catalogHref(n.path) },
    // tenké stránky (bez popisu, podkategorií, firem i poptávek) nechceme v indexu
    robots: indexable(n) ? undefined : { index: false, follow: true },
    openGraph: { title: pageTitle(n), description: pageDescription(n), url: `${SITE_URL}${catalogHref(n.path)}` },
  };
}

/** Stránka oboru / kategorie / služby: drobečky, popis, podkategorie, poptávky, odkaz na zadání poptávky. */
export default async function CatalogPage({ params }: PageProps<"/obory/[...path]">) {
  const n = await load(params);
  const inquiries = n.open_inquiries > 0 ? await catalogInquiries(n.path, 6) : [];
  const url = `${SITE_URL}${catalogHref(n.path)}`;
  const newHref = `/poptavky/nova?sluzba=${encodeURIComponent(n.path)}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "iRemeslo.cz", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Obory a služby", item: `${SITE_URL}/obory` },
        ...n.breadcrumbs.map((b, i) => ({ "@type": "ListItem", position: i + 3, name: b.name, item: `${SITE_URL}${catalogHref(b.path)}` })),
      ] },
      { "@type": "Service", name: n.name, serviceType: n.breadcrumbs[0]?.name ?? n.name, areaServed: { "@type": "Country", name: "Česko" },
        provider: { "@id": `${SITE_URL}/#org` }, url, description: pageDescription(n) },
    ],
  };

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <SiteHeader />
      <header className="bg-ink text-white">
        <div className="mx-auto max-w-5xl px-5 pb-10 pt-6 sm:pt-8">
          <nav aria-label="Drobečková navigace" className="text-[13px] text-white/60" data-testid="drobecky">
            <Link href="/" className="hover:text-white">Úvod</Link> › <Link href="/obory" className="hover:text-white">Obory</Link>
            {n.breadcrumbs.map((b, i) => (
              <span key={b.path}> › {i === n.breadcrumbs.length - 1 ? <span className="text-white/85" aria-current="page">{b.name}</span> : <Link href={catalogHref(b.path)} className="hover:text-white">{b.name}</Link>}</span>
            ))}
          </nav>
          <p className="mt-4 text-[13px] font-semibold uppercase tracking-wide text-accent">{TYPE_LABEL[n.type]}</p>
          <h1 className="mt-1 max-w-3xl font-display text-[32px] font-extrabold leading-[1.1] tracking-tight sm:text-[44px]">{n.name}</h1>
          <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-white/80">
            {n.description || `Potřebujete ${n.name.toLowerCase()}? Zadejte poptávku zdarma – pošleme ji firmám, které se na tuto službu specializují ve vašem kraji.`}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={newHref} className="btn-primary" data-testid="obor-poptat">Zadat poptávku zdarma</Link>
          </div>
          {(n.providers > 0 || n.open_inquiries > 0) && (
            <p className="mt-4 text-[14px] text-white/70">
              {n.providers > 0 && <>{n.providers} {n.providers === 1 ? "firma se specializuje" : n.providers < 5 ? "firmy se specializují" : "firem se specializuje"} na tento obor. </>}
              {n.open_inquiries > 0 && <>{n.open_inquiries} {n.open_inquiries === 1 ? "otevřená poptávka" : n.open_inquiries < 5 ? "otevřené poptávky" : "otevřených poptávek"}.</>}
            </p>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-10 px-5 py-10">
        {n.children.length > 0 && (
          <section aria-labelledby="podobory">
            <h2 id="podobory" className="font-display text-[22px] font-extrabold">{n.level === 1 ? "Kategorie" : "Konkrétní služby"}</h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="podkategorie">
              {n.children.map((c) => (
                <li key={c.id}>
                  <Link href={catalogHref(c.path)} className="card block h-full p-4 hover:border-ink/30">
                    <span className="block font-semibold">{c.name}</span>
                    {c.description && <span className="mt-1 block text-[13px] text-muted">{c.description.slice(0, 110)}{c.description.length > 110 ? "…" : ""}</span>}
                    {c.children > 0 && <span className="mt-1 block text-[12px] text-muted">{c.children} {c.children < 5 ? "služby" : "služeb"}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {inquiries.length > 0 && (
          <section aria-labelledby="poptavky">
            <h2 id="poptavky" className="font-display text-[22px] font-extrabold">Aktuální poptávky</h2>
            <div className="mt-3 grid gap-3 md:grid-cols-2">{inquiries.map((q) => <InquiryCard key={q.id} q={q} />)}</div>
          </section>
        )}

        <section className="card grid gap-4 p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-6" aria-labelledby="jak">
          <div>
            <h2 id="jak" className="font-display text-[20px] font-extrabold">Jak to funguje</h2>
            <p className="mt-1 text-[15px] text-muted">
              Popíšete, co potřebujete, a kolik zhruba chcete zaplatit. Poptávku pošleme jen firmám se specializací „{n.name}“ nebo příbuznou
              v kraji, kde se práce dělá. Ozvou se vám firmy s IČO ověřeným v ARES – vy si vyberete.
            </p>
          </div>
          <Link href={newHref} className="btn-primary">Zadat poptávku</Link>
        </section>

        {n.synonyms.length > 0 && (
          <section aria-labelledby="hledate">
            <h2 id="hledate" className="font-display text-[18px] font-bold">Lidé hledají také</h2>
            <p className="mt-2 text-[14px] text-muted">{n.synonyms.slice(0, 30).join(" · ")}</p>
          </section>
        )}

        {(n.siblings.length > 0 || n.professions.length > 0) && (
          <section aria-labelledby="souvisejici" className="grid gap-6 sm:grid-cols-2">
            {n.siblings.length > 0 && (
              <div>
                <h2 id="souvisejici" className="font-display text-[18px] font-bold">Související obory</h2>
                <ul className="mt-2 flex flex-wrap gap-2 text-[14px]">
                  {n.siblings.slice(0, 20).map((s) => <li key={s.path}><Link href={catalogHref(s.path)} className="inline-flex min-h-9 items-center rounded-full bg-paper px-3 hover:bg-line">{s.name}</Link></li>)}
                </ul>
              </div>
            )}
            {n.professions.length > 0 && (
              <div>
                <h2 className="font-display text-[18px] font-bold">Řemeslníci</h2>
                <ul className="mt-2 flex flex-wrap gap-2 text-[14px]">
                  {n.professions.map((p) => <li key={p.slug}><Link href={`/remeslnici/${p.slug}`} className="inline-flex min-h-9 items-center rounded-full bg-paper px-3 hover:bg-line">{p.name}</Link></li>)}
                </ul>
              </div>
            )}
          </section>
        )}

        <section aria-labelledby="jina"><h2 id="jina" className="font-display text-[18px] font-bold">Hledáte něco jiného?</h2><div className="mt-2 max-w-xl"><CatalogSearch /></div></section>
      </div>
      <SiteFooter />
    </main>
  );
}
