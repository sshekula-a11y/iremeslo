import Link from "next/link";
import type { ReactNode } from "react";
import { PRICE_FROM } from "@/lib/pricing";

/** Malý nadpis nad sekcí (tečka + velká písmena). */
export function Eyebrow({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return (
    <p className={`flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.12em] ${dark ? "text-accent" : "text-accent-ink"}`}>
      <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />{children}
    </p>
  );
}

/** Štítek „Nově“ nad hlavním nadpisem – odkaz na novinku. */
export function NewsPill({ href, label, text }: { href: string; label: string; text: string }) {
  return (
    <Link href={href} className="inline-flex max-w-full items-center gap-3 rounded-full border border-white/15 bg-white/5 py-1 pl-1 pr-4 text-[14px] text-white/85 hover:bg-white/10" data-testid="novinka">
      <span className="shrink-0 rounded-full bg-accent px-3 py-1 font-bold text-ink">{label}</span>
      <span className="truncate">{text}</span>
      <span aria-hidden="true" className="text-accent">→</span>
    </Link>
  );
}

function Svg({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-6" aria-hidden="true"><path d={d} /></svg>
  );
}

const HIGHLIGHTS = [
  { icon: "M3 8h3l2-3h8l2 3h3v11H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", title: "Účtenka z fotky", text: "Vyfoťte účtenku – dodavatele, částku i DPH přečteme za vás a započteme do nákladů zakázky." },
  { icon: "M3 17c3-1 4-6 6-6s1 5 3 5 3-6 5-6 2 3 4 3M3 21h18", title: "Podpis prstem", text: "Smlouvu o dílo nebo předávací protokol zákazník podepíše na vašem telefonu, nebo na dálku přes odkaz." },
  { icon: "M5 12l4 4L19 6", title: "Nabídka přijatá jedním klepnutím", text: "Zákazník nabídku otevře z e-mailu nebo z odkazu od vás a přijme ji. Zakázka se sama přepne a vám přijde e-mail." },
];

/** Tmavý pruh s tím, co šetří nejvíc času na stavbě. */
export function HighlightsDark() {
  return (
    <section className="bg-ink text-white" aria-labelledby="mene-psani" data-testid="mene-psani">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-5 py-14 sm:py-20 lg:grid-cols-2 lg:items-center">
        <div>
          <Eyebrow dark>Méně papírů, víc práce</Eyebrow>
          <h2 id="mene-psani" className="mt-3 font-display text-[40px] font-extrabold leading-[1.02] tracking-tight sm:text-[56px]">
            Vyfoťte.<br />Podepište.<br /><span className="text-accent">Hotovo.</span>
          </h2>
          <p className="mt-4 max-w-md text-[17px] text-white/75">Administrativu vyřídíte z telefonu přímo na zakázce – bez přepisování a bez tiskárny.</p>
        </div>
        <ul className="grid gap-4">
          {HIGHLIGHTS.map((h) => (
            <li key={h.title} className="flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-5">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-ink"><Svg d={h.icon} /></span>
              <div>
                <h3 className="font-display text-[18px] font-bold">{h.title}</h3>
                <p className="mt-1 text-[15px] leading-relaxed text-white/70">{h.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const DEVICES = [
  { icon: "M3 5h18v11H3zM8 20h8M12 16v4", title: "Počítač", text: "Stačí prohlížeč na Windows i Macu" },
  { icon: "M5 3h14v18H5zM11 18h2", title: "Tablet", text: "Víc místa, stejné ovládání" },
  { icon: "M7 2h10v20H7zM11 19h2", title: "Telefon", text: "Android i iPhone, ikona na ploše" },
];

/** Jedna kancelář na všech zařízeních + komu svěřujete data. */
export function DevicesBand({ trust }: { trust: readonly string[] }) {
  return (
    <section className="rounded-3xl bg-accent-soft px-5 py-10 text-center sm:px-10 sm:py-14" aria-labelledby="zarizeni" data-testid="zarizeni">
      <div className="flex justify-center"><Eyebrow>Vaše kancelář v cloudu</Eyebrow></div>
      <h2 id="zarizeni" className="mt-3 font-display text-[32px] font-extrabold leading-[1.05] tracking-tight sm:text-[46px]">
        Jiná obrazovka.<br /><span className="text-accent-ink">Stejná kancelář.</span>
      </h2>
      <p className="mx-auto mt-3 max-w-2xl text-[17px] text-muted">Na stavbě v telefonu, večer na počítači. Zakázky, doklady i zákazníci jsou vždy na jednom místě a pro celou partu.</p>
      <ul className="mx-auto mt-8 grid max-w-4xl gap-3 sm:grid-cols-3">
        {DEVICES.map((d) => (
          <li key={d.title} className="flex items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-sm">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-ink text-white"><Svg d={d.icon} /></span>
            <span><strong className="block font-display text-[16px]">{d.title}</strong><span className="text-[14px] text-muted">{d.text}</span></span>
          </li>
        ))}
      </ul>
      <ul className="mx-auto mt-6 flex max-w-4xl flex-wrap justify-center gap-x-6 gap-y-2 text-[14px]">
        {trust.map((t) => <li key={t}><span className="text-ok" aria-hidden="true">✓ </span>{t}</li>)}
      </ul>
      <Link href="/bezpecnost-dat" className="mt-4 inline-block text-[14px] font-semibold text-accent-ink underline">Jak chráníme vaše data →</Link>
    </section>
  );
}

const MIGRATE = [
  { title: "Stáhněte faktury z původního programu", text: "PDF, ISDOC nebo ZIP – z Fakturoidu, iDokladu, FakturaOnline, Pohody a dalších." },
  { title: "Nahrajte je do iRemeslo", text: "Faktury uložíme jako archiv i s PDF, zákazníky převezmete z Excelu nebo vCard." },
  { title: "Pokračujte s novými doklady", text: "Starý archiv máte po ruce, nové faktury jdou vlastní číselnou řadou. Pro účetní vše v ZIP." },
];

/** Přechod z jiného programu ve třech krocích. */
export function MigrateSteps() {
  return (
    <section className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:items-start" aria-labelledby="prechod" data-testid="prechod">
      <div>
        <Eyebrow>Nemusíte začínat od nuly</Eyebrow>
        <h2 id="prechod" className="mt-3 font-display text-[30px] font-extrabold leading-[1.08] tracking-tight sm:text-[38px]">
          Fakturujete jinde?<br /><span className="text-accent-ink">Vezměte si historii s sebou.</span>
        </h2>
      </div>
      <ol className="grid gap-3 sm:grid-cols-3">
        {MIGRATE.map((m, i) => (
          <li key={m.title} className="card p-5">
            <span className="num font-display text-[28px] font-extrabold text-accent">{String(i + 1).padStart(2, "0")}</span>
            <h3 className="mt-2 font-display text-[17px] font-bold leading-snug">{m.title}</h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{m.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Velká závěrečná výzva přes celou šířku. */
export function BigCta({ href = "/prihlaseni?rezim=registrace", label = "Vyzkoušet 3 měsíce zdarma", children }: { href?: string; label?: string; children?: ReactNode }) {
  return (
    <section className="border-t-4 border-accent bg-ink text-white" aria-labelledby="zaver" data-testid="zaver">
      <div className="mx-auto max-w-4xl px-5 py-16 text-center sm:py-20">
        <h2 id="zaver" className="font-display text-[36px] font-extrabold leading-[1.04] tracking-tight sm:text-[56px]">
          Dobrá práce si zaslouží<br /><span className="text-accent">dobrý program.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-[17px] text-white/75">Poptávky, zakázky, nabídky a faktury na jednom místě – v telefonu i na počítači.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href={href} className="btn-primary min-h-14 px-8 text-[18px]">{label} <span aria-hidden="true">→</span></Link>
          {children}
        </div>
        <p className="mt-4 text-[14px] text-white/60"><span className="text-accent" aria-hidden="true">✓ </span>Bez platební karty · pak od {PRICE_FROM} Kč měsíčně bez DPH</p>
      </div>
    </section>
  );
}
