import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { IcoResult, formatCzDate } from "@/components/IcoResult";
import { checkIcoForDirectory } from "@/lib/ico-check";
import { getDirectoryFirm, naceLabel, nearbyFirms, okresByCode } from "@/lib/directory";
import { SITE_URL } from "@/lib/site";
import { hideFirm } from "./actions";
import { getPublicProfile, profileImageUrl, webHref, type CompanyProfile } from "@/lib/profile";
import { CompanyProfileView } from "@/components/CompanyProfileView";
import { AddFirmCta } from "@/components/AddFirmCta";
import { ProfileView } from "./ProfileTracker";

// Stránka se ukládá na týden (živé ověření z ARES se tak volá nejvýš jednou týdně), vykreslí se až na první dotaz.
export const revalidate = 604800;
export async function generateStaticParams() { return []; }

export async function generateMetadata({ params }: PageProps<"/firma/[ico]">): Promise<Metadata> {
  const { ico } = await params;
  const [f, profile] = await Promise.all([getDirectoryFirm(ico), getPublicProfile(ico)]);
  if (profile) {
    const obory = profile.categories.slice(0, 3).join(", ");
    return {
      title: `${profile.name} – ${obory || "řemeslník"}${profile.city ? `, ${profile.city}` : ""}`,
      description: (profile.about ?? `${profile.name} (IČO ${profile.ico})${obory ? ` – ${obory}` : ""}${profile.city ? `, ${profile.city}` : ""}.`).slice(0, 155)
        + (profile.rating.count ? ` Hodnocení ${String(profile.rating.avg).replace(".", ",")}/5.` : ""),
      alternates: { canonical: `/firma/${profile.ico}` },
      ...(profile.logo ? { openGraph: { images: [profileImageUrl(profile.logo)] } } : {}),
    };
  }
  if (!f) return { title: "Firma nenalezena", robots: { index: false, follow: true } };
  const obor = naceLabel(f.nace);
  return {
    title: `${f.name} – IČO ${f.ico}, ${f.obec}`,
    description: `${f.name} (IČO ${f.ico}), ${obor.toLowerCase()}, ${f.obec}. Ověření zdarma: plátce DPH, insolvence a živnosti z ARES. Hledáte řemeslníka? Zadejte poptávku zdarma.`,
    alternates: { canonical: `/firma/${f.ico}` },
  };
}

export default async function FirmPage({ params }: PageProps<"/firma/[ico]">) {
  const { ico } = await params;
  const [f, profile] = await Promise.all([getDirectoryFirm(ico), getPublicProfile(ico)]);
  if (profile) return <ProfilePage p={profile} />;
  if (!f) notFound();
  const okres = okresByCode(f.okres);
  const obor = naceLabel(f.nace);
  const [check, nearby] = await Promise.all([checkIcoForDirectory(f.ico), nearbyFirms(f)]);
  const live = check.ok ? check.check : null;

  return (
    <main>
      <JsonLd
        trail={[["Adresář řemeslníků", "/adresar"], ...(okres ? [[`Okres ${okres.name}`, `/adresar/${okres.slug}`] as [string, string]] : []), [f.name, `/firma/${f.ico}`]]}
        nodes={[{
          "@type": "HomeAndConstructionBusiness",
          "@id": `${SITE_URL}/firma/${f.ico}#firma`,
          name: f.name,
          url: `${SITE_URL}/firma/${f.ico}`,
          identifier: { "@type": "PropertyValue", propertyID: "IČO", value: f.ico },
          address: { "@type": "PostalAddress", addressLocality: f.obec, ...(okres ? { addressRegion: okres.kraj } : {}), addressCountry: "CZ" },
          ...(f.founded ? { foundingDate: f.founded } : {}),
        }]}
      />
      <SiteHeader />
      <header className="bg-ink text-white">
        <div className="mx-auto max-w-3xl px-5 pb-8 pt-6 sm:pt-10">
          <nav aria-label="Drobečková navigace" className="text-[13px] text-white/60">
            <Link href="/adresar" className="hover:text-white">Adresář řemeslníků</Link>
            {okres && <> › <Link href={`/adresar/${okres.slug}`} className="hover:text-white">{okres.name}</Link></>}
          </nav>
          <h1 className="mt-3 font-display text-[30px] font-extrabold leading-[1.1] tracking-tight sm:text-[40px]" data-testid="firma-nazev">{f.name}</h1>
          <p className="num mt-2 text-[16px] text-white/80">
            IČO {f.ico} · {f.obec || okres?.name} · {obor}
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-8 px-5 py-8">
        {live ? (
          <IcoResult c={live} heading="Ověření z registrů" cta={false} />
        ) : (
          <section className="card p-5" data-testid="firma-zakladni">
            <h2 className="font-display text-[20px] font-extrabold">Údaje z registru</h2>
            <dl className="mt-3 space-y-1.5 text-[16px]">
              <div><dt className="inline text-muted">Obec sídla: </dt><dd className="inline">{f.obec}</dd></div>
              <div><dt className="inline text-muted">Obor činnosti: </dt><dd className="inline">{obor}</dd></div>
              {f.founded && <div><dt className="inline text-muted">Podniká od: </dt><dd className="inline">{formatCzDate(f.founded)}</dd></div>}
            </dl>
            <p className="mt-3 text-[14px] text-muted">
              DPH, insolvenci a živnosti si ověřte na <Link href={`/overit-ico?ico=${f.ico}`} prefetch={false} className="font-semibold text-accent-ink underline">stránce Ověřit IČO</Link>.
            </p>
          </section>
        )}

        <section className="card flex flex-wrap items-center justify-between gap-4 bg-accent-soft p-5" aria-labelledby="poptat">
          <div>
            <h2 id="poptat" className="font-display text-[20px] font-extrabold">Sháníte řemeslníka {f.obec ? `v okolí obce ${f.obec}` : "v okolí"}?</h2>
            <p className="text-[15px] text-muted">Zadejte poptávku zdarma – ozvou se vám ověření řemeslníci z okolí.</p>
          </div>
          <Link href="/poptavky/nova" className="btn-primary">Zadat poptávku zdarma</Link>
        </section>

        <div data-testid="firma-prevzit">
          <AddFirmCta ico={f.ico} title="Je to vaše firma? Přidejte ji zdarma" />
        </div>

        {nearby.length > 0 && (
          <section aria-labelledby="dalsi" className="space-y-3">
            <h2 id="dalsi" className="font-display text-[22px] font-extrabold">Další řemeslníci{f.obec ? ` – ${f.obec}` : ""}</h2>
            <ul className="card divide-y divide-line overflow-hidden">
              {nearby.map((n) => (
                <li key={n.ico}>
                  <Link href={`/firma/${n.ico}`} prefetch={false} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-paper">
                    <span className="min-w-0"><span className="block font-semibold">{n.name}</span><span className="block text-[14px] text-muted">{naceLabel(n.nace)}</span></span>
                    <span aria-hidden="true" className="text-accent-ink">→</span>
                  </Link>
                </li>
              ))}
            </ul>
            {okres && <p><Link href={`/adresar/${okres.slug}`} className="font-semibold text-accent-ink underline">Všichni řemeslníci – okres {okres.name}</Link></p>}
          </section>
        )}

        <section className="space-y-2 border-t border-line pt-6 text-[13px] text-muted" aria-labelledby="zdroj">
          <h2 id="zdroj" className="font-semibold text-ink">Odkud údaje jsou</h2>
          <p>
            Název, obec a obor činnosti pocházejí z veřejného Registru ekonomických subjektů (otevřená data ČSÚ), ověření z ARES a živnostenského rejstříku.
            Nejde o hodnocení ani doporučení. {f.person ? "U podnikajících fyzických osob uvádíme jen obec, ne adresu." : ""}
          </p>
          <details data-testid="firma-skryt">
            <summary className="cursor-pointer font-semibold text-ink">Nechcete tu být? Skrýt stránku</summary>
            <form action={hideFirm} className="mt-2 space-y-2">
              <input type="hidden" name="ico" value={f.ico} />
              <label className="flex items-start gap-2">
                <input type="checkbox" name="souhlas" value="1" required className="mt-1" />
                <span>Jsem tento podnikatel (nebo za něj jednám) a chci stránku z adresáře iRemeslo odstranit.</span>
              </label>
              <button type="submit" className="btn-ghost">Skrýt stránku</button>
            </form>
          </details>
        </section>
      </div>
      <SiteFooter />
    </main>
  );
}

/** Stránka firmy, která si na iRemeslo zveřejnila vlastní profil. */
function ProfilePage({ p }: { p: CompanyProfile }) {
  const web = webHref(p.web);
  return (
    <main>
      <JsonLd
        trail={[["Obory", "/obory"], [p.name, `/firma/${p.ico}`]]}
        nodes={[{
          "@type": "HomeAndConstructionBusiness",
          "@id": `${SITE_URL}/firma/${p.ico}#firma`,
          name: p.name,
          url: `${SITE_URL}/firma/${p.ico}`,
          identifier: { "@type": "PropertyValue", propertyID: "IČO", value: p.ico },
          ...(p.city ? { address: { "@type": "PostalAddress", addressLocality: p.city, addressCountry: "CZ" } } : {}),
          ...(p.about ? { description: p.about } : {}),
          ...(p.logo ? { logo: profileImageUrl(p.logo) } : {}),
          ...(p.gallery.length ? { image: p.gallery.map(profileImageUrl) } : {}),
          ...(p.phone ? { telephone: p.phone } : {}),
          ...(web ? { sameAs: [web] } : {}),
          ...(p.rating.count && p.rating.avg ? { aggregateRating: { "@type": "AggregateRating", ratingValue: p.rating.avg, reviewCount: p.rating.count, bestRating: 5, worstRating: 1 } } : {}),
        }]}
      />
      <ProfileView ico={p.ico} />
      <SiteHeader />
      <header className="bg-ink text-white">
        <div className="mx-auto max-w-3xl px-5 pb-8 pt-6 sm:pt-10">
          <nav aria-label="Drobečková navigace" className="text-[13px] text-white/60">
            <Link href="/obory" className="hover:text-white">Obory a řemeslníci</Link>
          </nav>
          <h1 className="mt-3 font-display text-[30px] font-extrabold leading-[1.1] tracking-tight sm:text-[40px]" data-testid="firma-nazev">{p.name}</h1>
          <p className="num mt-2 text-[16px] text-white/80">
            IČO {p.ico}{p.city ? ` · ${p.city}` : ""}{p.categories.length ? ` · ${p.categories.slice(0, 2).join(", ")}` : ""}
          </p>
        </div>
      </header>
      <div className="mx-auto max-w-3xl space-y-8 px-5 py-8">
        <CompanyProfileView p={p} />
        <p className="border-t border-line pt-6 text-[13px] text-muted">
          Profil spravuje firma sama. IČO je ověřené v ARES; DPH, insolvenci a živnosti si ověříte na <Link href={`/overit-ico?ico=${p.ico}`} prefetch={false} className="font-semibold text-accent-ink underline">stránce Ověřit IČO</Link>.
          Nesouhlasí něco? Napište na <a href="mailto:info@iremeslo.cz" className="underline">info@iremeslo.cz</a>.
        </p>
      </div>
      <SiteFooter />
    </main>
  );
}
