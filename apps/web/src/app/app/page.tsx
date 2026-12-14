import { DataLayerEvent } from "@/components/DataLayerEvent";
import Link from "next/link";
import { requireStaff } from "@/lib/data";
import type { JobStatus } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import { EVENT_KINDS, eventName, isEventKind } from "@/lib/calendar-events";
import { Icon, type IconName } from "@/components/Icon";
import { formatDate } from "@/lib/format";
import { formatPercent } from "@iremeslo/core";
import { loadJobProfits, totals } from "@/lib/profit";
import { toHundredths } from "@/lib/money";
import { addDays, todayInPrague } from "@/lib/calendar";
import { StartGuide } from "./StartGuide";
import { HowItWorks, type HowStep } from "@/components/HowItWorks";

/** Krátce, jak iRemeslo funguje pro řemeslníka – od poptávky po fakturu. */
const HOW_FIRMA: HowStep[] = [
  { title: "Poptávky vám přijdou e-mailem", text: "Podle specializací a krajů, které si nastavíte, vám pošleme nové poptávky zákazníků z vašeho okolí.", href: "/app/nastaveni#specializace", link: "Nastavit obory" },
  { title: "Odpovíte nabídkou", text: "Cenu a termín pošlete přímo tady. Zákazník porovná nabídky a vybere – dostanete e-mail.", href: "/poptavky", link: "Prohlédnout poptávky" },
  { title: "Z nabídky je zakázka", text: "Termíny v kalendáři, smlouva, předávací protokol a faktura s QR platbou – vše z jedné zakázky.", href: "/app/zakazky", link: "Zakázky" },
  { title: "Peníze pod kontrolou", text: "Účtenky vyfotíte mobilem, náklady se přiřadí k zakázce a uvidíte, kolik jste skutečně vydělali.", href: "/app/vydaje", link: "Výdaje" },
];

/** Rychlé akce – nejčastější práce na jedno klepnutí (i na telefonu). */
const QUICK: { href: string; label: string; icon: IconName }[] = [
  { href: "/app/zakazky/nova", label: "Nová zakázka", icon: "briefcase" },
  { href: "/app/zakazky/nova?cil=kalkulace", label: "Nová kalkulace", icon: "calc" },
  { href: "/app/zakazky/nova?cil=nabidka", label: "Cenová nabídka", icon: "send" },
  { href: "/app/faktury/rychla", label: "Nová faktura", icon: "file" },
  { href: "/app/zakaznici#novy-zakaznik", label: "Nový zákazník", icon: "userPlus" },
  { href: "/app/kalendar", label: "Kalendář", icon: "calendar" },
];

const kc0 = (h: number) => `${new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 0 }).format(Math.round(h / 100))} Kč`;
const plural = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n > 1 && n < 5 ? few : many}`;
const monthLabel = (ym: string, opts: Intl.DateTimeFormatOptions = { month: "long" }) =>
  new Intl.DateTimeFormat("cs-CZ", { ...opts, timeZone: "Europe/Prague" }).format(new Date(`${ym}-15T12:00:00Z`));
const lastDay = (ym: string) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).toISOString().slice(0, 10);
const shiftMonth = (ym: string, n: number) => {
  const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};

interface Upcoming { date: string; kind: "job" | "due" | "quote" | "event"; title: string; detail: string; href: string; bad?: boolean }

/**
 * Přehled podnikání: rychlé akce, co je potřeba udělat, stav zakázek a peněz, plán × skutečnost tohoto měsíce,
 * příjmy a výdaje za půl roku a nadcházející termíny. Vše ze skutečných dat firmy.
 */
export default async function Dashboard({ searchParams }: PageProps<"/app">) {
  const { firma } = await searchParams;
  const company = await requireStaff();
  const supabase = await createClient();
  const today = todayInPrague();
  const in14 = addDays(today, 14);
  const month = today.slice(0, 7);
  const firstMonth = shiftMonth(month, -5);
  const cid = company.id;

  const [
    { count: activeCount }, { count: doneCount }, { count: inquiryCount }, { data: quoteJobs }, { count: staleQuotes },
    { data: open }, { data: upcomingJobs }, { data: expiringQuotes }, { data: pays }, { data: exps }, { data: stockMin }, { count: specializationCount },
    monthJobs, { data: upcomingEvents }, { data: guideData }, { data: importedOpen },
  ] = await Promise.all([
    supabase.from("jobs").select("id", { count: "exact", head: true }).eq("company_id", cid).in("status", ["approved", "in_progress"]),
    supabase.from("jobs").select("id", { count: "exact", head: true }).eq("company_id", cid).eq("status", "done"),
    supabase.from("jobs").select("id", { count: "exact", head: true }).eq("company_id", cid).eq("status", "inquiry"),
    supabase.from("jobs").select("id").eq("company_id", cid).eq("status", "quote_sent").limit(500),
    supabase.from("jobs").select("id", { count: "exact", head: true }).eq("company_id", cid).eq("status", "quote_sent").lt("updated_at", `${addDays(today, -7)}T00:00:00Z`),
    supabase.from("documents").select("id, number, total_due, due_date, clients(name)").eq("company_id", cid)
      .in("type", ["invoice", "invoice_non_payer", "advance"]).in("status", ["issued", "sent"]),
    supabase.from("jobs").select("id, title, status, date_from, date_to, clients(name)").eq("company_id", cid)
      .not("date_from", "is", null).lte("date_from", in14).or(`date_to.gte.${today},and(date_to.is.null,date_from.gte.${today})`)
      .not("status", "in", "(rejected,paid,invoiced)").order("date_from").limit(20),
    supabase.from("documents").select("id, number, valid_until, clients(name)").eq("company_id", cid).eq("type", "quote")
      .eq("status", "sent").gte("valid_until", today).lte("valid_until", in14).limit(20),
    supabase.from("payments").select("paid_on, amount").eq("company_id", cid).gte("paid_on", `${firstMonth}-01`).lte("paid_on", lastDay(month)),
    supabase.from("expenses").select("issue_date, total").eq("company_id", cid).gte("issue_date", `${firstMonth}-01`).lte("issue_date", lastDay(month)),
    supabase.from("stock_items").select("qty, min_qty").eq("company_id", cid).not("min_qty", "is", null),
    supabase.from("provider_categories").select("category_id", { count: "exact", head: true }).eq("company_id", cid),
    loadJobProfits(company, `${month}-01`, lastDay(month)),
    supabase.from("calendar_events").select("id, day, day_to, kind, time_from, time_to, title, note, jobs(title)").eq("company_id", cid)
      .lte("day", in14).or(`day_to.gte.${today},and(day_to.is.null,day.gte.${today})`).order("day").order("time_from", { nullsFirst: true }).limit(20),
    supabase.rpc("my_alert_settings", { p_company: cid }),
    // převzaté faktury z jiného programu: nezaplacené + zaplacené v posledních 6 měsících (příjmy)
    supabase.from("imported_invoices").select("total, due_date, paid_on, payment_status").eq("company_id", cid).eq("currency", "CZK")
      .or(`payment_status.eq.unpaid,paid_on.gte.${firstMonth}-01`).limit(2000),
  ]);
  const guide = guideData as { saved?: boolean; verified?: boolean } | null;

  const m = totals(monthJobs);
  const finishedThisMonth = monthJobs.filter((j) => ["done", "invoiced", "paid"].includes(j.status)).length;
  const missingActuals = monthJobs.filter((j) => j.scenario === "actual" && j.missingActuals > 0).length;

  type OpenDoc = { id: string; number: string; total_due: string; due_date: string | null; clients: { name: string } | null };
  const openDocs = (open ?? []) as unknown as OpenDoc[];
  const imported = (importedOpen ?? []) as { total: string; due_date: string | null; paid_on: string | null; payment_status: string }[];
  const importedUnpaid = imported.filter((i) => i.payment_status === "unpaid");
  const importedOverdue = importedUnpaid.filter((i) => i.due_date && i.due_date < today);
  const unpaid = openDocs.reduce((s, d) => s + toHundredths(d.total_due), 0) + importedUnpaid.reduce((s, i) => s + toHundredths(i.total), 0);
  const overdueDocs = openDocs.filter((d) => d.due_date && d.due_date < today);
  const overdue = overdueDocs.reduce((s, d) => s + toHundredths(d.total_due), 0) + importedOverdue.reduce((s, i) => s + toHundredths(i.total), 0);
  const overdueCount = overdueDocs.length + importedOverdue.length;
  const unpaidCount = openDocs.length + importedUnpaid.length;
  const lowStock = (stockMin ?? []).filter((i) => Number(i.qty) <= Number(i.min_qty)).length;

  // Příjmy (přijaté platby) a výdaje (účtenky a přijaté faktury) po měsících, s DPH.
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(firstMonth, i));
  const cash = months.map((ym) => ({
    ym,
    income: (pays ?? []).filter((p) => p.paid_on.startsWith(ym)).reduce((s, p) => s + toHundredths(p.amount), 0)
      + imported.filter((i) => i.paid_on?.startsWith(ym)).reduce((s, i) => s + toHundredths(i.total), 0),
    spent: (exps ?? []).filter((e) => e.issue_date.startsWith(ym)).reduce((s, e) => s + toHundredths(e.total), 0),
  }));
  const now = cash[cash.length - 1]!;
  const maxCash = Math.max(1, ...cash.flatMap((c) => [c.income, c.spent]));

  const upcoming: Upcoming[] = [
    ...((upcomingJobs ?? []) as unknown as { id: string; title: string; status: JobStatus; date_from: string; date_to: string | null; clients: { name: string } | null }[]).map((j) => ({
      date: j.date_from < today ? today : j.date_from, kind: "job" as const, title: j.title,
      detail: `${j.clients?.name ?? "Bez zákazníka"} · ${formatDate(j.date_from)}${j.date_to && j.date_to !== j.date_from ? ` – ${formatDate(j.date_to)}` : ""}${j.date_from < today ? " · probíhá" : ""}`,
      href: `/app/zakazky/${j.id}`,
    })),
    ...openDocs.filter((d) => d.due_date && d.due_date >= today && d.due_date <= in14).map((d) => ({
      date: d.due_date!, kind: "due" as const, title: `Splatnost faktury ${d.number}`,
      detail: `${d.clients?.name ?? ""} · ${kc0(toHundredths(d.total_due))}`, href: `/app/doklady/${d.id}`,
    })),
    ...((expiringQuotes ?? []) as unknown as { id: string; number: string; valid_until: string; clients: { name: string } | null }[]).map((q) => ({
      date: q.valid_until, kind: "quote" as const, title: `Končí platnost nabídky ${q.number}`,
      detail: `${q.clients?.name ?? "Bez zákazníka"} · zákazník zatím nerozhodl`, href: `/app/doklady/${q.id}`,
    })),
    ...((upcomingEvents ?? []) as unknown as { id: string; day: string; day_to: string | null; kind: string; time_from: string | null; time_to: string | null; title: string | null; note: string | null; jobs: { title: string } | null }[]).map((e) => ({
      date: e.day < today ? today : e.day, kind: "event" as const, title: eventName(e),
      detail: [e.title && isEventKind(e.kind) ? EVENT_KINDS[e.kind].label : null,
        e.day_to ? `${formatDate(e.day)} – ${formatDate(e.day_to)}${e.day < today ? " · probíhá" : ""}` : null,
        e.time_from ? `${e.time_from.slice(0, 5).replace(/^0/, "")}${e.time_to ? `–${e.time_to.slice(0, 5).replace(/^0/, "")}` : ""}` : null, e.jobs?.title ?? null, e.note].filter(Boolean).join(" · ") || "Termín v kalendáři",
      href: `/app/kalendar?den=${e.day < today ? today : e.day}`,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 10);

  const todos = [
    overdueCount > 0 && { href: "/app/faktury?f=po-splatnosti", bad: true, text: `${plural(overdueCount, "faktura je", "faktury jsou", "faktur je")} po splatnosti`, action: "Poslat upomínku" },
    (doneCount ?? 0) > 0 && { href: "/app/zakazky?stav=done", text: `${plural(doneCount ?? 0, "dokončená zakázka čeká", "dokončené zakázky čekají", "dokončených zakázek čeká")} na fakturu`, action: "Vyfakturovat" },
    (inquiryCount ?? 0) > 0 && { href: "/app/zakazky?stav=inquiry", text: `${plural(inquiryCount ?? 0, "poptávka čeká", "poptávky čekají", "poptávek čeká")} na nabídku`, action: "Spočítat a poslat" },
    (staleQuotes ?? 0) > 0 && { href: "/app/zakazky?stav=quote_sent", text: `${plural(staleQuotes ?? 0, "nabídka je", "nabídky jsou", "nabídek je")} bez odpovědi déle než týden`, action: "Připomenout se" },
    missingActuals > 0 && { href: "/app/ziskovost", text: `${plural(missingActuals, "dokončená zakázka nemá", "dokončené zakázky nemají", "dokončených zakázek nemá")} zapsanou skutečnost`, action: "Doplnit" },
    lowStock > 0 && { href: "/app/sklad?nizky=1", text: `${plural(lowStock, "položka je", "položky jsou", "položek je")} ve skladu pod minimem`, action: "Doobjednat" },
  ].filter(Boolean) as { href: string; text: string; action: string; bad?: boolean }[];

  const diff = m.actualProfit - m.planProfit;

  return (
    <div className="space-y-5">
      {firma === "nova" && <DataLayerEvent name="company_registered" />}
      <div>
        <p className="text-[13px] text-muted">{company.name}</p>
        <h1 className="font-display text-[26px] font-extrabold">Přehled</h1>
      </div>

      <nav aria-label="Rychlé akce">
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {QUICK.map((q, i) => (
            <li key={q.href}>
              <Link href={q.href} className={`card flex min-h-[4.5rem] flex-col items-center justify-center gap-1 px-1 py-2.5 text-center text-[13px] font-semibold leading-tight hover:border-accent sm:text-[14px] ${i === 0 ? "border-accent bg-accent-soft" : ""}`}>
                <Icon name={q.icon} className="size-6 text-accent-ink" />
                {q.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {company.role === "owner" && <HowItWorks id="firma" title="Jak iRemeslo funguje" steps={HOW_FIRMA} />}

      {company.role === "owner" && <StartGuide specializations={specializationCount ?? 0} areaSaved={!!guide?.saved} verified={!!guide?.verified} />}

      {todos.length > 0 && (
        <section className="card" aria-labelledby="ukoly">
          <h2 id="ukoly" className="border-b border-line px-4 py-3 font-display text-[17px] font-bold">Co je potřeba udělat</h2>
          <ul className="divide-y divide-line">
            {todos.map((t) => (
              <li key={t.href}>
                <Link href={t.href} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 hover:bg-paper">
                  <span className={`text-[15px] ${t.bad ? "font-semibold text-warn" : ""}`}>{t.text}</span>
                  <span className="shrink-0 text-[14px] font-semibold text-accent-ink">{t.action} →</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Aktivní zakázky" value={String(activeCount ?? 0)} sub="odsouhlasené a probíhající" href="/app/zakazky?stav=approved" />
        <Stat label="Dokončené tento měsíc" value={String(finishedThisMonth)} sub={(doneCount ?? 0) > 0 ? `${doneCount} čeká na fakturu` : "vše vyfakturováno"} href="/app/zakazky?stav=done" />
        <Stat label="Čekající nabídky" value={String(quoteJobs?.length ?? 0)} sub={(staleQuotes ?? 0) > 0 ? `${staleQuotes} déle než týden` : "zákazník ještě nerozhodl"} href="/app/zakazky?stav=quote_sent" />
        <Stat label="Neuhrazené faktury" value={kc0(unpaid)} sub={overdue > 0 ? `po splatnosti ${kc0(overdue)}` : `${plural(unpaidCount, "faktura", "faktury", "faktur")}`} href="/app/faktury?f=nezaplacene" bad={overdue > 0} />
      </div>

      <section className="card" aria-labelledby="mesic">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
          <h2 id="mesic" className="font-display text-[17px] font-bold first-letter:uppercase">{monthLabel(month)}: obrat a zisk</h2>
          <Link href="/app/ziskovost" className="inline-flex min-h-11 items-center text-[14px] font-semibold text-accent-ink hover:underline sm:min-h-0">Ziskovost zakázek →</Link>
        </div>
        {m.count > 0 ? (
          <>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-3 px-4 py-3 sm:grid-cols-4">
              <Figure label="Obrat (skutečnost)" value={kc0(m.actualNet)} />
              <Figure label="Plánovaný zisk" value={kc0(m.planProfit)} tone={m.planProfit < 0 ? "bad" : undefined} />
              <Figure label="Skutečný zisk" value={kc0(m.actualProfit)} tone={m.actualProfit < 0 ? "bad" : "good"}
                note={diff === 0 ? "stejně jako plán" : `${diff > 0 ? "+" : "−"}${kc0(Math.abs(diff))} proti plánu`} noteBad={diff < 0} />
              <Figure label="Marže" value={m.actualNet === 0 ? "–" : formatPercent(Math.round((m.actualProfit * 10_000) / m.actualNet))} />
            </dl>
            <p className="border-t border-line px-4 py-2 text-[12px] text-muted">
              {plural(m.count, "odsouhlasená zakázka", "odsouhlasené zakázky", "odsouhlasených zakázek")} s termínem v tomto měsíci, bez DPH. Skutečnost = zapsaná spotřeba, čas a vícepráce (kde chybí, počítá se plán).
            </p>
          </>
        ) : (
          <p className="px-4 py-3 text-[14px] text-muted">Tento měsíc zatím nemáte odsouhlasenou zakázku. Jakmile zákazník nabídku přijme, uvidíte tu obrat a zisk.</p>
        )}
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
        <section className="card" aria-labelledby="penize">
          <div className="border-b border-line px-4 py-3">
            <h2 id="penize" className="font-display text-[17px] font-bold">Příjmy a výdaje</h2>
            <p className="text-[12px] text-muted">Přijaté platby faktur proti výdajům a účtenkám, s DPH.</p>
          </div>
          <dl className="grid grid-cols-3 gap-3 px-4 py-3">
            <Figure label={`Příjmy ${monthLabel(month, { month: "short" })}`} value={kc0(now.income)} tone="good" />
            <Figure label="Výdaje" value={kc0(now.spent)} />
            <Figure label="Rozdíl" value={kc0(now.income - now.spent)} tone={now.income - now.spent < 0 ? "bad" : undefined} />
          </dl>
          <div className="px-4 pb-4">
            <ul className="flex h-28 items-end gap-2" aria-label="Příjmy a výdaje za posledních 6 měsíců">
              {cash.map((c) => (
                <li key={c.ym} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${monthLabel(c.ym)}: příjmy ${kc0(c.income)}, výdaje ${kc0(c.spent)}`}>
                  <div className="flex w-full flex-1 items-end justify-center gap-0.5">
                    <span className="w-1/2 max-w-4 rounded-t bg-ok" style={{ height: `${Math.max(c.income ? 3 : 0, (c.income / maxCash) * 100)}%` }} />
                    <span className="w-1/2 max-w-4 rounded-t bg-accent" style={{ height: `${Math.max(c.spent ? 3 : 0, (c.spent / maxCash) * 100)}%` }} />
                  </div>
                  <span className="text-[11px] text-muted">{monthLabel(c.ym, { month: "short" })}</span>
                  <span className="sr-only">příjmy {kc0(c.income)}, výdaje {kc0(c.spent)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 flex gap-4 text-[12px] text-muted" aria-hidden="true">
              <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-ok align-middle" />příjmy</span>
              <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-accent align-middle" />výdaje</span>
              <Link href="/app/vydaje/novy" className="ml-auto font-semibold text-accent-ink hover:underline">+ Výdaj nebo účtenka</Link>
            </p>
          </div>
        </section>

        <section className="card" aria-labelledby="terminy">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
            <h2 id="terminy" className="font-display text-[17px] font-bold">Nadcházející termíny</h2>
            <Link href="/app/kalendar" className="inline-flex min-h-11 items-center text-[14px] font-semibold text-accent-ink hover:underline sm:min-h-0">Kalendář →</Link>
          </div>
          {upcoming.length > 0 ? (
            <ul className="divide-y divide-line">
              {upcoming.map((u, i) => (
                <li key={`${u.kind}-${u.href}-${i}`}>
                  <Link href={u.href} className="flex items-start gap-3 px-4 py-2.5 hover:bg-paper">
                    <span className={`mt-0.5 w-14 shrink-0 text-center text-[12px] font-bold leading-tight ${u.date === today ? "text-accent-ink" : "text-muted"}`}>
                      {u.date === today ? "dnes" : u.date === addDays(today, 1) ? "zítra" : formatDate(u.date).replace(/\s?\d{4}$/, "")}
                    </span>
                    <Icon name={u.kind === "due" ? "wallet" : u.kind === "quote" ? "send" : u.kind === "event" ? "calendar" : "briefcase"} className="mt-0.5 size-4 shrink-0 text-muted" />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{u.title}</span>
                      <span className="block truncate text-[13px] text-muted">{u.detail}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-4 py-8 text-center">
              <p className="text-muted">Na příštích 14 dní nemáte žádnou zakázku ani splatnost.</p>
              <Link href="/app/zakazky/nova" className="btn-ghost mt-3">Naplánovat zakázku</Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, href, bad }: { label: string; value: string; sub?: string; href: string; bad?: boolean }) {
  return (
    <Link href={href} className="card block min-w-0 px-4 py-3 hover:border-ink/30">
      <p className="text-[13px] text-muted">{label}</p>
      <p className={`num font-display text-[19px] font-extrabold leading-tight min-[390px]:text-[22px] sm:text-[26px] ${bad ? "text-warn" : ""}`}>{value}</p>
      {sub && <p className={`text-[12px] leading-snug ${bad ? "font-semibold text-warn" : "text-muted"}`}>{sub}</p>}
    </Link>
  );
}

function Figure({ label, value, tone, note, noteBad }: { label: string; value: string; tone?: "good" | "bad"; note?: string; noteBad?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className={`num truncate font-display text-[18px] font-extrabold sm:text-[22px] ${tone === "bad" ? "text-warn" : tone === "good" ? "text-ok" : ""}`}>{value}</dd>
      {note && <dd className={`text-[12px] ${noteBad ? "text-warn" : "text-muted"}`}>{note}</dd>}
    </div>
  );
}
