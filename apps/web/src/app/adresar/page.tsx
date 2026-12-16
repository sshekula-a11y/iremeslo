import type { Metadata } from "next";
import Link from "next/link";
import { AddFirmCta } from "@/components/AddFirmCta";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { KRAJE, directoryCounts, platformFirmCount } from "@/lib/directory";

export const metadata: Metadata = {
  title: "Adresář řemeslníků a stavebních firem v ČR podle krajů a okresů",
  description: "Řemeslníci a stavební firmy z celé ČR podle krajů a okresů: elektrikáři, instalatéři, malíři, pokrývači, zedníci. U každého ověření DPH, insolvence a živností z ARES zdarma.",
  alternates: { canonical: "/adresar" },
};

export default async function AdresarPage({ searchParams }: PageProps<"/adresar">) {
  const { skryto } = await searchParams;
  const [counts, platform] = await Promise.all([directoryCounts(), platformFirmCount()]);
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  return (
    <main>
      <JsonLd trail={[["Adresář řemeslníků", "/adresar"]]} />
      <SiteHeader />
      <header className="bg-ink text-white">
        <div className="mx-auto max-w-3xl px-5 pb-10 pt-8 sm:pt-12">
          <p className="text-[13px] font-bold uppercase tracking-wider text-accent">Celá Česká republika</p>
          <h1 className="mt-2 font-display text-[32px] font-extrabold leading-[1.08] tracking-tight sm:text-[44px]">Adresář řemeslníků a stavebních firem</h1>
          <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-white/80 sm:text-[18px]">
            <span className="num" data-testid="adresar-registr">{total.toLocaleString("cs-CZ")}</span> firem a živnostníků ze stavebních oborů podle veřejného registru ekonomických subjektů (ARES/ČSÚ) – nejde o řemeslníky registrované na iRemeslo.
            U každého si zdarma ověříte, jestli je plátce DPH, nemá insolvenci a jaké má živnosti.
          </p>
          {platform > 0 && (
            <p className="mt-2 text-[15px] text-white/80" data-testid="adresar-platforma">
              Na iRemeslo je registrováno <span className="num font-semibold text-white">{platform.toLocaleString("cs-CZ")}</span> {platform === 1 ? "firma" : platform < 5 ? "firmy" : "firem"} s IČO ověřeným v ARES.
            </p>
          )}
        </div>
      </header>
      <div className="mx-auto max-w-3xl space-y-8 px-5 py-8">
        {skryto === "1" && <p role="status" data-testid="adresar-skryto" className="rounded-xl bg-ok-soft p-4 text-[16px] text-ok">Stránka byla z adresáře odstraněna.</p>}
        <section aria-labelledby="kraje" className="space-y-6" data-testid="adresar-okresy">
          <h2 id="kraje" className="font-display text-[24px] font-extrabold">Kraje a okresy</h2>
          {KRAJE.map((k) => (
            <div key={k.slug} id={k.slug} className="scroll-mt-24 space-y-2">
              <h3 className="font-display text-[18px] font-bold">
                {k.name} <span className="num text-[14px] font-normal text-muted">{k.okresy.reduce((a, o) => a + (counts.get(o.code) ?? 0), 0).toLocaleString("cs-CZ")}</span>
              </h3>
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                {k.okresy.map((o) => (
                  <li key={o.code}>
                    <Link href={`/adresar/${o.slug}`} className="card flex items-center justify-between gap-3 px-4 py-3 hover:bg-paper">
                      <span className="font-semibold">{o.name}</span>
                      <span className="num text-[14px] text-muted">{(counts.get(o.code) ?? 0).toLocaleString("cs-CZ")}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
        <section className="card flex flex-wrap items-center justify-between gap-4 bg-accent-soft p-5">
          <div>
            <h2 className="font-display text-[20px] font-extrabold">Firma odjinud?</h2>
            <p className="text-[15px] text-muted">Ověřte kteroukoli firmu v celém ARES podle IČO nebo názvu.</p>
          </div>
          <Link href="/overit-ico" className="btn-primary">Ověřit IČO</Link>
        </section>
        <AddFirmCta title="Chybí tu vaše firma? Přidejte ji zdarma" />
        <p className="text-[13px] text-muted">Zdroj: Registr ekonomických subjektů (otevřená data ČSÚ), aktivní subjekty s převažující činností CZ-NACE 41 a 43, bez subjektů v likvidaci, konkurzu nebo insolvenci. Nejde o hodnocení ani doporučení.</p>
      </div>
      <SiteFooter />
    </main>
  );
}
