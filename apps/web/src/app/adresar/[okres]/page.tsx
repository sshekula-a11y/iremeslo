import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { PAGE_SIZE, directoryCounts, naceLabel, okresBySlug, okresPage } from "@/lib/directory";

const pageNo = (v: unknown) => Math.max(1, Math.min(1000, Number.parseInt(typeof v === "string" ? v : "1", 10) || 1));

export async function generateMetadata({ params, searchParams }: PageProps<"/adresar/[okres]">): Promise<Metadata> {
  const o = okresBySlug((await params).okres);
  if (!o) return { title: "Okres nenalezen", robots: { index: false } };
  const p = pageNo((await searchParams).strana);
  return {
    title: `Řemeslníci a stavební firmy ${o.locative}${p > 1 ? ` – strana ${p}` : ""}`,
    description: `Seznam řemeslníků a stavebních firem ${o.locative}: elektrikáři, instalatéři, malíři, pokrývači, zedníci. Ověření DPH, insolvence a živností z ARES zdarma.`,
    alternates: { canonical: p > 1 ? `/adresar/${o.slug}?strana=${p}` : `/adresar/${o.slug}` },
  };
}

export default async function OkresPage({ params, searchParams }: PageProps<"/adresar/[okres]">) {
  const o = okresBySlug((await params).okres);
  if (!o) notFound();
  const p = pageNo((await searchParams).strana);
  const [{ items, last }, counts] = await Promise.all([okresPage(o.code, p), directoryCounts()]);
  const total = counts.get(o.code) ?? 0;
  const pages = Math.max(1, Math.ceil(last / PAGE_SIZE));
  if (p > pages) notFound();
  const href = (n: number) => (n > 1 ? `/adresar/${o.slug}?strana=${n}` : `/adresar/${o.slug}`);
  const near = [...new Set([1, p - 2, p - 1, p, p + 1, p + 2, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);

  return (
    <main>
      <JsonLd trail={[["Adresář řemeslníků", "/adresar"], [`Okres ${o.name}`, `/adresar/${o.slug}`]]} />
      <SiteHeader />
      <header className="bg-ink text-white">
        <div className="mx-auto max-w-3xl px-5 pb-8 pt-6 sm:pt-10">
          <nav aria-label="Drobečková navigace" className="text-[13px] text-white/60"><Link href="/adresar" className="hover:text-white">Adresář řemeslníků</Link> › <Link href={`/adresar#${o.krajSlug}`} className="hover:text-white">{o.kraj}</Link></nav>
          <h1 className="mt-3 font-display text-[30px] font-extrabold leading-[1.1] tracking-tight sm:text-[40px]">Řemeslníci a stavební firmy {o.locative}</h1>
          <p className="mt-2 text-[16px] text-white/80"><span className="num">{total.toLocaleString("cs-CZ")}</span> firem a živnostníků · strana {p} z {pages}</p>
        </div>
      </header>
      <div className="mx-auto max-w-3xl space-y-6 px-5 py-8">
        <ul className="card divide-y divide-line overflow-hidden" data-testid="adresar-seznam">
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
        </ul>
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
            {p < pages && <Link href={href(p + 1)} rel="next" className="ml-auto font-semibold text-accent-ink underline">Další strana →</Link>}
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
