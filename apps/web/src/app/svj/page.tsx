import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import type { Faq } from "@/lib/faq";
import { ProductCards } from "@/components/ProductCards";
import { CtaBand, FaqSection, FeatureGrid, PageHero, PainList, Section, ctaLight, faqNode } from "@/components/ProductPage";
import { WaitlistForm } from "./WaitlistForm";

export const metadata: Metadata = {
  title: "iRemeslo SVJ – správa bytového domu, oprav a dodavatelů (připravujeme)",
  description: "Připravujeme aplikaci pro výbory SVJ a správce bytových domů: jednotky a vlastníci, hlášení závad, opravy, revize, dodavatelé a náklady domu. Opravy můžete poptat zdarma už dnes.",
  alternates: { canonical: "/svj" },
};

const PAINS = [
  "Závady se hlásí telefonem, na chodbě nebo do schránky a nikdo neví, co je vyřízené.",
  "Revize výtahu, plynu nebo hromosvodu hlídá jeden člověk v kalendáři – a když onemocní, termín uteče.",
  "Na opravu sháníte řemeslníka obvoláváním a nabídky se nedají porovnat.",
  "Smlouvy, revizní zprávy a faktury leží v šanonech nebo v e-mailu bývalého předsedy.",
  "Vlastníci se ptají, kolik stála oprava a z čeho se platila – a odpověď hledáte ve výpisech.",
  "Kontakty na vlastníky jsou v tabulce, která nikdy není aktuální.",
];

const PLANNED = [
  { title: "Dům a jednotky", text: "Bytový dům, jednotky a podíly na společných částech na jednom místě." },
  { title: "Evidence vlastníků", text: "Kontakty na vlastníky a nájemníky, které spravuje výbor nebo správce." },
  { title: "Hlášení závad", text: "Vlastník nahlásí závadu i s fotkou, výbor vidí, v jakém je stavu." },
  { title: "Opravy a údržba", text: "Od nahlášení přes objednávku až po převzetí práce a fakturu." },
  { title: "Poptávání dodavatelů", text: "Poptávka přímo řemeslníkům a firmám z iRemeslo, nabídky vedle sebe." },
  { title: "Revize a dokumenty", text: "Termíny revizí s upozorněním předem, revizní zprávy a smlouvy na jednom místě." },
  { title: "Rozpočet a náklady", text: "Kolik dům stál, za co a z jakého fondu – přehledně pro výbor i vlastníky." },
];

const TODAY = [
  { title: "Poptávka na opravu zdarma", text: "Popíšete práci, místo a termín. Bez registrace. Poptávka se dostane k řemeslníkům a firmám z daného oboru." },
  { title: "Porovnání nabídek", text: "Firmy vám pošlou cenu a termín do systému. Nabídky porovnáte vedle sebe a vyberete jedním kliknutím." },
  { title: "Jen ověřené firmy", text: "Váš kontakt vidí jen firmy a živnostníci s IČO ověřeným v ARES. Po dokončení zakázky můžete firmu ohodnotit." },
];

const FAQ: Faq[] = [
  { q: "Kdy bude iRemeslo SVJ k dispozici?", a: "Přesný termín zatím neoznamujeme. Kdo se přihlásí níže, tomu napíšeme e-mail, jakmile bude aplikace připravená. Nic jiného posílat nebudeme." },
  { q: "Kolik to bude stát?", a: "Ceník zveřejníme před spuštěním. Zadání poptávky na opravu je pro SVJ i správce zdarma už teď a zdarma zůstane." },
  { q: "Můžeme už teď poptat opravu?", a: "Ano. Poptávku zadáte bez registrace a řemeslníci vám pošlou nabídky, které porovnáte vedle sebe.", link: { href: "/poptavky/nova", label: "Zadat poptávku" } },
  { q: "Pro koho aplikaci připravujete?", a: "Pro výbory společenství vlastníků a pro správce, kteří mají na starosti bytové domy. Přihlášením nám pomůžete určit, co je pro vás nejdůležitější." },
  { q: "Co se stane s údaji z přihlášky?", a: "Použijeme je jen k oznámení spuštění. Smažeme je nejpozději za 12 měsíců, nebo dříve, když nám napíšete." , link: { href: "/ochrana-osobnich-udaju#svj", label: "Ochrana osobních údajů" } },
];

export default function SvjPage() {
  return (
    <main>
      <JsonLd trail={[["Pro SVJ", "/svj"]]} nodes={[faqNode(FAQ)]} />
      <SiteHeader current="svj" />
      <PageHero eyebrow="iRemeslo SVJ" badge="Připravujeme" title="Správa bytového domu" accent="přehledně na jednom místě."
        lead="Pro výbory SVJ a správce bytových domů. Vlastníci, závady, opravy, revize, dodavatelé a náklady domu – připravujeme samostatnou aplikaci iRemeslo SVJ.">
        <a href="#zajem" className="btn-primary">Chci vědět o spuštění</a>
        <Link href="/poptavky/nova" className="btn border border-white/20 text-white hover:bg-white/10">Poptat opravu už dnes</Link>
      </PageHero>

      <div className="mx-auto max-w-6xl px-5">
        <Section id="problemy" title="Znáte to z vašeho domu?">
          <PainList items={PAINS} />
        </Section>

        <Section id="planujeme" title="Co bude iRemeslo SVJ umět" lead="Tyto funkce připravujeme – zatím nejsou k dispozici. Jejich podobu doladíme podle zájemců.">
          <FeatureGrid items={PLANNED} planned />
        </Section>

        <Section id="dnes" title="Co můžete využít už dnes" lead="Veřejné poptávky iRemeslo fungují pro SVJ i správce hned.">
          <FeatureGrid items={TODAY} />
          <Link href="/poptavky/nova" className="btn-primary mt-5">Zadat poptávku na opravu zdarma</Link>
        </Section>

        <section id="zajem" className="scroll-mt-6 pt-14" aria-labelledby="zajem-h">
          <div className="card grid gap-6 p-5 sm:p-8 lg:grid-cols-[1fr_1.4fr]">
            <div>
              <h2 id="zajem-h" className="font-display text-[26px] font-extrabold leading-tight">Dejte mi vědět o spuštění</h2>
              <p className="mt-2 text-[16px] leading-relaxed text-muted">
                Nechte nám e-mail a napíšeme vám, až bude iRemeslo SVJ připravené. Když přidáte, co vás při správě domu trápí,
                pomůžete nám rozhodnout, co uděláme jako první.
              </p>
            </div>
            <WaitlistForm />
          </div>
        </section>

        <FaqSection items={FAQ} />

        <Section id="dalsi-reseni" title="Další řešení platformy iRemeslo">
          <ProductCards headingLevel={3} except="svj" />
        </Section>
      </div>

      <CtaBand title="Potřebujete opravu teď?" text="Zadejte poptávku zdarma a bez registrace. Nabídky od ověřených firem porovnáte vedle sebe.">
        <Link href="/poptavky/nova" className="btn-primary">Zadat poptávku zdarma</Link>
        <a href="#zajem" className={ctaLight}>Chci vědět o spuštění</a>
      </CtaBand>
      <SiteFooter />
    </main>
  );
}
