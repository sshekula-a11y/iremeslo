import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ServiceSearch } from "@/components/ServiceSearch";
import { DataLayerEvent } from "@/components/DataLayerEvent";
import { catalogNode, categoryByPath } from "@/lib/catalog/server";
import { catalogHref } from "@/lib/catalog";
import { OKRESY } from "@/lib/directory";
import { providerCount, resolvePlace, searchProviders } from "@/lib/places";
import { profileImageUrl } from "@/lib/profile";
import { aresHref, registryNaceLabel, searchRegistry } from "@/lib/registry";
import { mapyConfigured, mapyHref, searchMapy } from "@/lib/mapy";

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
  const [count, providers, registry, mapy] = await Promise.all([
    cat ? providerCount(cat.id, region) : Promise.resolve(0),
    cat ? searchProviders(cat.id, region) : Promise.resolve([]),
    cat && place ? searchRegistry(cat.id, place) : Promise.resolve(null),
    cat && place?.city && mapyConfigured() ? searchMapy(cat.name, place.city) : Promise.resolve([]),
  ]);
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
            {providers.length > 0 && (
              <ul className="mt-4 divide-y divide-line border-y border-line" data-testid="hledat-profily">
                {providers.map((f) => (
                  <li key={f.ico} className="py-3" data-testid="hledat-profil">
                    <Link href={`/firma/${f.ico}`} className="group flex items-start gap-3">
                      {f.logo
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={profileImageUrl(f.logo)} alt="" className="size-12 shrink-0 rounded-lg bg-white object-contain p-0.5 ring-1 ring-line" />
                        : <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-lg bg-paper font-display text-[18px] font-extrabold text-ink ring-1 ring-line">{f.name.slice(0, 1)}</span>}
                      <span className="min-w-0">
                        <span className="font-semibold text-ink group-hover:text-accent-ink group-hover:underline">{f.name}</span>
                        <span className="ml-2 whitespace-nowrap rounded-full bg-ok-soft px-2 py-0.5 text-[12px] font-semibold text-ok">✓ ověřená</span>
                        <span className="line-clamp-2 block text-[13px] text-muted">{[f.city, f.about].filter(Boolean).join(" · ")}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {misto && !region && (
              <p className="mt-2 text-[14px] text-muted" data-testid="hledat-misto-nezname">Obec „{misto}“ jsme nepoznali – kraj vyberete ve formuláři poptávky.</p>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href={formHref} className="btn-primary" data-testid="hledat-poptat">Zadat poptávku zdarma</Link>
              <Link href={catalogHref(cat.path)} className="btn border border-line hover:bg-paper">O oboru {cat.name}</Link>
            </div>
          </section>
        )}

        {cat && registry && registry.items.length > 0 && (
          <section className="card p-5 sm:p-6" aria-labelledby="registr" data-testid="hledat-registr">
            <h2 id="registr" className="font-display text-[20px] font-extrabold">
              Další firmy z oboru {registry.local > 0 && place?.city ? <>v obci {place.city}</> : okres ? <>v okrese {okres.name}</> : region ? REGION_IN[region] : null}
            </h2>
            <p className="mt-1 text-[14px] text-muted">
              Z veřejného registru ekonomických subjektů (ČSÚ/ARES) podle převažující činnosti – {registry.total.toLocaleString("cs-CZ")}&nbsp;{registry.total === 1 ? "subjekt" : registry.total < 5 ? "subjekty" : "subjektů"}.
              Nejsou registrované na iRemeslo a jejich práci jsme neověřovali; poptávku jim pošlete sami.
            </p>
            <p className="mt-3 rounded-lg bg-accent-soft px-3 py-2 text-[14px]" data-testid="hledat-prednost">
              <strong>Je tu vaše firma?</strong> Firmy přidané na iRemeslo ukazujeme nahoře, před tímto seznamem z registru.{" "}
              <Link href="/pridat-firmu" className="font-semibold text-accent-ink underline">Přidejte firmu zdarma</Link> – stačí IČO a e-mail.
            </p>
            <ul className="mt-4 divide-y divide-line">
              {registry.items.map((f) => (
                <li key={f.ico} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5" data-testid="registr-firma">
                  <span className="min-w-0">
                    {f.src === "adresar"
                      ? <Link href={`/firma/${f.ico}`} className="font-semibold text-ink hover:text-accent-ink hover:underline">{f.name}</Link>
                      : <span className="font-semibold">{f.name}</span>}
                    <span className="block text-[13px] text-muted">{[f.obec, registryNaceLabel(f.nace)].filter(Boolean).join(" · ")}</span>
                  </span>
                  <a href={aresHref(f.ico)} target="_blank" rel="noopener noreferrer nofollow" className="shrink-0 text-[13px] text-muted underline hover:text-accent-ink">IČO {f.ico}</a>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[12px] text-muted">
              Jste v seznamu a nechcete tu být? Napište na <a href="mailto:info@iremeslo.cz" className="underline">info@iremeslo.cz</a> – záznam skryjeme.
              Řemeslník registrovaný na iRemeslo dostává poptávky přímo e-mailem: <Link href="/prihlaseni?rezim=registrace" className="underline">zaregistrovat firmu</Link>.
            </p>
          </section>
        )}

        {cat && mapy.length > 0 && (
          <section className="card p-5 sm:p-6" aria-labelledby="mapy" data-testid="hledat-mapy">
            <h2 id="mapy" className="font-display text-[20px] font-extrabold">Na mapě {place?.city ? <>– {place.city}</> : null}</h2>
            <p className="mt-1 text-[14px] text-muted">
              Provozovny z Mapy.com. Nejsou registrované na iRemeslo a jejich práci jsme neověřovali; kontakt najdete po otevření na mapě.
            </p>
            <ul className="mt-4 divide-y divide-line">
              {mapy.map((m) => (
                <li key={`${m.name}|${m.lon},${m.lat}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5" data-testid="mapy-firma">
                  <span className="min-w-0">
                    <span className="font-semibold">{m.name}</span>
                    <span className="block text-[13px] text-muted">{[m.location, m.label].filter(Boolean).join(" · ")}</span>
                  </span>
                  <a href={mapyHref(m)} target="_blank" rel="noopener noreferrer nofollow" className="shrink-0 text-[13px] text-muted underline hover:text-accent-ink">Otevřít na mapě</a>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[12px] text-muted" data-testid="mapy-zdroj">
              Zdroj: <a href="https://mapy.com" target="_blank" rel="noopener noreferrer" className="underline">Mapy.com</a> © Seznam.cz, a.s.
            </p>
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
