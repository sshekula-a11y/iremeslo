import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { NACE_FILTER, PAGE_SIZE, directoryCounts, naceLabel, okresBySlug, okresPage, okresSearch } from "@/lib/directory";

const one = (v: unknown) => (typeof v === "string" ? v : Array.isArray(v) ? String(v[0] ?? "") : "");
/** Filtr z adresy: obor (kód CZ-NACE z nabídky) a hledaný text (název nebo IČO). */
function filters(sp: Record<string, string | string[] | undefined>) {
  const obor = one(sp.obor);
  const q = one(sp.q).trim().slice(0, 80);
  return { obor: NACE_FILTER.some(([c]) => c === obor) ? obor : "", q };
}
const pageNo = (v: unknown) => Math.max(1, Math.min(1000, Number.parseInt(typeof v === "string" ? v : "1", 10) || 1));

export async function generateMetadata({ params, searchParams }: PageProps<"/adresar/[okres]">): Promise<Metadata> {
  const o = okresBySlug((await params).okres);
  if (!o) return { title: "Okres nenalezen", robots: { index: false } };
  const sp = await searchParams;
  const p = pageNo(sp.strana);
  const f = filters(sp);
  if (f.obor || f.q) return { title: `Řemeslníci a stavební firmy ${o.locative} – hledání`, robots: { index: false, follow: true }, alternates: { canonical: `/adresar/${o.slug}` } };
  return {
    title: `Řemeslníci a stavební firmy ${o.locative}${p > 1 ? ` – strana ${p}` : ""}`,
    description: `Seznam řemeslníků a stavebních firem ${o.locative}: elektrikáři, instalatéři, malíři, pokrývači, zedníci. Ověření DPH, insolvence a živností z ARES zdarma.`,
    alternates: { canonical: p > 1 ? `/adresar/${o.slug}?strana=${p}` : `/adresar/${o.slug}` },
  };
}

export default async function OkresPage({ params, searchParams }: PageProps<"/adresar/[okres]">) {
  const o = okresBySlug((await params).okres);
  if (!o) notFound();
  const sp = await searchParams;
  const p = pageNo(sp.strana);
  const f = filters(sp);
  const filtered = !!(f.obor || f.q);
  const counts = await directoryCounts();
  const total = counts.get(o.code) ?? 0;
  let items, pages: number, more = false;
  if (filtered) {
    const r = await okresSearch(o.code, f.obor || null, f.q || null, p);
    items = r.items; more = r.more; pages = r.more ? p + 1 : p;
    if (p > 1 && items.length === 0) notFound();
  } else {
    const r = await okresPage(o.code, p);
    items = r.items; pages = Math.max(1, Math.ceil(r.last / PAGE_SIZE));
    if (p > pages) notFound();
  }
  const qs = (n: number) => {
    const u = new URLSearchParams();
    if (f.obor) u.set("obor", f.obor);
    if (f.q) u.set("q", f.q);
    if (n > 1) u.set("strana", String(n));
    const t = u.toString();
    return t ? `?${t}` : "";
  };
  const href = (n: number) => `/adresar/${o.slug}${qs(n)}`;
  const near = filtered
    ? [...new Set([1, p - 1, p, p + 1])].filter((n) => n >= 1 && n <= pages)
    : [...new Set([1, p - 2, p - 1, p, p + 1, p + 2, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);

  return (
    <main>
      <JsonLd trail={[["Adresář řemeslníků", "/adresar"], [`Okres ${o.name}`, `/adresar/${o.slug}`]]} />
      <SiteHeader />
      <header className="bg-ink text-white">
        <div className="mx-auto max-w-3xl px-5 pb-8 pt-6 sm:pt-10">
          <nav aria-label="Drobečková navigace" className="text-[13px] text-white/60"><Link href="/adresar" className="hover:text-white">Adresář řemeslníků</Link> › <Link href={`/adresar#${o.krajSlug}`} className="hover:text-white">{o.kraj}</Link></nav>
          <h1 className="mt-3 font-display text-[30px] font-extrabold leading-[1.1] tracking-tight sm:text-[40px]">Řemeslníci a stavební firmy {o.locative}</h1>
          <p className="mt-2 text-[16px] text-white/80">
            {filtered
              ? <>Výsledky hledání · strana {p}</>
              : <><span className="num">{total.toLocaleString("cs-CZ")}</span> firem a živnostníků z veřejného registru · strana {p} z {pages}</>}
          </p>
        </div>
      </header>
      <div className="mx-auto max-w-3xl space-y-6 px-5 py-8">
        <form method="get" action={`/adresar/${o.slug}`} className="card grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" data-testid="adresar-filtr" role="search">
          <div>
            <label htmlFor="obor" className="label">Obor</label>
            <select id="obor" name="obor" defaultValue={f.obor} className="field">
              <option value="">Všechny obory</option>
              {NACE_FILTER.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="q" className="label">Název nebo IČO</label>
            <input id="q" name="q" type="search" defaultValue={f.q} maxLength={80} autoComplete="off" placeholder="např. Novák nebo 12345678" className="field" />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="btn-primary">Hledat</button>
            {filtered && <Link href={`/adresar/${o.slug}`} className="btn-ghost">Zrušit</Link>}
          </div>
        </form>
        {filtered && items.length === 0 && (
          <p className="card p-5 text-center text-muted" data-testid="adresar-nic">Nic jsme nenašli. Zkuste jiný obor nebo část názvu – nebo <Link href="/poptavky/nova" className="font-semibold text-accent-ink underline">zadejte poptávku</Link> a firmy se ozvou samy.</p>
        )}
        {items.length > 0 && <ul className="card divide-y divide-line overflow-hidden" data-testid="adresar-seznam">
          {items.map((f) => (
            <li key={f.ico}>
              <Link href={`/firma/${f.ico}`} prefetch={false} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-paper">
                <span className="min-w-0">
                  <span className="block font-semibold">{f.name}</span>
                  <span className="block text-[14px] text-muted">{f.obec} · {naceLabel(f.nace)}</span>
                </span>
                <span aria-hidden="true" className="text-accent-ink">→</span>
              </Link>
            </li>
          ))}
        </ul>}
        {pages > 1 && (
          <nav aria-label="Stránkování" className="flex flex-wrap items-center gap-2">
            {near.map((n, i) => (
              <span key={n} className="contents">
                {i > 0 && n - near[i - 1] > 1 && <span className="text-muted">…</span>}
                {n === p
                  ? <span aria-current="page" className="num rounded-lg bg-ink px-3 py-1.5 font-bold text-white">{n}</span>
                  : <Link href={href(n)} className="num rounded-lg border border-line px-3 py-1.5 hover:bg-paper">{n}</Link>}
              </span>
            ))}
            {(filtered ? more : p < pages) && <Link href={href(p + 1)} rel="next" className="ml-auto font-semibold text-accent-ink underline">Další strana →</Link>}
          </nav>
        )}
        <section className="card flex flex-wrap items-center justify-between gap-4 bg-accent-soft p-5">
          <div>
            <h2 className="font-display text-[20px] font-extrabold">Nechce se vám obvolávat?</h2>
            <p className="text-[15px] text-muted">Zadejte poptávku zdarma a ověření řemeslníci se ozvou sami.</p>
          </div>
          <Link href="/poptavky/nova" className="btn-primary">Zadat poptávku zdarma</Link>
        </section>
      </div>
      <SiteFooter />
    </main>
  );
}
