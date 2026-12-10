import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ServiceSearch } from "@/components/ServiceSearch";
import { DataLayerEvent } from "@/components/DataLayerEvent";
import { catalogNode, categoryByPath } from "@/lib/catalog/server";
import { catalogHref } from "@/lib/catalog";
import { OKRESY } from "@/lib/directory";
import { providerCount, resolvePlace } from "@/lib/places";

export async function generateMetadata({ searchParams }: PageProps<"/hledat">): Promise<Metadata> {
  const sp = await searchParams;
  return {
    title: "Najít řemeslníka",
    description: "Najděte řemeslníka nebo firmu podle služby a obce. Poptávku zadáte zdarma a bez registrace – pošleme ji ověřeným firmám z oboru ve vašem kraji.",
    alternates: { canonical: "/hledat" },
    // výsledky hledání do vyhledávačů nepatří, prázdný formulář ano
    ...(sp.sluzba || sp.misto ? { robots: { index: false, follow: true } } : {}),
  };
}

/** Kraj v 6. pádě: „v Jihomoravském kraji“, „v Praze“, „na Vysočině“. */
const REGION_IN: Record<string, string> = {
  praha: "v Praze", stredocesky: "ve Středočeském kraji", jihocesky: "v Jihočeském kraji", plzensky: "v Plzeňském kraji",
  karlovarsky: "v Karlovarském kraji", ustecky: "v Ústeckém kraji", liberecky: "v Libereckém kraji",
  kralovehradecky: "v Královéhradeckém kraji", pardubicky: "v Pardubickém kraji", vysocina: "na Vysočině",
  jihomoravsky: "v Jihomoravském kraji", olomoucky: "v Olomouckém kraji", zlinsky: "ve Zlínském kraji", moravskoslezsky: "v Moravskoslezském kraji",
};

const firem = (n: number) => (n === 1 ? "ověřená firma" : n < 5 ? "ověřené firmy" : "ověřených firem");

/** Výsledek hledání „služba + místo“: kolik ověřených firem z oboru je v kraji a poptávka s předvyplněním. */
export default async function SearchPage({ searchParams }: PageProps<"/hledat">) {
  const sp = await searchParams;
  const sluzba = typeof sp.sluzba === "string" ? sp.sluzba.slice(0, 200) : "";
  const misto = typeof sp.misto === "string" ? sp.misto.trim().slice(0, 60) : "";
  const cat = sluzba ? await categoryByPath(sluzba) : null;
  const node = cat ? await catalogNode(cat.path) : null;
  const breadcrumb = node && !("redirect" in node) ? node.breadcrumbs.map((b) => b.name).join(" › ") : cat?.name ?? "";
  const place = misto ? await resolvePlace(misto) : null;
  const region = place?.region ?? null;
  const count = cat ? await providerCount(cat.id, region) : 0;
  const okres = place?.okres ? OKRESY.find((o) => o.code === place.okres) : undefined;
  const where = place?.city || place?.zip || "";

  const formQs = new URLSearchParams();
  if (cat) formQs.set("sluzba", cat.path);
  if (place?.city) formQs.set("obec", place.city);
  if (place?.zip) formQs.set("psc", place.zip);
  if (region) formQs.set("kraj", region);
  const formHref = `/poptavky/nova${formQs.size ? `?${formQs}` : ""}`;

  return (
    <main>
      <SiteHeader current="hledat" />
      <header className="bg-ink text-white">
        <div className="mx-auto max-w-4xl px-5 py-8 sm:py-10">
          <h1 className="font-display text-[28px] font-extrabold leading-tight sm:text-[36px]">
            {cat ? <>{cat.name}{where ? <span className="text-accent"> – {where}</span> : null}</> : "Najít řemeslníka"}
          </h1>
          <p className="mt-2 text-white/80">Napište, co potřebujete a kde. Ukážeme, kolik ověřených firem z oboru u nás máte k dispozici, a poptávku jim pošlete zdarma.</p>
          <div className="mt-5">
            <ServiceSearch tone="dark" initialPlace={misto}
              initialService={cat ? { id: cat.id, name: cat.name, path: cat.path, breadcrumb } : null} />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-6 px-5 py-8">
        {sluzba && !cat && (
          <p className="card p-5" data-testid="hledat-nezname">Tuto službu v katalogu nemáme. Vyberte ji prosím ze seznamu v poli „Co potřebujete?“.</p>
        )}

        {cat && (
          <section className="card p-5 sm:p-6" aria-labelledby="vysledek" data-testid={count > 0 ? "hledat-vysledek" : "hledat-prazdne"}>
            {count === 0 && <DataLayerEvent name="search_empty_result" />}
            <h2 id="vysledek" className="font-display text-[20px] font-extrabold">
              {count > 0
                ? <>{count} {firem(count)} {region ? REGION_IN[region] : "na iRemeslo"}</>
                : <>Zatím tu nemáme ověřenou firmu{region ? ` ${REGION_IN[region]}` : null}</>}
            </h2>
            <p className="mt-2 text-muted">
              {count > 0
                ? <>Na obor „{cat.name}“ se specializuje {count} {firem(count)} s IČO ověřeným v ARES. Zadejte poptávku zdarma a bez registrace – pošleme ji jim e-mailem a nabídky porovnáte na jednom místě.</>
                : <>Nevadí – zadejte poptávku zdarma a bez registrace. Zveřejníme ji a pošleme firmám z oboru „{cat.name}“, jakmile se zaregistrují. Nic neplatíte a k ničemu se nezavazujete.</>}
            </p>
            {misto && !region && (
              <p className="mt-2 text-[14px] text-muted" data-testid="hledat-misto-nezname">Obec „{misto}“ jsme nepoznali – kraj vyberete ve formuláři poptávky.</p>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href={formHref} className="btn-primary" data-testid="hledat-poptat">Zadat poptávku zdarma</Link>
              <Link href={catalogHref(cat.path)} className="btn border border-line hover:bg-paper">O oboru {cat.name}</Link>
            </div>
          </section>
        )}

        {okres && (
          <p className="text-[14px] text-muted" data-testid="hledat-adresar">
            Hledáte konkrétní firmu? V <Link href={`/adresar/${okres.slug}`} className="font-semibold text-accent-ink underline">adresáři stavebních firem {okres.locative}</Link> jsou
            firmy a živnostníci z veřejného registru (ARES/ČSÚ) – nejde o řemeslníky registrované na iRemeslo.
          </p>
        )}
      </div>
      <SiteFooter />
    </main>
  );
}
