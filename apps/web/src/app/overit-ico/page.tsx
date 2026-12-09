import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { checkIco, searchAres, type SearchResult } from "@/lib/ico-check";
import { IcoResult as Result, formatCzDate as date } from "@/components/IcoResult";

const TITLE = "Ověřit firmu a řemeslníka podle IČO nebo názvu";
const DESCRIPTION = "Vyhledejte firmu v celém ARES podle IČO nebo názvu a ověřte si ji: existuje, je plátce DPH, má potřebnou živnost a není v insolvenci? Zdarma a bez registrace.";

export async function generateMetadata({ searchParams }: PageProps<"/overit-ico">): Promise<Metadata> {
  const sp = await searchParams;
  const q = sp.ico ?? sp.nazev;
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: "/overit-ico" },
    // výsledky pro konkrétní IČO se neindexují (osobní údaje živnostníků, nekonečno stránek)
    robots: q ? { index: false, follow: true } : undefined,
  };
}

const ERRORS = {
  invalid: "Toto IČO není platné – má 8 číslic a kontrolní číslici. Zkontrolujte ho prosím (najdete ho na nabídce, faktuře nebo webu firmy).",
  not_found: "Firmu s tímto IČO jsme v ARES nenašli. Pokud vám ho řemeslník dal, zeptejte se ho na správné IČO.",
  unavailable: "ARES (registr ministerstva financí) teď neodpovídá. Zkuste to prosím za chvíli.",
  limit: "Ověřili jste teď hodně firem najednou. Další zkuste prosím za pár minut.",
} as const;

export default async function OveritIcoPage({ searchParams }: PageProps<"/overit-ico">) {
  const sp = await searchParams;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  // jedno pole: 6–8 číslic = IČO, jinak název firmy
  const input = (str(sp.ico) || str(sp.nazev)).trim().slice(0, 80);
  const city = str(sp.obec).trim().slice(0, 60);
  const digits = input.replace(/\s+/g, "");
  const isIco = /^\d{1,8}$/.test(digits);
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "neznámá";
  const result = input && isIco ? await checkIco(digits, ip) : null;
  const found = input && !isIco ? await searchAres(input, city, ip) : null;

  return (
    <main>
      <JsonLd trail={[["Ověřit IČO", "/overit-ico"]]} />
      <SiteHeader current="overit-ico" />
      <header className="bg-ink text-white">
        <div className="mx-auto max-w-3xl px-5 pb-10 pt-8 sm:pt-12">
          <p className="text-[13px] font-bold uppercase tracking-wider text-accent">Zdarma a bez registrace</p>
          <h1 className="mt-2 font-display text-[32px] font-extrabold leading-[1.08] tracking-tight sm:text-[46px]">
            Ověřte si řemeslníka <span className="text-accent">podle IČO</span>
          </h1>
          <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-white/80 sm:text-[18px]">
            Hledejte v celém ARES podle IČO nebo názvu. Než zaplatíte zálohu: existuje firma, má živnost na vaši práci, je plátce DPH a není v insolvenci?
          </p>
          <form action="/overit-ico" method="get" className="mt-6 grid max-w-2xl gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto]" role="search" aria-label="Vyhledat firmu v ARES">
            <div>
              <label htmlFor="ico" className="mb-1 block text-[13px] font-semibold text-white/70">IČO nebo název firmy</label>
              <input id="ico" name="ico" defaultValue={input} autoComplete="off" required maxLength={80} placeholder="např. 12345678 nebo Novák elektro"
                className="min-h-14 w-full rounded-xl border border-white/20 bg-white px-4 text-[18px] text-ink placeholder:text-muted" />
            </div>
            <div>
              <label htmlFor="obec" className="mb-1 block text-[13px] font-semibold text-white/70">Obec <span className="font-normal">(nepovinné)</span></label>
              <input id="obec" name="obec" defaultValue={city} autoComplete="off" maxLength={60} placeholder="např. Brno"
                className="min-h-14 w-full rounded-xl border border-white/20 bg-white px-4 text-[18px] text-ink placeholder:text-muted" />
            </div>
            <button type="submit" className="btn-primary min-h-14 self-end px-7 text-[18px]">Hledat</button>
          </form>
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-8 px-5 py-8">
        {result && !result.ok && (
          <p role="alert" data-testid="ico-chyba" className="rounded-xl border border-accent/40 bg-accent-soft p-4 text-[16px]">{ERRORS[result.reason]}</p>
        )}
        {result?.ok && <Result c={result.check} />}
        {found && <Found r={found} />}

        <section aria-labelledby="na-co" className="space-y-3">
          <h2 id="na-co" className="font-display text-[24px] font-extrabold">Na co se při ověření dívat</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {[
              ["Živnost na vaši práci", "Elektro, plyn, komíny nebo stavby jsou vázané či řemeslné živnosti – řemeslník je musí mít, jinak práci nesmí dělat."],
              ["Plátce DPH", "Plátce připočítá k ceně DPH (u bytů obvykle 12 %). Ptejte se, zda je cena v nabídce s DPH, nebo bez."],
              ["Insolvence a zánik", "Firmě v insolvenci nebo zaniklé firmě zálohu neposílejte. Záznam si ověřte v insolvenčním rejstříku."],
              ["Smlouva a nabídka", "Cenu, termín a záruku mějte písemně. Ověřené firmy na iRemeslu posílají nabídku i smlouvu o dílo elektronicky."],
            ].map(([t, d]) => (
              <li key={t} className="card p-4"><h3 className="font-bold">{t}</h3><p className="mt-1 text-[15px] text-muted">{d}</p></li>
            ))}
          </ul>
          <p className="text-[13px] text-muted">Údaje pocházejí z registru ARES (Ministerstvo financí) a z živnostenského rejstříku. Neukládáme je a nic neříkají o kvalitě práce.</p>
        </section>

        <section className="card flex flex-wrap items-center justify-between gap-4 bg-accent-soft p-5" aria-labelledby="hledate">
          <div>
            <h2 id="hledate" className="font-display text-[20px] font-extrabold">Hledáte řemeslníka?</h2>
            <p className="text-[15px] text-muted">Zadejte poptávku zdarma – kontakt uvidí jen firmy s IČO ověřeným v ARES.</p>
          </div>
          <Link href="/poptavky/nova" className="btn-primary">Zadat poptávku zdarma</Link>
        </section>
      </div>
      <SiteFooter />
    </main>
  );
}

const SEARCH_ERRORS = {
  short: "Napište aspoň 3 písmena názvu firmy, nebo celé IČO.",
  too_many: "Takových firem je v ARES přes tisíc. Upřesněte název nebo doplňte obec.",
  unavailable: ERRORS.unavailable,
  limit: ERRORS.limit,
} as const;

function Found({ r }: { r: SearchResult }) {
  if (!r.ok) return <p role="alert" data-testid="ico-chyba" className="rounded-xl border border-accent/40 bg-accent-soft p-4 text-[16px]">{SEARCH_ERRORS[r.reason]}</p>;
  if (r.items.length === 0) return <p role="alert" data-testid="ico-chyba" className="rounded-xl border border-accent/40 bg-accent-soft p-4 text-[16px]">Žádnou firmu s takovým názvem jsme v ARES nenašli. Zkuste kratší název nebo jinou obec.</p>;
  return (
    <section className="card overflow-hidden" aria-labelledby="nalezeno" data-testid="ico-hledani">
      <h2 id="nalezeno" className="border-b border-line px-5 py-3 font-display text-[18px] font-extrabold">
        Nalezeno v ARES: <span className="num">{r.total}</span>{r.total > r.items.length ? ` – ukazujeme prvních ${r.items.length}, upřesněte název nebo obec` : ""}
      </h2>
      <ul className="divide-y divide-line">
        {r.items.map((f) => (
          <li key={f.ico}>
            <Link href={`/overit-ico?ico=${f.ico}`} prefetch={false} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-paper">
              <span className="min-w-0">
                <span className="block font-semibold">{f.name}</span>
                <span className="num block text-[14px] text-muted">IČO {f.ico}{f.city ? ` · ${f.city}` : ""}{f.ended ? ` · zaniklá ${date(f.ended)}` : ""}</span>
              </span>
              <span className="shrink-0 font-semibold text-accent-ink">Ověřit →</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
