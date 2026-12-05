import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { ORGANIZATION } from "@/lib/seo";
import { OPERATOR } from "@/lib/operator";
import { ProductCards } from "@/components/ProductCards";
import { CtaBand, PageHero, Section, ctaLight } from "@/components/ProductPage";

export const metadata: Metadata = {
  title: "O nás – kdo provozuje iRemeslo",
  description: `iRemeslo.cz provozuje ${OPERATOR.name}, IČO ${OPERATOR.ico}, Praha. Platforma pro řemeslníky, firmy a správu bytových domů. Jak pracujeme a jak nás kontaktovat.`,
  alternates: { canonical: "/o-nas" },
};

const PRINCIPLES = [
  { title: "Slibujeme jen to, co funguje", text: "Na webu popisujeme funkce, které aplikace opravdu má. Co teprve připravujeme, tak i označujeme – například rozpočet domu v iRemeslo SVJ." },
  { title: "Vaše data jsou vaše", text: "Do zakázek a dokladů firem nenahlížíme. Faktury i kontakty si kdykoli stáhnete a odnesete." },
  { title: "Česky a podle českých pravidel", text: "Faktury podle zákona o DPH, ověření firem v ARES, podpora v češtině." },
  { title: "Bez skrytých poplatků", text: "Zákazníci zadávají poptávky zdarma. Řemeslníci a firmy platí jen tarif – zkušební období se samo nezmění v placené." },
];

export default function AboutPage() {
  return (
    <main>
      <JsonLd trail={[["O nás", "/o-nas"]]} nodes={[ORGANIZATION]} />
      <SiteHeader current="o-nas" />
      <PageHero eyebrow="O nás" title="Digitální kancelář" accent="pro české řemeslo."
        lead="iRemeslo propojuje řemeslníky, firmy a správce bytových domů. Chceme, aby zakázka od poptávky po zaplacenou fakturu proběhla na jednom místě – srozumitelně, bez papírů a bez přepisování mezi programy." />

      <div className="mx-auto max-w-6xl px-5">
        <Section id="proc" title="Proč iRemeslo vzniklo">
          <div className="max-w-3xl space-y-3 text-[16px] leading-relaxed">
            <p>
              Řemeslníci tráví večery nad nabídkami, fakturami a tabulkami a často až po dokončení zjistí, jestli na zakázce vydělali.
              Zákazníci a správci domů zase obvolávají firmy a nabídky se nedají porovnat.
            </p>
            <p>
              iRemeslo řeší obojí: zákazník zadá poptávku zdarma, řemeslník nebo firma spočítá cenu i marži, pošle nabídku ke schválení
              a celou zakázku dovede až k faktuře a vyhodnocení zisku. Pro společenství vlastníků a správce domů je tu iRemeslo SVJ (betaverze zdarma).
            </p>
          </div>
        </Section>

        <Section id="zasady" title="Jak pracujeme">
          <ul className="grid gap-4 sm:grid-cols-2">
            {PRINCIPLES.map((p) => (
              <li key={p.title} className="card p-5">
                <h3 className="font-display text-[18px] font-bold">{p.title}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{p.text}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="provozovatel" title="Provozovatel">
          <dl className="card grid max-w-2xl grid-cols-[auto_1fr] gap-x-6 gap-y-2 p-5 text-[15px] sm:p-6">
            <dt className="text-muted">Společnost</dt><dd className="font-semibold">{OPERATOR.name}</dd>
            <dt className="text-muted">IČO</dt><dd className="num">{OPERATOR.ico}</dd>
            <dt className="text-muted">DIČ</dt><dd className="num">{OPERATOR.dic}</dd>
            <dt className="text-muted">Sídlo</dt><dd>{OPERATOR.address}</dd>
            <dt className="text-muted">E-mail</dt><dd><a href={`mailto:${OPERATOR.email}`} className="font-semibold text-accent-ink underline">{OPERATOR.email}</a></dd>
          </dl>
          <p className="mt-3 text-[14px] text-muted">
            Další informace: <Link href="/bezpecnost-dat" className="underline">Bezpečnost dat</Link> · <Link href="/obchodni-podminky" className="underline">Obchodní podmínky</Link> · <Link href="/ochrana-osobnich-udaju" className="underline">Ochrana osobních údajů</Link>
          </p>
        </Section>

        <Section id="reseni" title="Naše řešení">
          <ProductCards headingLevel={3} />
        </Section>
      </div>

      <CtaBand title="Máte dotaz nebo nápad?" text="Odpovídáme obvykle do jednoho pracovního dne.">
        <Link href="/kontakt" className="btn-primary">Napsat nám</Link>
        <Link href="/prihlaseni?rezim=registrace" className={ctaLight}>Vyzkoušet zdarma</Link>
      </CtaBand>
      <SiteFooter />
    </main>
  );
}
