import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { SOFTWARE_APP } from "@/lib/seo";
import { ProductCards } from "@/components/ProductCards";
import { CtaBand, PageHero, Section, ctaLight } from "@/components/ProductPage";

export const metadata: Metadata = {
  title: "Funkce – zakázky, kalkulace, nabídky, faktury, smlouvy, sklad a ziskovost",
  description: "Úplný přehled funkcí iRemeslo: poptávky, kalkulace s marží, nabídky se schválením zákazníkem, smlouvy s podpisem prstem, faktury s QR Platbou, sklad, stroje, výdaje a daňový přehled.",
  alternates: { canonical: "/funkce" },
};

/** Úplný přehled funkcí podle oblastí. Jen to, co aplikace opravdu umí; u funkcí vyšších tarifů je to napsané. */
const GROUPS: { id: string; title: string; items: { t: string; d: string; plan?: string }[] }[] = [
  { id: "zakazky", title: "Zákazníci a poptávky", items: [
    { t: "Veřejné poptávky", d: "Poptávky od zákazníků podle oboru a kraje. Kontakt vidí firmy s IČO ověřeným v ARES." },
    { t: "Upozornění e-mailem", d: "Nové poptávky z vašich oborů a krajů ihned, nebo jednou denně souhrnem.", plan: "Okamžitá upozornění od tarifu Profi" },
    { t: "Nabídka k poptávce", d: "Cenu, termín a zprávu pošlete do systému, zákazník nabídky porovná a vybere." },
    { t: "Zákazníci", d: "Načtení firmy z ARES, import a export kontaktů (Excel, vCard)." },
    { t: "Hodnocení firmy", d: "Ověřená hodnocení od zákazníků po dokončené zakázce, s možností odpovědět." },
  ] },
  { id: "kalkulace", title: "Zakázky a kalkulace", items: [
    { t: "Kalkulace zakázky", d: "Práce, materiál s přirážkou, mzdy podle sazeb zaměstnanců a výdaje. Cena, náklady, výdělek a marže hned." },
    { t: "Hlídání marže", d: "Upozornění, když zakázka klesne pod vaši minimální marži. Vedle marže vidíte i přirážku." },
    { t: "Plán proti skutečnosti", d: "Skutečně provedená práce, spotřeba materiálu, odpracovaný čas, vícepráce a dodatečné náklady. Zisk a marže plán × skutečnost, faktura ze skutečnosti." },
    { t: "Ceník prací a materiálu", d: "Položky, které často používáte, vložíte do zakázky jedním klepnutím." },
    { t: "Stroje, auta a nářadí", d: "Z ceny a životnosti spočítáme cenu za kilometr, hodinu nebo den a přidáme ji do kalkulace.", plan: "Tarif Profi a Firma" },
    { t: "Sklad materiálu", d: "Zásoby, příjem, výdej na zakázku, inventura a upozornění pod minimem. Čtečka čárových kódů kamerou telefonu nebo ruční čtečkou.", plan: "Tarif Profi a Firma" },
    { t: "Historie zakázky", d: "Kdo a kdy změnil stav, vystavil doklad, odeslal nabídku a jak zákazník rozhodl." },
  ] },
  { id: "nabidky", title: "Nabídky, smlouvy a podpis", items: [
    { t: "Cenová nabídka v PDF", d: "Z kalkulace jedním klepnutím, s logem a platností." },
    { t: "Schválení nabídky zákazníkem", d: "Pošlete ji e-mailem nebo odkazem. Zákazník ji bez registrace přijme nebo odmítne, vám přijde e-mail a zakázka se sama přepne." },
    { t: "Smlouva o dílo a protokol", d: "Smlouva o dílo s předávacím protokolem, dodatek, dodací list se soupisem prací a reklamační protokol." },
    { t: "Podpis prstem", d: "Na vašem telefonu, nebo na dálku přes odkaz. Podpis je v PDF s časem a otiskem dokumentu." },
  ] },
  { id: "faktury", title: "Faktury a platby", items: [
    { t: "Faktury ze zakázky", d: "Pro plátce i neplátce DPH, přenesená daňová povinnost, čísla dokladů bez mezer." },
    { t: "Zálohy", d: "Zálohová faktura, daňový doklad k přijaté platbě a odečet zálohy na faktuře." },
    { t: "QR Platba a ISDOC", d: "QR kód pro platbu z mobilu, faktury ve formátu ISDOC pro účetní programy." },
    { t: "Upomínky a pokladna", d: "Upomínka, předžalobní výzva, příjmové a výdajové pokladní doklady." },
    { t: "Převzetí z jiného programu", d: "Faktury z PDF nebo ISDOC a kontakty z Excelu či vCard." },
  ] },
  { id: "penize", title: "Peníze, daně a přehled", items: [
    { t: "Přehled podnikání", d: "Rychlé akce, aktivní a dokončené zakázky, čekající nabídky, neuhrazené faktury, plánovaný a skutečný zisk měsíce, příjmy a výdaje a nadcházející termíny." },
    { t: "Ziskovost zakázek", d: "Zisk a marže každé zakázky i celých měsíců, nejlepší a nejslabší zakázky.", plan: "Tarif Profi a Firma" },
    { t: "Výdaje a účtenky", d: "Účtenky z fotky nebo PDF – přečteme dodavatele, částky a DPH. S AI i bez ní.", plan: "Počet čtení AI podle tarifu" },
    { t: "Daňový přehled", d: "Příjmy a výdaje za rok, hlídání obratu pro DPH a termíny, podklady pro účetní." },
    { t: "Export pro účetní", d: "Faktury v ZIP (PDF + ISDOC) a daňová evidence pro Excel." },
  ] },
  { id: "tym", title: "Tým a bezpečnost", items: [
    { t: "Role ve firmě", d: "Majitel, kancelář a pracovník. Pracovník vidí jen své zakázky, ne ceny ani zisk.", plan: "Pracovníci od tarifu Profi" },
    { t: "Pozvánky e-mailem", d: "Kolegu pozvete e-mailem, heslo si nastaví sám." },
    { t: "Kalendář", d: "Měsíční kalendář zakázek a přehled na tento týden." },
    { t: "Data v EU, každá firma zvlášť", d: "Oddělení dat firem hlídá databáze a automatické testy. Šifrované spojení." },
    { t: "Telefon i počítač", d: "Stejná aplikace v prohlížeči – nic neinstalujete." },
  ] },
];

export default function FeaturesPage() {
  return (
    <main>
      <JsonLd trail={[["Funkce", "/funkce"]]} nodes={[SOFTWARE_APP]} />
      <SiteHeader current="funkce" />
      <PageHero eyebrow="Funkce" title="Všechno, co iRemeslo umí" accent="na jednom místě."
        lead="Od poptávky přes kalkulaci, nabídku a schválení zákazníkem až po smlouvu, fakturu a vyhodnocení zisku. U funkcí, které patří k vyšším tarifům, to uvádíme.">
        <Link href="/prihlaseni?rezim=registrace" className="btn-primary">Vyzkoušet 30 dní zdarma</Link>
        <Link href="/cenik" className="btn border border-white/20 text-white hover:bg-white/10">Ceník a tarify</Link>
      </PageHero>

      <div className="mx-auto max-w-6xl px-5">
        <nav className="pt-8" aria-label="Oblasti funkcí">
          <ul className="flex flex-wrap gap-2">
            {GROUPS.map((g) => (
              <li key={g.id}><a href={`#${g.id}`} className="inline-flex min-h-10 items-center rounded-full border border-line bg-white px-3.5 text-[14px] font-semibold hover:border-ink/30">{g.title}</a></li>
            ))}
          </ul>
        </nav>

        {GROUPS.map((g) => (
          <Section key={g.id} id={g.id} title={g.title}>
            <ul className="grid gap-x-8 gap-y-4 rounded-2xl border border-line bg-white p-5 sm:grid-cols-2 sm:p-6">
              {g.items.map((i) => (
                <li key={i.t} className="flex gap-3">
                  <span className="mt-0.5 text-ok" aria-hidden="true">✓</span>
                  <div>
                    <h3 className="font-semibold">{i.t}</h3>
                    <p className="text-[15px] leading-relaxed text-muted">{i.d}</p>
                    {i.plan && <p className="mt-0.5 text-[13px] font-semibold text-accent-ink">{i.plan}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        ))}

        <Section id="reseni" title="Pro koho je iRemeslo">
          <ProductCards headingLevel={3} />
        </Section>
      </div>

      <CtaBand title="Vyzkoušejte všechny funkce 30 dní zdarma" text="Ve zkušebním období máte vše bez omezení. Bez platební karty.">
        <Link href="/prihlaseni?rezim=registrace" className="btn-primary">Vyzkoušet zdarma</Link>
        <Link href="/jak-to-funguje" className={ctaLight}>Jak to funguje</Link>
      </CtaBand>
      <SiteFooter />
    </main>
  );
}
