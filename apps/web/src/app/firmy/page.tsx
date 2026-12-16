import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AddFirmCta } from "@/components/AddFirmCta";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { SOFTWARE_APP } from "@/lib/seo";
import type { Faq } from "@/lib/faq";
import { PLANS, kc, withVat } from "@/lib/pricing";
import { ProductCards } from "@/components/ProductCards";
import { CtaBand, FaqSection, FeatureGrid, PageHero, PainList, Section, ctaLight, faqNode } from "@/components/ProductPage";

export const metadata: Metadata = {
  title: "Software pro řemeslnické a stavební firmy – zakázky, pracovníci, ziskovost",
  description: "Řízení řemeslnické a realizační firmy: zakázky s kalkulací, nabídky se schválením zákazníkem, pracovníci s vlastními právy, kalendář, sklad, stroje, faktury a ziskovost. 3 měsíce zdarma.",
  alternates: { canonical: "/firmy" },
};

const PAINS = [
  "Zakázky, ceny a termíny máte v hlavě, v Excelu a v mobilu – a každý v partě ví něco jiného.",
  "Pracovníci volají kvůli adrese a termínu, protože nemají kde se podívat.",
  "Až po dokončení zjistíte, že zakázka nevydělala – materiál, hodiny ani doprava se nesčítaly průběžně.",
  "Nabídky se ztrácí v e-mailech a nevíte, co zákazník odsouhlasil a kdy.",
  "Faktury, zálohy a upomínky hlídáte ručně a účetní čeká na podklady.",
  "Stroje a auta jezdí, ale do ceny zakázky se jejich opotřebení nepromítne.",
];

const FEATURES = [
  { title: "Zakázky a kalkulace", text: "Práce, materiál, mzdy podle sazeb zaměstnanců, stroje a výdaje. Cena, náklady, výdělek a marže se počítají při psaní." },
  { title: "Nabídky se schválením", text: "Nabídku v PDF pošlete e-mailem nebo odkazem. Zákazník ji přijme bez registrace, vám přijde e-mail a zakázka se sama přepne na odsouhlasenou." },
  { title: "Pracovníci v aplikaci", text: "Pracovník vidí v telefonu jen své zakázky, termíny a adresy – ne ceny ani zisk. Kancelář spravuje zakázky a doklady." },
  { title: "Kalendář a termíny", text: "Kdo, kde a kdy pracuje. Zakázky s termínem v měsíčním kalendáři, na úvodu přehled na tento týden." },
  { title: "Zákazníci a poptávky", text: "Zákazníci s načtením z ARES, import z Excelu a vCard. Nové poptávky z vašeho oboru a kraje vám přijdou e-mailem." },
  { title: "Smlouvy a protokoly", text: "Smlouva o dílo s předávacím protokolem, dodatek, dodací list a reklamace. Podpis prstem na místě i na dálku." },
  { title: "Fakturace", text: "Faktury pro plátce i neplátce DPH, zálohy s odečtem, QR Platba, upomínky a export pro účetní v ZIP (PDF + ISDOC)." },
  { title: "Sklad, stroje a auta", text: "Materiál na skladě s výdejem na zakázku, čtečka čárových kódů v telefonu. U strojů a aut spočítáme cenu za kilometr, hodinu nebo den a přidáme ji do kalkulace." },
  { title: "Ziskovost a historie", text: "Plán proti skutečnosti u každé zakázky: spotřeba, čas, vícepráce a dodatečné náklady. Zisk a marže zakázek i celých měsíců. U zakázky je historie: kdo a kdy změnil stav, vystavil doklad, kdy zákazník rozhodl." },
];

const ROLES = [
  { role: "Majitel", text: "Vidí a nastavuje vše: ceny, zisk, firmu, tarif a kdo má do aplikace přístup." },
  { role: "Kancelář", text: "Zakázky, zákazníci, nabídky, faktury a doklady. Nastavení firmy a přístupy nemění." },
  { role: "Pracovník", text: "Jen přidělené zakázky: termín, adresa, popis práce. Ceny, zisk ani faktury nevidí." },
];

const FAQ: Faq[] = [
  { q: "Kolik lidí může aplikaci používat?", a: "V tarifu Profi až 5 uživatelů, v tarifu Firma bez omezení. Do počtu se počítají všichni s vlastním přihlášením – majitel, kancelář i pracovníci. Zaměstnance jen kvůli mzdám v kalkulaci můžete mít bez omezení." },
  { q: "Co přesně uvidí pracovník?", a: "Jen zakázky, ke kterým je přiřazený: termín, adresu a popis práce. Ceny, náklady, zisk ani faktury nevidí – to hlídá přímo databáze, ne jen vzhled aplikace." },
  { q: "Jak se počítají náklady na lidi?", a: "U každého zaměstnance zadáte sazbu za hodinu nebo den. V zakázce vyberete, kdo a kolik odpracuje, a náklad se započítá do ceny i marže." },
  { q: "Můžeme přejít z jiného programu?", a: "Faktury převezmete z PDF nebo ISDOC, zákazníky z Excelu nebo vCard. Zakázky zadáte nově – stačí rozpracované." },
  { q: "Jak dlouho trvá zavedení?", a: "Registrace s načtením firmy z ARES zabere pár minut. Pak pozvete kolegy e-mailem a založíte první zakázku. Zkušební období je 3 měsíce se všemi funkcemi." },
  { q: "Je zákazníkovo přijetí nabídky podpis smlouvy?", a: "Ne. Přijetí nabídky je souhlas s cenou a rozsahem prací a uloží se s jeho jménem a časem. Smlouvu o dílo vystavíte zvlášť a podepíšete prstem." },
];

const SHOTS = [
  { src: "/jak-to-funguje/kalendar-pocitac.webp", alt: "Měsíční kalendář zakázek s barvami podle stavu", width: 1600, height: 1112, caption: "Kalendář zakázek" },
  { src: "/jak-to-funguje/zakazka-pocitac.webp", alt: "Kalkulace zakázky s prací, materiálem a souhrnem marže", width: 1600, height: 1112, caption: "Kalkulace s marží" },
  { src: "/jak-to-funguje/prehled-pocitac.webp", alt: "Přehled podnikání s obratem, ziskem, platbami a úkoly", width: 1600, height: 1113, caption: "Přehled firmy" },
];

export default function CompaniesPage() {
  const plans = PLANS.filter((p) => p.id !== "start");
  return (
    <main>
      <JsonLd trail={[["Pro firmy", "/firmy"]]} nodes={[SOFTWARE_APP, faqNode(FAQ)]} />
      <SiteHeader current="firmy" />
      <PageHero eyebrow="iRemeslo pro firmy" title="Řiďte firmu, ne papíry." accent="Zakázky, lidé a zisk pod kontrolou."
        lead="Pro řemeslnické a realizační firmy s partou nebo kanceláří. Zakázky od poptávky po fakturu, pracovníci s vlastním přístupem, kalendář, sklad, stroje a skutečný zisk každé zakázky – v jedné aplikaci na telefonu i počítači.">
        <Link href="/prihlaseni?rezim=registrace" className="btn-primary">Vyzkoušet 3 měsíce zdarma</Link>
        <Link href="/cenik" className="btn border border-white/20 text-white hover:bg-white/10">Tarify Profi a Firma</Link>
      </PageHero>

      <div className="mx-auto max-w-6xl px-5">
        <Section id="problemy" title="Znáte to?" lead="Čím víc lidí a zakázek, tím víc se ztrácí mezi telefonem, Excelem a papíry.">
          <PainList items={PAINS} />
        </Section>

        <Section id="funkce" title="Co vaše firma v iRemeslo dostane" lead="Všechno níže aplikace umí už dnes.">
          <FeatureGrid items={FEATURES} />
        </Section>

        <Section id="role" title="Každý vidí jen to, co potřebuje" lead="Přístup řídíte vy. Pozvánku pošlete e-mailem, kolega si nastaví heslo sám.">
          <ul className="grid gap-4 md:grid-cols-3">
            {ROLES.map((r) => (
              <li key={r.role} className="card p-5">
                <h3 className="font-display text-[18px] font-bold">{r.role}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{r.text}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="ukazky" title="Ukázky z aplikace" lead="Skutečné obrazovky (testovací firma se smyšlenými údaji).">
          <div className="grid gap-4 md:grid-cols-3">
            {SHOTS.map((s) => (
              <figure key={s.src} className="card overflow-hidden">
                <div className="aspect-[4/3] overflow-hidden border-b border-line bg-paper">
                  <Image src={s.src} alt={s.alt} width={s.width} height={s.height} sizes="(min-width: 768px) 360px, 100vw" className="h-full w-full object-cover object-top" />
                </div>
                <figcaption className="px-4 py-3 text-[14px] font-semibold">{s.caption}</figcaption>
              </figure>
            ))}
          </div>
        </Section>

        <Section id="tarify" title="Tarify pro firmy" lead="Ceny jsou bez DPH. První 3 měsíce máte vše zdarma a bez platební karty.">
          <ul className="grid gap-4 sm:grid-cols-2">
            {plans.map((p) => (
              <li key={p.id} className={`card flex flex-col p-5 ${p.recommended ? "ring-2 ring-accent" : ""}`}>
                <h3 className="font-display text-[20px] font-extrabold">{p.name}</h3>
                <p className="text-[14px] text-muted">{p.note}</p>
                <p className="mt-3 font-display text-[28px] font-extrabold leading-none"><span className="num">{kc(p.month)} Kč</span><span className="text-[15px] font-semibold text-muted"> / měsíc</span></p>
                <p className="num mt-1 text-[13px] text-muted">bez DPH · {kc(withVat(p.month))} Kč s DPH</p>
                <ul className="mt-3 space-y-1 text-[15px]">
                  {p.points.map((x) => <li key={x} className="flex gap-2"><span className="text-ok" aria-hidden="true">✓</span><span>{x}</span></li>)}
                </ul>
              </li>
            ))}
          </ul>
          <Link href="/cenik" className="mt-4 inline-block font-semibold text-accent-ink underline">Srovnání všech tarifů →</Link>
        </Section>

        <AddFirmCta title="Přidejte svoji firmu zdarma" />

        <FaqSection items={FAQ} />

        <Section id="dalsi-reseni" title="Další řešení platformy iRemeslo">
          <ProductCards headingLevel={3} except="firmy" />
        </Section>
      </div>

      <CtaBand title="Vyzkoušejte iRemeslo s celou partou" text="3 měsíce zdarma se všemi funkcemi a bez omezení uživatelů. Bez platební karty.">
        <Link href="/prihlaseni?rezim=registrace" className="btn-primary">Vyzkoušet zdarma</Link>
        <Link href="/kontakt?tema=remeslnik" className={ctaLight}>Napsat nám</Link>
      </CtaBand>
      <SiteFooter />
    </main>
  );
}
