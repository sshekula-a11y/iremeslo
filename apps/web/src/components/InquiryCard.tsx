import Link from "next/link";
import { REGION_LABEL, categoryText, formatBudget, formatQuantity, formatTerm, inquiryHref, timeAgo, type PublicInquiry } from "@/lib/inquiries";

/** Oranžový štítek ukázkové poptávky – ukázky se nikdy nesmí plést se skutečnými zakázkami. */
export function DemoBadge({ long = false }: { long?: boolean }) {
  return (
    <span className="inline-block rounded-full bg-accent-soft px-2 py-0.5 text-[12px] font-bold text-accent-ink">
      {long ? "Ukázka – nejde o skutečnou zakázku" : "Ukázka"}
    </span>
  );
}

const place = (q: PublicInquiry) => q.region && q.region !== "praha" && REGION_LABEL[q.region] ? `${q.city} (${REGION_LABEL[q.region]})` : q.city;

/** Karta veřejné poptávky v seznamu (bez kontaktu). */
export function InquiryCard({ q }: { q: PublicInquiry }) {
  const qty = formatQuantity(q.quantity, q.unit);
  const budget = formatBudget(q);
  return (
    <Link href={inquiryHref(q)} className="card group flex flex-col gap-2 p-4 transition hover:border-ink/30 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
        <span className="rounded-full bg-paper px-2 py-0.5 font-semibold text-ink">{categoryText(q)}</span>
        {q.is_demo ? <DemoBadge /> : <span>{timeAgo(q.created_at)}</span>}
        {(q.photos?.length ?? 0) > 0 && <span className="num">· 📷 {q.photos!.length}</span>}
      </div>
      <h3 className="font-display text-[18px] font-bold leading-snug group-hover:text-accent-ink">{q.title}</h3>
      <p className="line-clamp-2 text-[14px] text-muted">{q.description}</p>
      <dl className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[14px]">
        {budget && <div className="flex gap-1"><dt className="sr-only">Rozpočet</dt><dd className="num font-bold text-ink" data-testid="karta-rozpocet">💰 {budget}</dd></div>}
        {qty && <div className="flex gap-1"><dt className="sr-only">Rozsah</dt><dd className="num font-semibold">{qty}</dd></div>}
        <div className="flex gap-1"><dt className="sr-only">Místo</dt><dd>📍 {place(q)}</dd></div>
        <div className="flex gap-1"><dt className="sr-only">Termín</dt><dd className="text-muted">{formatTerm(q.term, q.term_date, q.term_from)}</dd></div>
      </dl>
    </Link>
  );
}

/** Kompaktní řádek poptávky (úvodní stránka – posledních 10). Na telefonu je čas v druhém řádku, ať se vejde název. */
export function InquiryRow({ q }: { q: PublicInquiry }) {
  const qty = formatQuantity(q.quantity, q.unit);
  const budget = formatBudget(q);
  const ago = q.is_demo ? <DemoBadge /> : timeAgo(q.created_at);
  return (
    <li>
      <Link href={inquiryHref(q)} className="group flex items-start justify-between gap-3 px-4 py-2.5 hover:bg-paper sm:px-5">
        <span className="min-w-0">
          <span className="line-clamp-2 font-semibold leading-snug group-hover:text-accent-ink sm:line-clamp-1">{q.title}</span>
          <span className="mt-0.5 block text-[13px] leading-snug text-muted">
            <span className="sm:hidden">{ago} · <span className="font-semibold text-ink" data-obor>{categoryText(q)}</span> · </span>
            {place(q)}{budget ? <> · <span className="num font-semibold text-ink">{budget}</span></> : qty ? <> · <span className="num">{qty}</span></> : null}
            <span className="hidden sm:inline"> · {categoryText(q)}{budget && qty ? <> · <span className="num">{qty}</span></> : null} · {formatTerm(q.term, q.term_date, q.term_from)}</span>
          </span>
        </span>
        <span className="hidden shrink-0 whitespace-nowrap pt-0.5 text-[12px] text-muted sm:block">{ago}</span>
      </Link>
    </li>
  );
}
