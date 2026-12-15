import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { SOFTWARE_APP } from "@/lib/seo";
import { FaqList } from "@/components/FaqList";
import { FAQ_TRADESMEN } from "@/lib/faq";
import { FEATURES, TRADESMAN_STEPS as STEPS, TRUST } from "@/lib/marketing";
import { PRICE_FROM } from "@/lib/pricing";
import { LANDINGS } from "@/lib/landings";
import { ProductCards } from "@/components/ProductCards";
import { HeroDevices } from "@/components/marketing/Frames";
import { FeatureTabs } from "@/components/marketing/FeatureTabs";
import { BigCta, DevicesBand, Eyebrow, HighlightsDark, MigrateSteps, NewsPill } from "@/components/marketing/Sections";

export const metadata: Metadata = {
  title: "Program pro řemeslníky – zakázky, nabídky, faktury",
  description: `Poptávky od zákazníků, kalkulace s marží, nabídky v PDF, faktury, smlouvy s podpisem prstem a kalendář. 3 měsíce zdarma, pak od ${PRICE_FROM} Kč měsíčně.`,
  alternates: { canonical: "/pro-remeslniky" },
};


const FAQ_PICK = ["Jak získám nové zakázky?", "Kolik to stojí?", "Co obsahuje bezplatné období?", "Funguje to na mobilu?"];

export default function TradesmenPage() {
  const faq = FAQ_TRADESMEN.filter((f) => FAQ_PICK.includes(f.q));
  return (
    <main>
      <JsonLd trail={[["Pro řemeslníky", "/pro-remeslniky"]]} nodes={[SOFTWARE_APP]} />
      <SiteHeader current="pro-remeslniky" />

      <header className="overflow-hidden bg-ink text-white">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-5 pb-12 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:items-center lg:pb-16">
          <div>
            <NewsPill href="/funkce#nabidky" label="Nově" text="Podpis prstem i na dálku a EET 2.0" />
            <h1 className="mt-6 font-display text-[44px] font-extrabold leading-[0.98] tracking-tight sm:text-[64px] lg:text-[72px]">
              Více zakázek.<br /><span className="text-accent">Méně papírů.</span>
            </h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-white/80 sm:text-[19px]">
              Poptávky od zákazníků, kalkulace s marží, cenové nabídky, faktury a smlouvy s podpisem prstem.
              Na stavbě v telefonu, večer na počítači.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/prihlaseni?rezim=registrace" className="btn-primary min-h-14 px-7 text-[18px]">Vyzkoušet 3 měsíce zdarma <span aria-hidden="true">→</span></Link>
              <Link href="/poptavky" className="btn min-h-14 border border-white/25 px-6 text-white hover:bg-white/10">Prohlédnout poptávky</Link>
            </div>
            <p className="mt-4 text-[14px] text-white/60"><span className="text-accent" aria-hidden="true">✓ </span>Bez platební karty · pak od {PRICE_FROM} Kč měsíčně bez DPH</p>
          </div>
          <HeroDevices />
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 pt-14 sm:pt-20">
        <FeatureTabs heading="Všechno důležité. Na jeden pohled." lead="Žádné složité tabulky. Zakázky, doklady a peníze v přehledné aplikaci, kterou se naučíte za odpoledne." />
      </div>

      <div className="mt-14 sm:mt-20"><HighlightsDark /></div>

      <div className="mx-auto max-w-6xl px-5">
        <section className="pt-14 sm:pt-20" aria-labelledby="funkce">
          <Eyebrow>Vše pro vaše řemeslo</Eyebrow>
          <h2 id="funkce" className="mt-3 font-display text-[28px] font-extrabold leading-tight sm:text-[34px]">Na jednom místě, od poptávky po zaplacení</h2>
          <div className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="border-t-2 border-accent pt-3">
                <h3 className="font-display text-[18px] font-bold">{f.title}</h3>
                <p className="mt-1 text-[15px] leading-relaxed text-muted">{f.text}</p>
              </div>
            ))}
          </div>
          <Link href="/funkce" className="mt-5 inline-block font-semibold text-accent-ink underline">Všechny funkce →</Link>
        </section>



        <section className="pt-14 sm:pt-20" aria-labelledby="zacatek">
          <h2 id="zacatek" className="font-display text-[26px] font-extrabold">Jak začít</h2>
          <ol className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="card p-5">
                <span className="num flex size-8 items-center justify-center rounded-full bg-accent font-bold text-ink" aria-hidden="true">{i + 1}</span>
                <h3 className="mt-3 font-display text-[17px] font-bold leading-snug">{s.title}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <div className="pt-14 sm:pt-20"><MigrateSteps /></div>

        <div className="pt-14 sm:pt-20"><DevicesBand trust={TRUST} /></div>

        <section className="card mt-14 flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6" aria-labelledby="cena">
          <div className="max-w-2xl">
            <h2 id="cena" className="font-display text-[22px] font-extrabold">Cena</h2>
            <p className="mt-1 text-[16px]">
              <strong>3 měsíce zdarma</strong>, pak od <strong className="num">{PRICE_FROM} Kč</strong> měsíčně bez DPH.
              Tři tarify podle velikosti firmy, platba převodem na fakturu, zrušení kdykoli.
            </p>
          </div>
          <Link href="/cenik" className="btn-ghost">Zobrazit ceník</Link>
        </section>

        <nav className="pt-14 sm:pt-20" aria-labelledby="podle-oboru">
          <h2 id="podle-oboru" className="font-display text-[22px] font-extrabold">Podle toho, co potřebujete</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {LANDINGS.map((l) => (
              <li key={l.slug}><Link href={`/${l.slug}`} className="inline-block rounded-full border border-line bg-white px-3.5 py-2 text-[14px] font-semibold hover:border-ink/30">{l.name}</Link></li>
            ))}
          </ul>
        </nav>

        <section className="pt-14 sm:pt-20" aria-labelledby="dalsi-reseni">
          <h2 id="dalsi-reseni" className="font-display text-[22px] font-extrabold">Máte partu nebo spravujete domy?</h2>
          <p className="mt-1 text-[15px] text-muted">Stejná platforma má řešení i pro firmy s více lidmi a řešení pro SVJ (betaverze zdarma).</p>
          <div className="mt-4"><ProductCards headingLevel={3} except="remeslnici" /></div>
        </section>

        <section className="pt-14 sm:pt-20" aria-labelledby="otazky">
          <h2 id="otazky" className="mb-3 font-display text-[26px] font-extrabold">Časté otázky</h2>
          <FaqList items={faq} />
          <Link href="/caste-otazky#remeslnici" className="mt-3 inline-block font-semibold text-accent-ink underline">Všechny otázky →</Link>
        </section>

      </div>

      <div className="mt-14 sm:mt-20"><BigCta /></div>
      <SiteFooter />
    </main>
  );
}
