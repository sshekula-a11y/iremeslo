import type { Faq } from "@/lib/faq";
import { FaqList } from "@/components/FaqList";

/** Stavební bloky produktových stránek (/firmy, /svj, /funkce, /o-nas). Obsah si každá stránka píše sama. */

export function PageHero({ eyebrow, title, accent, lead, children, badge }: {
  eyebrow: string; title: string; accent?: string; lead: string; children?: React.ReactNode; badge?: string;
}) {
  return (
    <header className="bg-ink text-white">
      <div className="mx-auto max-w-6xl px-5 pb-12 pt-10 sm:pt-14">
        <p className="flex flex-wrap items-center gap-2 text-[13px] font-bold uppercase tracking-wider text-accent">
          {eyebrow}
          {badge && <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[12px] normal-case tracking-normal text-white ring-1 ring-white/20">{badge}</span>}
        </p>
        <h1 className="mt-2 max-w-4xl font-display text-[32px] font-extrabold leading-[1.08] tracking-tight sm:text-[46px]">
          {title}{accent && <> <span className="text-accent">{accent}</span></>}
        </h1>
        <p className="mt-4 max-w-3xl text-[17px] leading-relaxed text-white/80 sm:text-[19px]">{lead}</p>
        {children && <div className="mt-7 flex flex-wrap items-center gap-3">{children}</div>}
      </div>
    </header>
  );
}

export function Section({ id, title, lead, children }: { id: string; title: string; lead?: string; children: React.ReactNode }) {
  return (
    <section className="pt-14" aria-labelledby={id}>
      <h2 id={id} className="font-display text-[26px] font-extrabold leading-tight sm:text-[30px]">{title}</h2>
      {lead && <p className="mt-1 max-w-3xl text-[16px] text-muted">{lead}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** Problémy cílové skupiny – „Znáte to?“ */
export function PainList({ items }: { items: string[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.map((t) => (
        <li key={t} className="flex gap-3 rounded-2xl border border-line bg-white p-4 text-[15px] leading-relaxed">
          <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-warn-soft text-[13px] font-bold text-warn" aria-hidden="true">!</span>
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

export function FeatureGrid({ items, planned = false }: { items: { title: string; text: string }[]; planned?: boolean }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((f) => (
        <li key={f.title} className="card p-5">
          <h3 className="font-display text-[18px] font-bold">
            <span className={planned ? "text-muted" : "text-ok"} aria-hidden="true">{planned ? "○ " : "✓ "}</span>{f.title}
          </h3>
          <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{f.text}</p>
        </li>
      ))}
    </ul>
  );
}

export function FaqSection({ items, id = "otazky" }: { items: Faq[]; id?: string }) {
  return (
    <Section id={id} title="Časté otázky">
      <FaqList items={items} />
    </Section>
  );
}

export function CtaBand({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) {
  return (
    <section className="mt-14 bg-ink text-white" aria-labelledby="cta-band">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-5 px-5 py-10">
        <div className="max-w-2xl">
          <h2 id="cta-band" className="font-display text-[24px] font-extrabold sm:text-[28px]">{title}</h2>
          {text && <p className="mt-1 text-[15px] text-white/75">{text}</p>}
        </div>
        <div className="flex flex-wrap gap-3">{children}</div>
      </div>
    </section>
  );
}

/** FAQPage pro JsonLd (bez @context – přidá ho ldGraph). */
export function faqNode(items: Faq[]) {
  return { "@type": "FAQPage", mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
}

export const ctaLight = "btn bg-white text-ink hover:bg-white/90";
export const ctaOutline = "btn border border-white/25 text-white hover:bg-white/10";
