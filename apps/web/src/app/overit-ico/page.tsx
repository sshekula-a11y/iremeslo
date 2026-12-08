import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { KIND_LABEL } from "@iremeslo/core";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { checkIco, type IcoCheck } from "@/lib/ico-check";

const TITLE = "Ověřit řemeslníka podle IČO zdarma";
const DESCRIPTION = "Než zaplatíte zálohu, ověřte si řemeslníka: existuje firma, je plátce DPH, má potřebnou živnost a není v insolvenci? Údaje z ARES zdarma a bez registrace.";

export async function generateMetadata({ searchParams }: PageProps<"/overit-ico">): Promise<Metadata> {
  const q = (await searchParams).ico;
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: "/overit-ico" },
    // výsledky pro konkrétní IČO se neindexují (osobní údaje živnostníků, nekonečno stránek)
    robots: q ? { index: false, follow: true } : undefined,
  };
}

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("cs-CZ") : null);
function years(iso: string | null) {
  if (!iso) return null;
  const y = Math.floor((Date.now() - new Date(iso).getTime()) / (365.25 * 24 * 3600 * 1000));
  return y < 1 ? "méně než rok" : y === 1 ? "1 rok" : y < 5 ? `${y} roky` : `${y} let`;
}

const ERRORS = {
  invalid: "Toto IČO není platné – má 8 číslic a kontrolní číslici. Zkontrolujte ho prosím (najdete ho na nabídce, faktuře nebo webu firmy).",
  not_found: "Firmu s tímto IČO jsme v ARES nenašli. Pokud vám ho řemeslník dal, zeptejte se ho na správné IČO.",
  unavailable: "ARES (registr ministerstva financí) teď neodpovídá. Zkuste to prosím za chvíli.",
  limit: "Ověřili jste teď hodně firem najednou. Další zkuste prosím za pár minut.",
} as const;

export default async function OveritIcoPage({ searchParams }: PageProps<"/overit-ico">) {
  const raw = (await searchParams).ico;
  const q = typeof raw === "string" ? raw.replace(/\s+/g, "").slice(0, 12) : "";
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "neznámá";
  const result = q ? await checkIco(q, ip) : null;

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
            Než zaplatíte zálohu: existuje firma, má živnost na vaši práci, je plátce DPH a není v insolvenci?
          </p>
          <form action="/overit-ico" method="get" className="mt-6 flex max-w-xl flex-wrap gap-3" role="search" aria-label="Ověřit firmu podle IČO">
            <label htmlFor="ico" className="sr-only">IČO firmy</label>
            <input id="ico" name="ico" defaultValue={q} inputMode="numeric" autoComplete="off" required maxLength={12} placeholder="IČO, např. 12345678"
              className="num min-h-14 min-w-0 flex-1 basis-56 rounded-xl border border-white/20 bg-white px-4 text-[18px] text-ink placeholder:text-muted" />
            <button type="submit" className="btn-primary min-h-14 px-7 text-[18px]">Ověřit</button>
          </form>
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-8 px-5 py-8">
        {result && !result.ok && (
          <p role="alert" data-testid="ico-chyba" className="rounded-xl border border-accent/40 bg-accent-soft p-4 text-[16px]">{ERRORS[result.reason]}</p>
        )}
        {result?.ok && <Result c={result.check} />}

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

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 py-2.5 sm:grid-cols-[11rem_1fr] sm:gap-4">
      <dt className="text-[14px] text-muted">{label}</dt>
      <dd className="text-[16px]">{children}</dd>
    </div>
  );
}

function Result({ c }: { c: IcoCheck }) {
  const strict = c.trades.filter((t) => t.kind !== "L");
  const free = c.trades.filter((t) => t.kind === "L");
  const freeFields = free.flatMap((t) => t.fields);
  return (
    <section className="card overflow-hidden" aria-labelledby="vysledek" data-testid="ico-vysledek">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-5">
        <div>
          <h2 id="vysledek" className="font-display text-[22px] font-extrabold leading-tight">{c.name}</h2>
          <p className="num text-[14px] text-muted">IČO {c.ico}{c.person ? " · podnikající fyzická osoba" : ""}</p>
        </div>
        {c.ended
          ? <span className="rounded-full bg-warn-soft px-3 py-1 text-[14px] font-bold text-warn">Zaniklá {date(c.ended)}</span>
          : c.insolvency
            ? <span className="rounded-full bg-warn-soft px-3 py-1 text-[14px] font-bold text-warn">⚠ V insolvenci</span>
            : <span className="rounded-full bg-ok-soft px-3 py-1 text-[14px] font-bold text-ok">✓ Existuje</span>}
      </div>
      <dl className="divide-y divide-line px-5">
        <Row label={c.person ? "Obec sídla" : "Sídlo"}>{c.address || "neuvedeno"}</Row>
        {c.founded && <Row label="Podniká od">{date(c.founded)} <span className="text-muted">({years(c.founded)})</span></Row>}
        <Row label="DPH">{c.vatPayer ? <>Plátce DPH{c.dic ? <span className="num text-muted"> · {c.dic}</span> : null}</> : "Neplátce DPH"}</Row>
        <Row label="Insolvence">
          {c.insolvency
            ? <span className="font-semibold text-warn" data-testid="ico-insolvence">⚠ Má záznam v insolvenčním rejstříku – podrobnosti ověřte na <a href="https://isir.justice.cz/isir/common/index.do" target="_blank" rel="noopener" className="underline">isir.justice.cz</a></span>
            : <span><span className="text-ok" aria-hidden="true">✓ </span>Bez platného záznamu v insolvenčním rejstříku</span>}
        </Row>
        <Row label="Živnosti">
          {c.tradesStatus === "unavailable" && <span className="text-muted">Živnostenský rejstřík teď neodpovídá – zkuste to později.</span>}
          {c.tradesStatus === "none" && <span className="text-muted">V živnostenském rejstříku nemá žádnou živnost{c.person ? "." : " (firmy mohou podnikat i na základě jiného oprávnění)."}</span>}
          {c.tradesStatus === "ok" && c.trades.length === 0 && <span className="text-muted">Žádná aktivní živnost (všechny jsou zrušené nebo přerušené).</span>}
          {c.tradesStatus === "ok" && c.trades.length > 0 && (
            <div className="space-y-2" data-testid="ico-zivnosti">
              {strict.length > 0 && (
                <ul className="space-y-1">
                  {strict.map((t) => <li key={t.kind + t.name}><span className="font-semibold">{t.name}</span> <span className="text-[13px] text-muted">({KIND_LABEL[t.kind]})</span></li>)}
                </ul>
              )}
              {freeFields.length > 0 && (
                <details>
                  <summary className="cursor-pointer font-semibold">Volná živnost – {freeFields.length} {freeFields.length === 1 ? "obor" : freeFields.length < 5 ? "obory" : "oborů"}</summary>
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[14px] text-muted">{freeFields.map((f) => <li key={f}>{f}</li>)}</ul>
                </details>
              )}
            </div>
          )}
        </Row>
      </dl>
      <p className="border-t border-line bg-paper px-5 py-3 text-[13px] text-muted">
        Zdroj: ARES a živnostenský rejstřík k dnešnímu dni ·{" "}
        <a href={`https://ares.gov.cz/ekonomicke-subjekty?ico=${c.ico}`} target="_blank" rel="noopener" className="font-semibold text-accent-ink underline">Detail v ARES</a>
      </p>
      <p className="border-t border-line px-5 py-3 text-[14px]">
        Je to vaše firma? <Link href="/pro-remeslniky" className="font-semibold text-accent-ink underline">Získávejte zakázky přes iRemeslo – 30 dní zdarma →</Link>
      </p>
    </section>
  );
}
