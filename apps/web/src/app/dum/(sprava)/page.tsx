import type { Metadata } from "next";
import Link from "next/link";
import { formatCzk } from "@iremeslo/core";
import { requireSvj, svjBuildings } from "@/lib/svj";
import { createClient } from "@/lib/supabase/server";
import { toHundredths } from "@/lib/money";
import { SITE_URL } from "@/lib/site";
import { CopyLink } from "../CopyLink";
import { HowItWorks, type HowStep } from "@/components/HowItWorks";

/** Krátce, jak iRemeslo funguje pro SVJ – od hlášení závady po zaplacenou opravu. */
const HOW_SVJ: HowStep[] = [
  { title: "Obyvatelé hlásí závady", text: "Vyvěste ve vchodu plakát s QR kódem. Vlastníci a nájemníci přes něj nahlásí závadu i s fotkou, bez registrace. Každé hlášení vám přijde e-mailem." },
  { title: "Ze závady oprava", text: "U závady založíte opravu a jedním formulářem poptáte řemeslníky z okolí. Nabídky porovnáte a vyberete.", href: "/dum/zavady", link: "Závady" },
  { title: "Byty a vlastníci", text: "Zapište jednotky, podíly a vlastníky – závadu pak přiřadíte k bytu a rozpočet se rozpočítá podle podílů.", href: "/dum/jednotky", link: "Jednotky" },
  { title: "Revize a peníze", text: "Revize hlídáme a připomeneme 30 a 7 dní předem. Náklady, příjmy a rozpočet domu máte na jednom místě.", href: "/dum/revize", link: "Revize" },
];

export const metadata: Metadata = { title: "Přehled" };

type Overview = { units: number; people: number; defects_open: number; defects_new: number; repairs_active: number; repairs_unpaid: string; revisions_overdue: number; revisions_soon: number;
  year: number; costs_year: string; income_year: string; plan_costs_year: string };

export default async function DumHome({ searchParams }: { searchParams: Promise<{ vitejte?: string }> }) {
  const svj = await requireSvj();
  const supabase = await createClient();
  const [{ data }, buildings, sp] = await Promise.all([supabase.rpc("svj_overview", { p_svj: svj.id }), svjBuildings(svj.id), searchParams]);
  const o = data as Overview;
  const tiles = [
    { href: "/dum/zavady", label: "Otevřené závady", value: o.defects_open, note: o.defects_new ? `${o.defects_new} nových` : "žádná nová", hot: o.defects_new > 0 },
    { href: "/dum/opravy", label: "Rozběhnuté opravy", value: o.repairs_active, note: toHundredths(o.repairs_unpaid) ? `k zaplacení ${formatCzk(toHundredths(o.repairs_unpaid))}` : "nic k zaplacení", hot: false },
    { href: "/dum/revize", label: "Revize do 60 dní", value: o.revisions_soon, note: o.revisions_overdue ? `${o.revisions_overdue} po termínu!` : "nic po termínu", hot: o.revisions_overdue > 0 },
    { href: "/dum/jednotky", label: "Jednotky", value: o.units, note: `${o.people} vlastníků a nájemníků`, hot: false },
  ];
  const costs = toHundredths(o.costs_year), income = toHundredths(o.income_year), plan = toHundredths(o.plan_costs_year);
  const used = plan > 0 ? Math.round((costs / plan) * 100) : null;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[26px] font-extrabold">{svj.name}</h1>
        <p className="text-[14px] text-muted">Betaverze zdarma · cenu oznámíme dopředu, než začne platit.</p>
      </div>
      {sp.vitejte && (
        <div className="card border-accent/40 bg-accent-soft/40 p-5" data-testid="svj-vitejte">
          <h2 className="font-display text-[18px] font-extrabold">Společenství je založené. Co dál:</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-[15px]">
            <li>Vyvěste ve vchodu <strong>plakát s QR kódem</strong> – vlastníci a nájemníci přes něj hlásí závady i s fotkou, bez registrace.</li>
            <li>Doplňte <Link href="/dum/jednotky" className="font-semibold text-accent-ink underline">jednotky a vlastníky</Link>.</li>
            <li>Zapište <Link href="/dum/revize" className="font-semibold text-accent-ink underline">revize</Link> – upozorníme vás e-mailem 30 a 7 dní předem.</li>
          </ol>
        </div>
      )}
      {!sp.vitejte && <HowItWorks id="svj" title="Jak iRemeslo funguje pro SVJ" steps={HOW_SVJ} />}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((x) => (
          <Link key={x.href} href={x.href} className="card p-4 hover:border-ink/30">
            <span className="block text-[13px] font-semibold text-muted">{x.label}</span>
            <span className="num block font-display text-[30px] font-extrabold">{x.value}</span>
            <span className={`block text-[13px] ${x.hot ? "font-semibold text-warn" : "text-muted"}`}>{x.note}</span>
          </Link>
        ))}
      </div>
      <Link href="/dum/rozpocet" className="card block p-5 hover:border-ink/30" data-testid="prehled-naklady">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-[18px] font-extrabold">Hospodaření {o.year}</h2>
          <span className="text-[13px] font-semibold text-accent-ink">Rozpočet →</span>
        </div>
        <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div><dt className="text-[13px] text-muted">Náklady</dt><dd className="num font-display text-[20px] font-extrabold">{formatCzk(costs)}</dd></div>
          <div><dt className="text-[13px] text-muted">Příjmy</dt><dd className="num font-display text-[20px] font-extrabold">{formatCzk(income)}</dd></div>
          <div><dt className="text-[13px] text-muted">Plán nákladů</dt><dd className="num font-display text-[20px] font-extrabold">{plan ? formatCzk(plan) : "—"}</dd></div>
        </dl>
        {used !== null ? (
          <>
            <span className="mt-3 block h-2 overflow-hidden rounded-full bg-line" aria-hidden><span className={`block h-full rounded-full ${used > 100 ? "bg-warn" : "bg-accent"}`} style={{ width: `${Math.min(used, 100)}%` }} /></span>
            <p className={`mt-1 text-[13px] ${used > 100 ? "font-semibold text-warn" : "text-muted"}`}>Vyčerpáno {used} % ročního plánu nákladů.</p>
          </>
        ) : <p className="mt-2 text-[13px] text-muted">Rozpočet na letošní rok zatím není – nastavte ho a uvidíte čerpání.</p>}
      </Link>
      <section className="card p-5">
        <h2 className="font-display text-[18px] font-extrabold">Hlášení závad bez registrace</h2>
        <p className="mt-1 text-[14px] text-muted">Odkaz pošlete vlastníkům e-mailem nebo vytiskněte plakát s QR kódem do vchodu. Každé hlášení vám přijde e-mailem.</p>
        <div className="mt-3 space-y-4">
          {buildings.map((b) => (
            <div key={b.id}>
              <p className="mb-1 text-[14px] font-semibold">{b.name}{b.name !== b.street ? ` – ${b.street}` : ""}, {b.city}{!b.report_enabled && <span className="ml-2 text-warn">(hlášení vypnuto)</span>}</p>
              <CopyLink url={`${SITE_URL}/zavada/${b.report_token}`} />
              <Link href={`/dum/plakat/${b.id}`} className="mt-2 inline-block text-[14px] font-semibold text-accent-ink">Vytisknout plakát s QR kódem →</Link>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
