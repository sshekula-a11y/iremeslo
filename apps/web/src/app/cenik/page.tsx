import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { SOFTWARE_APP } from "@/lib/seo";
import { ADD_FIRM_BENEFITS } from "@/components/AddFirmCta";
import { COMPARISON, PLANS, PRICE_FROM, VAT_PCT, kc, withVat } from "@/lib/pricing";

export const metadata: Metadata = {
  title: "Ceník",
  description: `Firemní profil zdarma natrvalo. Aplikace: 3 měsíce zdarma se vším bez platební karty, pak tarif Start od ${PRICE_FROM} Kč, Profi 499 Kč nebo Firma 990 Kč měsíčně bez DPH. Platba převodem na fakturu, zrušení kdykoli.`,
  alternates: { canonical: "/cenik" },
};

/** Co je v ceně každého tarifu – jen funkce, které aplikace opravdu má. */
const FEATURES = [
  "Zakázky s výpočtem nákladů, zisku a marže",
  "Cenové nabídky v PDF s vaším logem",
  "Faktury, zálohové faktury, daňové doklady k platbě a opravné doklady",
  "Export faktur pro účetní v ZIP (PDF + ISDOC) a převzetí faktur z jiného programu",
  "Smlouva o dílo, dodatek, předávací protokol, dodací list a reklamační protokol",
  "Podpis prstem na místě i na dálku přes odkaz",
  "Upomínky, předžalobní výzvy a pokladní doklady",
  "Kalendář a harmonogram prací",
  "Zákazníci s načtením z ARES, import a export kontaktů (vCard, Excel), ceník prací a materiálu",
  "Kontakty z veřejných poptávek (pro firmy s IČO ověřeným v ARES)",
];

const FAQ: { q: string; a: React.ReactNode }[] = [
  {
    q: "Co se stane po zkušebním období?",
    a: "Nic automaticky. Zkušební období se samo nezmění v placené a nic vám neúčtujeme. Pokud nepokračujete, účet přejde do režimu jen pro čtení – data uvidíte a stáhnete, nové doklady ale nevystavíte. Firemní profil zůstává zdarma a dál ho můžete upravovat.",
  },
  {
    q: "Jak zaplatím?",
    a: <><Link href="/kontakt?tema=predplatne" className="font-semibold text-accent-ink underline">Napište nám</Link>, jaký tarif a období chcete. Pošleme fakturu a zaplatíte převodem předem. Platební kartu nepotřebujete.</>,
  },
  {
    q: "Platím něco navíc?",
    a: `Ne. Za doklady ani zakázky se nic nepřiplácí. Ceny jsou bez DPH, k ceně připočteme DPH ${VAT_PCT} % – na faktuře ho jako plátci DPH uplatníte v odpočtu.`,
  },
  {
    q: "Můžu předplatné zrušit?",
    a: <>Kdykoli – stačí nám <Link href="/kontakt?tema=predplatne" className="font-semibold text-accent-ink underline">napsat</Link>. Služba poběží do konce zaplaceného období. Potom máte ještě 30 dní na stažení dokladů a dat, pak je smažeme (kromě údajů, které musíme uchovat podle zákona).</>,
  },
  {
    q: "Kolik uživatelů potřebuji?",
    a: "Do počtu se počítají všichni, kdo mají ve firmě účet – majitel, kancelář i pracovníci. Zaměstnance bez účtu (jen kvůli mzdám v kalkulaci) můžete mít v každém tarifu bez omezení. Start je pro 1 uživatele, Profi až pro 5, Firma bez omezení.",
  },
  {
    q: "Můžu tarif změnit?",
    a: <>Ano, kdykoli – <Link href="/kontakt?tema=predplatne" className="font-semibold text-accent-ink underline">napište nám</Link>. Data zůstanou, i když přejdete na nižší tarif: sklad a stroje uvidíte a upravíte, nové jen nepřidáte.</>,
  },
  {
    q: "Co je zkušební období?",
    a: "3 měsíce zdarma se všemi funkcemi a bez omezení uživatelů, bez platební karty. Platí jednou pro každé IČO. Na konci si vyberete tarif, nebo účet přejde do režimu jen pro čtení.",
  },
  {
    q: "Je firemní profil opravdu zdarma?",
    a: "Ano, natrvalo a bez platební karty. Logo, popis činnosti, fotogalerie, odkaz na web, kontakt, reference a statistiky návštěvnosti získáte jen tím, že firmu přidáte. Zdarma můžete také prohlížet nové poptávky a reagovat na ně nabídkou – kontakt na zákazníka uvidíte, až si vaši nabídku vybere. Profil se zveřejní, až IČO ověříme v ARES. Platí se jen za aplikaci (zakázky, faktury, smlouvy) a za přímé kontakty z poptávek bez nabídky.",
  },
  {
    q: "Platí zákazníci za zadání poptávky?",
    a: "Ne. Zadání poptávky je pro zákazníky vždy zdarma a bez registrace. Platí jen řemeslníci za aplikaci.",
  },
];

export default function PricingPage() {
  return (
    <main>
      <JsonLd trail={[["Ceník", "/cenik"]]} nodes={[SOFTWARE_APP]} />
      <SiteHeader current="cenik" />

      <div className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
        <h1 className="font-display text-[32px] font-extrabold leading-tight sm:text-[40px]">Ceník</h1>
        <p className="mt-2 max-w-2xl text-[17px] text-muted">
          <strong className="text-ink">Firemní profil je zdarma natrvalo.</strong> Pilotní provoz: aplikaci vyzkoušejte <strong className="text-ink">3 měsíce zdarma se vším</strong> bez platební karty. Pak si vyberete tarif od{" "}
          <strong className="text-ink">{PRICE_FROM} Kč měsíčně</strong> bez DPH.
        </p>

        <section aria-labelledby="plan-zdarma" data-testid="cenik-zdarma"
          className="card mt-8 grid gap-5 border-t-4 border-t-accent p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="flex flex-col">
            <h2 id="plan-zdarma" className="font-display text-[20px] font-extrabold">Firemní profil</h2>
            <p className="text-[14px] text-muted">Přidejte svoji firmu – zákazníci vás najdou podle oboru a místa</p>
            <p className="mt-4">
              <span className="num font-display text-[36px] font-extrabold leading-none">0&nbsp;Kč</span>
              <span className="ml-1 text-[15px] font-semibold text-ok">zdarma natrvalo</span>
            </p>
            <p className="mt-1 text-[14px] text-muted">bez platební karty, i po skončení zkušebního období</p>
            <div className="mt-auto pt-5">
              <Link href="/prihlaseni?rezim=registrace" className="btn-primary w-full">Přidat firmu zdarma</Link>
            </div>
          </div>
          <ul className="grid content-start gap-2.5 text-[15px] sm:grid-cols-2">
            {ADD_FIRM_BENEFITS.map(([t, d]) => (
              <Li key={t}><strong>{t}</strong> <span className="text-muted">– {d}</span></Li>
            ))}
          </ul>
        </section>

        <h2 className="mt-10 font-display text-[24px] font-extrabold">Aplikace pro řemeslníky a firmy</h2>
        <p className="mt-1 max-w-2xl text-[15px] text-muted">Zakázky, nabídky, faktury, smlouvy a další – 3 měsíce zdarma se vším, pak jeden z tarifů.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {PLANS.map((p) => {
            const saving = p.month * 12 - p.year;
            return (
              <section key={p.id} aria-labelledby={`plan-${p.id}`}
                className={`card relative flex flex-col p-5 sm:p-6 ${p.recommended ? "border-accent ring-1 ring-accent" : ""}`}>
                {p.recommended && <p className="absolute -top-3 left-5 rounded-full bg-accent px-2.5 py-0.5 text-[12px] font-bold text-ink">Doporučujeme</p>}
                <h2 id={`plan-${p.id}`} className="font-display text-[20px] font-extrabold">{p.name}</h2>
                <p className="text-[14px] text-muted">{p.note}</p>
                <p className="mt-4">
                  <span className="num font-display text-[36px] font-extrabold leading-none">{kc(p.month)}&nbsp;Kč</span>
                  <span className="ml-1 text-[15px] text-muted">měsíčně bez DPH</span>
                </p>
                <p className="num mt-1 text-[14px] text-muted">{kc(withVat(p.month))}&nbsp;Kč s DPH</p>
                <p className="num mt-1 text-[14px] text-muted">
                  nebo {kc(p.year)}&nbsp;Kč ročně ({kc(withVat(p.year))}&nbsp;Kč s&nbsp;DPH)
                  {saving > 0 && <span className="block font-semibold text-ok">ročně ušetříte {kc(saving)}&nbsp;Kč</span>}
                </p>
                <ul className="mt-4 space-y-1.5 text-[15px]">
                  {p.points.map((x) => <Li key={x}>{x}</Li>)}
                </ul>
                <div className="mt-auto pt-5">
                  <Link href="/prihlaseni?rezim=registrace" className={`${p.recommended ? "btn-primary" : "btn-ghost"} w-full`}>
                    Vyzkoušet 3 měsíce zdarma
                  </Link>
                </div>
              </section>
            );
          })}
        </div>
        <p className="mt-3 text-[13px] text-muted">
          Ceny jsou bez DPH, DPH {VAT_PCT} % připočteme. Zkušební období platí jednou pro každé IČO. Podrobnosti v <Link href="/obchodni-podminky" className="underline">obchodních podmínkách</Link> (čl. 3, 4 a 9).
        </p>

        <section className="mt-12" aria-labelledby="srovnani">
          <h2 id="srovnani" className="font-display text-[24px] font-extrabold">Srovnání tarifů</h2>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-white">
            <table className="w-full text-left text-[13px] sm:text-[15px]">
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="p-2 font-semibold text-muted sm:p-3 sm:px-4"><span className="sr-only">Funkce</span></th>
                  {PLANS.map((p) => <th key={p.id} scope="col" className="w-[21%] p-2 text-center font-display font-bold sm:p-3">{p.name}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {COMPARISON.map(([label, ...vals]) => (
                  <tr key={label}>
                    <th scope="row" className="p-2 font-normal sm:p-3 sm:px-4">{label}</th>
                    {vals.map((v, i) => (
                      <td key={PLANS[i].id} className="p-2 text-center sm:p-3">
                        {v === true ? <Check label="ano" /> : v === false ? <span className="text-muted" aria-label="ne">–</span> : <span className="text-[12px] font-semibold sm:text-[14px]">{v}</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-12" aria-labelledby="v-cene">
          <h2 id="v-cene" className="font-display text-[24px] font-extrabold">Co je v ceně každého tarifu</h2>
          <ul className="mt-4 grid gap-x-8 gap-y-2 text-[16px] sm:grid-cols-2">
            {FEATURES.map((f) => <Li key={f}>{f}</Li>)}
          </ul>
          <Link href="/jak-to-funguje" className="mt-4 inline-block font-semibold text-accent-ink underline">Ukázky z aplikace →</Link>
        </section>

        <section className="mt-12" aria-labelledby="otazky">
          <h2 id="otazky" className="font-display text-[24px] font-extrabold">Časté otázky k platbám</h2>
          <div className="mt-4 divide-y divide-line rounded-2xl border border-line bg-white">
            {FAQ.map((f) => (
              <details key={f.q} className="group p-4 sm:px-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold">
                  {f.q}
                  <span aria-hidden="true" className="text-[20px] text-muted transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <aside className="card mt-12 flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
          <p className="text-[16px]"><strong>Hledáte řemeslníka?</strong> Zadání poptávky je zdarma a bez registrace.</p>
          <Link href="/poptavky/nova" className="btn-dark">Zadat poptávku</Link>
        </aside>
      </div>

      <SiteFooter />
    </main>
  );
}

function Li({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2">
      <svg className="mt-1 shrink-0 text-ok" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
      <span>{children}</span>
    </li>
  );
}

function Check({ label }: { label: string }) {
  return (
    <svg className="inline text-ok" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={label}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
