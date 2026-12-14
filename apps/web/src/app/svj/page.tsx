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
  title: "iRemeslo SVJ – správa bytového domu, závad, oprav a revizí (betaverze zdarma)",
  description: "Aplikace pro výbory SVJ a správce bytových domů: jednotky a vlastníci, hlášení závad s fotkou přes QR kód, opravy, poptávky dodavatelům a hlídání revizí, náklady a rozpočet domu. V betaverzi zdarma.",
  alternates: { canonical: "/svj" },
};

const START = "/prihlaseni?rezim=registrace&next=/dum/novy";

const PAINS = [
  "Závady se hlásí telefonem, na chodbě nebo do schránky a nikdo neví, co je vyřízené.",
  "Revize výtahu, plynu nebo hromosvodu hlídá jeden člověk v kalendáři – a když onemocní, termín uteče.",
  "Na opravu sháníte řemeslníka obvoláváním a nabídky se nedají porovnat.",
  "Smlouvy, revizní zprávy a faktury leží v šanonech nebo v e-mailu bývalého předsedy.",
  "Vlastníci se ptají, kolik stála oprava a z čeho se platila – a odpověď hledáte ve výpisech.",
  "Kontakty na vlastníky jsou v tabulce, která nikdy není aktuální.",
];

const NOW = [
  { title: "Dům a jednotky", text: "Bytový dům (i víc vchodů), jednotky, plochy a podíly na společných částech na jednom místě." },
  { title: "Evidence vlastníků", text: "Kontakty na vlastníky a nájemníky, které spravuje výbor nebo správce." },
  { title: "Hlášení závad přes QR kód", text: "Plakát do vchodu: vlastník naskenuje kód a nahlásí závadu i s fotkou, bez registrace. Výboru přijde e-mail." },
  { title: "Opravy od závady po fakturu", text: "Dodavatel, cena, termín, předání, faktura a zaplacení. Hotová oprava uzavře i závadu." },
  { title: "Poptávání dodavatelů", text: "Z opravy jedním formulářem poptáte ověřené firmy z iRemeslo. Nabídky vidíte u opravy a dodavatele vyberete kliknutím." },
  { title: "Revize s upozorněním", text: "Elektro, hromosvod, plyn, výtah, komíny… E-mail 30 a 7 dní před termínem, revizní zprávy u každé revize." },
  { title: "Náklady a příjmy", text: "Faktury, energie, úklid i příspěvky do fondu oprav s doklady. Zaplacené opravy se zapíší samy." },
  { title: "Rozpočet domu", text: "Plán na rok podle kategorií, čerpání v procentech, rozpočítání na jednotky podle podílu a export pro shromáždění." },
  { title: "Celý výbor v aplikaci", text: "Pozvěte členy výboru a správce e-mailem. Každý má vlastní přihlášení, správce řídí role." },
];

const TODAY = [
  { title: "Poptávka na opravu zdarma", text: "Popíšete práci, místo a termín. Bez registrace. Poptávka se dostane k řemeslníkům a firmám z daného oboru." },
  { title: "Porovnání nabídek", text: "Firmy vám pošlou cenu a termín do systému. Nabídky porovnáte vedle sebe a vyberete jedním kliknutím." },
  { title: "Jen ověřené firmy", text: "Váš kontakt vidí jen firmy a živnostníci s IČO ověřeným v ARES. Po dokončení zakázky můžete firmu ohodnotit." },
];

const FAQ: Faq[] = [
  { q: "Můžeme iRemeslo SVJ používat už teď?", a: "Ano. Aplikace je v betaverzi: dům a jednotky, vlastníci, hlášení závad, opravy, poptávky, revize, náklady a rozpočet fungují a do aplikace můžete pozvat celý výbor." },
  { q: "Kolik to stojí?", a: "V betaverzi nic. Cenu oznámíme e-mailem s předstihem, než začne platit – nic se neobjedná ani nezaplatí samo. Poptávky na opravy zůstanou zdarma vždy." },
  { q: "Můžeme už teď poptat opravu?", a: "Ano. Poptávku zadáte bez registrace a řemeslníci vám pošlou nabídky, které porovnáte vedle sebe.", link: { href: "/poptavky/nova", label: "Zadat poptávku" } },
  { q: "Kdo vidí údaje o vlastnících a závadách?", a: "Jen členové výboru a správce, kteří SVJ v aplikaci spravují. Fotky závad jsou v soukromém úložišti. Vlastník, který hlásí závadu odkazem, nevidí nic dalšího." , link: { href: "/ochrana-osobnich-udaju#svj-aplikace", label: "Ochrana osobních údajů" } },
  { q: "Pro koho je aplikace?", a: "Pro výbory společenství vlastníků a správce bytových domů. Jeden účet může spravovat i víc společenství." },
];

export default function SvjPage() {
  return (
    <main>
      <JsonLd trail={[["Pro SVJ", "/svj"]]} nodes={[faqNode(FAQ)]} />
      <SiteHeader current="svj" />
      <PageHero eyebrow="iRemeslo SVJ" badge="Betaverze zdarma" title="Správa bytového domu" accent="přehledně na jednom místě."
        lead="Pro výbory SVJ a správce bytových domů. Jednotky a vlastníci, závady s fotkou přes QR kód, opravy, poptávky dodavatelům, revize s upozorněním, náklady a rozpočet.">
        <Link href={START} className="btn-primary">Založit SVJ zdarma</Link>
        <Link href="/poptavky/nova" className="btn border border-white/20 text-white hover:bg-white/10">Poptat opravu už dnes</Link>
        <Link href="/prihlaseni?next=/dum" data-testid="svj-prihlaseni" className="btn border border-white/20 text-white hover:bg-white/10">Už máte účet? Přihlásit se</Link>
      </PageHero>

      <div className="mx-auto max-w-6xl px-5">
        <Section id="problemy" title="Znáte to z vašeho domu?">
          <PainList items={PAINS} />
        </Section>

        <Section id="umi" title="Co iRemeslo SVJ umí" lead="Všechno v betaverzi zdarma. Cenu oznámíme dopředu, než začne platit.">
          <FeatureGrid items={NOW} />
          <Link href={START} className="btn-primary mt-5">Založit SVJ zdarma</Link>
        </Section>

        <Section id="dnes" title="Co můžete využít už dnes" lead="Veřejné poptávky iRemeslo fungují pro SVJ i správce hned.">
          <FeatureGrid items={TODAY} />
          <Link href="/poptavky/nova" className="btn-primary mt-5">Zadat poptávku na opravu zdarma</Link>
        </Section>

        <section id="zajem" className="scroll-mt-6 pt-14" aria-labelledby="zajem-h">
          <div className="card grid gap-6 p-5 sm:p-8 lg:grid-cols-[1fr_1.4fr]">
            <div>
              <h2 id="zajem-h" className="font-display text-[26px] font-extrabold leading-tight">Zatím jen novinky e-mailem?</h2>
              <p className="mt-2 text-[16px] leading-relaxed text-muted">
                Nechte nám e-mail a napíšeme vám o nových funkcích (rozpočet a náklady domu) a o ceně před koncem betaverze. Když přidáte,
                co vás při správě domu trápí, pomůžete nám rozhodnout, co uděláme jako první.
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
        <Link href={START} className={ctaLight}>Založit SVJ zdarma</Link>
      </CtaBand>
      <SiteFooter />
    </main>
  );
}
