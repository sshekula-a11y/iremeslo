import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { SITE_URL } from "@/lib/site";
import { JsonLd } from "@/components/JsonLd";
import { ORGANIZATION, ORG_ID, SOFTWARE_APP } from "@/lib/seo";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { InquiryRow } from "@/components/InquiryCard";
import { createClient } from "@/lib/supabase/server";
import { pickVaried, type InquiryList } from "@/lib/inquiries";
import { FaqList } from "@/components/FaqList";
import { FAQ_CUSTOMERS, FAQ_TRADESMEN } from "@/lib/faq";
import { CUSTOMER_STEPS, ECOSYSTEM, PROCESS, SECURITY, TRADESMAN_STEPS } from "@/lib/marketing";
import { PRODUCTS } from "@/lib/products";
import { ProductCards } from "@/components/ProductCards";
import { PLANS, kc, withVat } from "@/lib/pricing";


export const metadata: Metadata = {
  title: { absolute: "iRemeslo – poptávky řemeslných prací zdarma a program pro řemeslníky" },
  description: "Sháníte řemeslníka? Zadejte poptávku zdarma a bez registrace, ozvou se ověření řemeslníci z vašeho kraje. Pro řemeslníky a firmy: zakázky, nabídky, faktury – 3 měsíce zdarma.",
  alternates: { canonical: "/" },
};

const WEBSITE = { "@type": "WebSite", "@id": `${SITE_URL}/#web`, name: "iRemeslo.cz", url: SITE_URL, inLanguage: "cs", publisher: { "@id": ORG_ID } };

/** Nejčastější otázky: zákaznické i řemeslnické. */
const faq = [
  ...FAQ_CUSTOMERS.filter((f) => ["Je zadání poptávky zdarma?", "Kdo uvidí můj kontakt?"].includes(f.q)),
  ...FAQ_TRADESMEN.filter((f) => ["Kolik to stojí?", "Funguje to na mobilu?", "Může zákazník podepsat na mobilu?"].includes(f.q)),
];

/** Skutečné snímky z aplikace (testovací firma, smyšlená data). */
const SHOTS = [
  { src: "/jak-to-funguje/prehled-pocitac.webp", alt: "Přehled podnikání: tento měsíc obrat, zisk a marže, co čeká na platbu a co je potřeba udělat", width: 1600, height: 1113, caption: "Přehled podnikání" },
  { src: "/jak-to-funguje/zakazka-pocitac.webp", alt: "Kalkulace zakázky: práce a materiál, vpravo náklady, cena, výdělek a marže", width: 1600, height: 1112, caption: "Kalkulace zakázky" },
  { src: "/jak-to-funguje/nabidka.webp", alt: "Cenová nabídka v PDF s dodavatelem, odběratelem, položkami a součtem s DPH", width: 1240, height: 1753, caption: "Cenová nabídka" },
  { src: "/jak-to-funguje/faktura.webp", alt: "Faktura – daňový doklad vystavená ze zakázky s položkami a rekapitulací DPH", width: 1120, height: 994, caption: "Faktura ze zakázky" },
];

function Steps({ label, steps }: { label: string; steps: { title: string; text: string }[] }) {
  return (
    <div className="mt-5">
      <h3 className="text-[13px] font-bold uppercase tracking-wider text-accent-ink">{label}</h3>
      <ol className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.title} className="card p-4">
            <span className="num flex size-7 items-center justify-center rounded-full bg-accent text-[14px] font-bold text-ink" aria-hidden="true">{i + 1}</span>
            <p className="mt-2 font-semibold leading-snug">{s.title}</p>
            <p className="mt-1 text-[14px] leading-relaxed text-muted">{s.text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Počet poptávek na úvodní stránce. */
const HOME_INQUIRIES = 15;

export default async function Home() {
  const supabase = await createClient();
  // 15 nejnovějších poptávek z různých oborů: z posledních 50 nejvýš 2 z jednoho oboru, zbytek doplní nejnovější.
  const { data } = await supabase.rpc("list_inquiries", { p_limit: 50 });
  const list = data as InquiryList | null;
  const latest = pickVaried(list?.items ?? [], HOME_INQUIRIES);
  const total = list?.total ?? 0;
  // Ukázky jen doplní místo, dokud je skutečných poptávek málo – vždy pod nimi a se štítkem.
  const demo = pickVaried(list?.demo ?? [], Math.max(HOME_INQUIRIES - latest.length, 0));

  return (
    <main>
      <JsonLd nodes={[ORGANIZATION, WEBSITE, SOFTWARE_APP]} />
      <SiteHeader />

      <header className="bg-ink text-white">
        <div className="mx-auto max-w-6xl px-5 pb-20 pt-8 sm:pb-24 sm:pt-12">
          <p className="text-[13px] font-bold uppercase tracking-wider text-accent">Poptávky řemeslných prací zdarma</p>
          <h1 className="mt-2 max-w-4xl font-display text-[32px] font-extrabold leading-[1.08] tracking-tight min-[390px]:text-[36px] sm:text-[50px] lg:text-[58px]">
            Sháníte řemeslníka? <span className="text-accent">Zadejte poptávku zdarma.</span>
          </h1>
          <p className="mt-4 max-w-3xl text-[16px] leading-relaxed text-white/80 sm:text-[19px]">
            Popište, co potřebujete, a řemeslníci z vašeho oboru a kraje se vám ozvou sami. Bez registrace – zadání trvá pár minut.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/poptavky/nova" className="btn-primary min-h-14 px-7 text-[18px]">Zadat poptávku zdarma</Link>
            <Link href="/poptavky" className="btn min-h-14 border border-white/30 px-6 text-[17px] text-white hover:bg-white/10">Prohlédnout poptávky{total > 0 ? ` (${total})` : ""}</Link>
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-1.5 text-[14px] text-white/70" aria-label="Proč zadat poptávku na iRemeslo.cz">
            <li><span className="text-accent" aria-hidden="true">✓ </span>Zdarma a bez registrace</li>
            <li><span className="text-accent" aria-hidden="true">✓ </span>Kontakt uvidí jen firmy s IČO ověřeným v ARES</li>
            <li><span className="text-accent" aria-hidden="true">✓ </span>Nabídky porovnáte na jednom místě</li>
          </ul>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5">
        <section className="relative -mt-12 sm:-mt-14" aria-labelledby="poptavky">
          <div className="card overflow-hidden shadow-[0_20px_50px_rgba(5,38,76,0.18)]">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 pb-3 pt-5 sm:px-5">
              <div>
                <h2 id="poptavky" className="font-display text-[22px] font-extrabold">Nejnovější poptávky</h2>
                <p className="text-[14px] text-muted">Posledních {HOME_INQUIRIES} zakázek z různých oborů – pro řemeslníky i firmy.</p>
              </div>
              {total > 0 && <Link href="/poptavky" className="text-[14px] font-semibold text-accent-ink hover:underline">Všechny poptávky ({total}) →</Link>}
            </div>
            {latest.length > 0 && (
              <ul className="divide-y divide-line" data-testid="nejnovejsi-poptavky">
                {latest.map((q) => <InquiryRow key={q.id} q={q} />)}
              </ul>
            )}
            {latest.length === 0 && demo.length === 0 && (
              <div className="px-5 py-6 text-center">
                <p className="text-muted">Zatím tu není žádná skutečná poptávka. Buďte první – zadání trvá pár minut.</p>
                <Link href="/poptavky/nova" className="btn-ghost mt-3">Zadat první poptávku</Link>
              </div>
            )}
            {demo.length > 0 && (
              <>
                <p className="border-y border-line bg-paper px-4 py-2 text-[13px] text-muted sm:px-5">
                  <strong className="text-ink">Ukázky</strong> – takto budou poptávky vypadat. Nejde o skutečné zakázky.
                </p>
                <ul className="divide-y divide-line" data-testid="ukazky-poptavek">
                  {demo.map((q) => <InquiryRow key={q.id} q={q} />)}
                </ul>
              </>
            )}
          </div>
        </section>

        <section className="pt-14" aria-labelledby="jak">
          <h2 id="jak" className="font-display text-[26px] font-extrabold sm:text-[30px]">Jak funguje poptávka</h2>
          <Steps label="Zákazník nebo SVJ" steps={CUSTOMER_STEPS} />
          <Steps label="Řemeslník nebo firma" steps={TRADESMAN_STEPS} />
        </section>

        <section className="pt-14" aria-labelledby="pro-koho">
          <p className="text-[13px] font-bold uppercase tracking-wider text-accent-ink">Jedna platforma. Tři řešení.</p>
          <h2 id="pro-koho" className="mt-1 font-display text-[26px] font-extrabold leading-tight sm:text-[32px]">Pro koho je iRemeslo</h2>
          <p className="mb-6 mt-2 max-w-3xl text-[16px] leading-relaxed text-muted">
            Digitální platforma pro řemeslníky, firmy a správu bytových domů. Vyberte si řešení, které odpovídá tomu, co potřebujete.
          </p>
          <ProductCards headingLevel={3} />
          <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-1.5 text-[14px] text-muted" aria-label="Proč iRemeslo.cz">
            <li><span className="text-ok" aria-hidden="true">✓ </span>3 měsíce zdarma, bez platební karty</li>
            <li><span className="text-ok" aria-hidden="true">✓ </span>Data v EU, každá firma zvlášť</li>
            <li><span className="text-ok" aria-hidden="true">✓ </span>Česká firma a podpora</li>
          </ul>
        </section>

        <section className="pt-14" aria-labelledby="platforma">
          <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr] lg:items-center">
            <div>
              <h2 id="platforma" className="font-display text-[26px] font-extrabold leading-tight sm:text-[32px]">Řešení, která do sebe zapadají</h2>
              <p className="mt-3 text-[16px] leading-relaxed text-muted">
                iRemeslo propojuje řemeslníky, firmy a správce bytových domů. Každý má vlastní prostředí přizpůsobené své práci –
                a všechna tři do sebe zapadají: poptávka na opravu se dostane k řemeslníkům z oboru, ti pošlou nabídku
                a celá zakázka až po fakturu zůstane na jednom místě.
              </p>
              <p className="mt-3 text-[14px] text-muted">iRemeslo SVJ je v betaverzi zdarma: závady přes QR kód, opravy, poptávky a revize s upozorněním.</p>
            </div>
            <ol className="grid gap-3 sm:grid-cols-3" aria-label="Jak řešení spolupracují">
              {ECOSYSTEM.map((e, i) => (
                <li key={e.who} className="card relative p-4">
                  <span className="num flex size-7 items-center justify-center rounded-full bg-ink text-[13px] font-bold text-white" aria-hidden="true">{i + 1}</span>
                  <p className="mt-2 font-display text-[17px] font-bold">{e.who}</p>
                  <p className="mt-1 text-[14px] leading-relaxed text-muted">{e.what}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="pt-14" aria-labelledby="proces">
          <h2 id="proces" className="font-display text-[26px] font-extrabold sm:text-[30px]">Od poptávky až po zaplacení a zisk</h2>
          <p className="mt-1 max-w-3xl text-[16px] text-muted">Celou zakázku vedete v jedné aplikaci – na telefonu i na počítači. Nic nepřepisujete z jednoho programu do druhého.</p>
          <ol className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PROCESS.map((s, i) => (
              <li key={s.title} className={`card p-4 ${i === PROCESS.length - 1 ? "bg-accent-soft" : ""}`}>
                <span className="num flex size-7 items-center justify-center rounded-full bg-accent text-[14px] font-bold text-ink" aria-hidden="true">{i + 1}</span>
                <p className="mt-2 font-semibold leading-snug">{s.title}</p>
                <p className="mt-1 text-[14px] leading-relaxed text-muted">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="pt-14" aria-labelledby="ukazky">
          <h2 id="ukazky" className="font-display text-[26px] font-extrabold sm:text-[30px]">Jak to vypadá v aplikaci</h2>
          <p className="mt-1 text-[16px] text-muted">Skutečné obrazovky (testovací firma se smyšlenými údaji).</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SHOTS.map((s) => (
              <figure key={s.src} className="card overflow-hidden">
                <a href={s.src} target="_blank" rel="noopener" className="block aspect-[4/3] overflow-hidden border-b border-line bg-paper" aria-label={`${s.caption} – zobrazit celou obrazovku`}>
                  <Image src={s.src} alt={s.alt} width={s.width} height={s.height} sizes="(min-width: 1024px) 270px, (min-width: 640px) 50vw, 100vw" className="h-full w-full object-cover object-top" />
                </a>
                <figcaption className="px-4 py-3 text-[14px] font-semibold">{s.caption}</figcaption>
              </figure>
            ))}
          </div>
          <Link href="/jak-to-funguje" className="mt-4 inline-block font-semibold text-accent-ink underline">Projít aplikaci krok za krokem →</Link>
        </section>

        <section className="pt-14" aria-labelledby="cena">
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-4 bg-accent-soft p-5 sm:p-6">
              <div className="max-w-2xl">
                <h2 id="cena" className="font-display text-[24px] font-extrabold leading-tight sm:text-[28px]">3 měsíce zdarma se vším</h2>
                <p className="mt-1 text-[15px] text-muted">
                  Bez platební karty a bez závazků. Zkušební období se samo nezmění v placené – na konci si vyberete tarif, nebo účet zůstane jen pro čtení a data si stáhnete.
                </p>
              </div>
              <Link href="/prihlaseni?rezim=registrace" className="btn-primary">Vyzkoušet zdarma</Link>
            </div>
            <ul className="grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              {PLANS.map((p) => (
                <li key={p.id} className="flex flex-col p-5">
                  <h3 className="font-display text-[18px] font-bold">{p.name}{p.recommended && <span className="ml-2 rounded-full bg-accent px-2 py-0.5 align-middle text-[11px] font-bold text-ink">Doporučujeme</span>}</h3>
                  <p className="mt-2 font-display text-[26px] font-extrabold leading-none">
                    <span className="num">{kc(p.month)} Kč</span><span className="text-[15px] font-semibold text-muted"> / měsíc</span>
                  </p>
                  <p className="num mt-1 text-[13px] text-muted">bez DPH · {kc(withVat(p.month))} Kč s DPH</p>
                  <p className="mt-2 text-[15px]">{p.note} · {p.users}</p>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-3 text-[14px] text-muted">
            Zákazníci a SVJ zadávají poptávky vždy zdarma. <Link href="/cenik" className="font-semibold text-accent-ink underline">Celý ceník a srovnání tarifů →</Link>
          </p>
        </section>

        <section className="pt-14" aria-labelledby="bezpecnost">
          <h2 id="bezpecnost" className="font-display text-[26px] font-extrabold sm:text-[30px]">Bezpečnost dat</h2>
          <p className="mt-1 text-[16px] text-muted">Svěřujete nám zakázky, ceny a faktury. Takhle s nimi zacházíme.</p>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {SECURITY.map((x) => (
              <li key={x.title} className="card p-5">
                <h3 className="font-display text-[17px] font-bold"><span className="text-ok" aria-hidden="true">✓ </span>{x.title}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{x.text}</p>
              </li>
            ))}
          </ul>
          <Link href="/bezpecnost-dat" className="mt-4 inline-block font-semibold text-accent-ink underline">Kdo data zpracovává a co se s nimi stane, když skončíte →</Link>
        </section>

        <section className="pt-14" aria-labelledby="otazky">
          <h2 id="otazky" className="mb-3 font-display text-[26px] font-extrabold sm:text-[30px]">Časté otázky</h2>
          <FaqList items={faq} />
          <Link href="/caste-otazky" className="mt-3 inline-block font-semibold text-accent-ink underline">Všechny otázky →</Link>
        </section>
      </div>

      <section className="mt-14 bg-ink text-white" aria-labelledby="zacit">
        <div className="mx-auto max-w-6xl px-5 py-10">
          <h2 id="zacit" className="font-display text-[24px] font-extrabold sm:text-[28px]">Vyberte si řešení</h2>
          <div className="mt-5 flex flex-wrap gap-3">
            {PRODUCTS.map((p) => (
              <Link key={p.id} href={p.href} className={p.status === "planned" ? "btn border border-white/25 text-white hover:bg-white/10" : "btn bg-white text-ink hover:bg-white/90"}>
                {p.cta}
              </Link>
            ))}
            <Link href="/poptavky/nova" className="btn-primary">Zadat poptávku zdarma</Link>
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
