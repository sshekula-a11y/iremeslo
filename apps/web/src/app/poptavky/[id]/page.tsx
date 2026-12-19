import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { DemoBadge } from "@/components/InquiryCard";
import { photoUrl } from "@/lib/inquiry-photos";
import { answerText, catalogHref } from "@/lib/catalog";
import { requireCompany } from "@/lib/data";
import { todayInPrague } from "@/lib/calendar";
import { OfferPanel, type MyOffer } from "./OfferPanel";
import { InquiryListView, listHeading, listMetadata } from "../list-view";
import { REGION_LABEL, categoryFromSlug, categoryText, formatBudget, formatQuantity, formatTerm, inquiryHref, inquiryListHref, timeAgo, type InquiryContact, type PublicInquiry } from "@/lib/inquiries";

type ContactAccess = { email_verified: boolean; has_company: boolean; verified: boolean; owner?: boolean; pending: boolean; not_found: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Poptávka podle čitelné adresy (poptavam-nahozeni-omitky-nymburk-60fefcc9), nebo podle staré adresy s ID.
 * Chyba spojení s databází se zkusí ještě jednou; trvalá chyba vyhodí výjimku (chybová stránka),
 * ne 404 – jinak by existující poptávka vypadala jako smazaná.
 */
async function load(param: string): Promise<PublicInquiry | null> {
  const byId = UUID.test(param);
  if (!byId && !/^[a-z0-9-]{1,100}$/.test(param)) return null;
  const call = async () => {
    const supabase = await createClient();
    return byId ? supabase.rpc("get_inquiry", { p_id: param }) : supabase.rpc("get_inquiry_by_slug", { p_slug: param });
  };
  let { data, error } = await call();
  if (error) {
    await new Promise((r) => setTimeout(r, 800));
    ({ data, error } = await call());
  }
  if (error) throw new Error(`poptávka: ${error.message.slice(0, 200)}`);
  return (data as PublicInquiry | null) ?? null;
}

export async function generateMetadata({ params, searchParams }: PageProps<"/poptavky/[id]">): Promise<Metadata> {
  const param = (await params).id;
  // /poptavky/<obor> – čitelná stránka oboru
  const cat = categoryFromSlug(param);
  if (cat) return listMetadata(cat, null, await searchParams);
  const q = await load(param);
  if (!q) return { title: "Poptávka nenalezena" };
  return {
    title: `${q.title} – ${q.city}`,
    description: q.description.slice(0, 160),
    alternates: { canonical: inquiryHref(q) },
    // Ukázky ani uzavřené poptávky nemají být ve vyhledávačích.
    ...(q.is_demo || q.status !== "open" ? { robots: { index: false, follow: true } } : {}),
  };
}

/** Detail poptávky. Kontakt se načte jen po kliknutí uživatele s potvrzeným e-mailem a firmou s IČO ověřeným v ARES (?kontakt=1). */
export default async function InquiryPage({ params, searchParams }: PageProps<"/poptavky/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const cat = categoryFromSlug(id);
  if (cat) return <InquiryListView sp={sp} fixed={{ category: cat, region: null }} />;
  if (id === "kraj") permanentRedirect("/poptavky");
  let q = await load(id);
  if (!q) notFound();
  // Stará adresa s ID (odkazy z e-mailů a vyhledávačů) → trvale na čitelnou adresu, i s parametry
  if (UUID.test(id) && q.slug) {
    const qs = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])) as [string, string][]).toString();
    permanentRedirect(`${inquiryHref(q)}${qs ? `?${qs}` : ""}`);
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const loggedIn = !!auth?.claims?.sub;
  const active = q.status === "open";
  const { data: accessData } = loggedIn ? await supabase.rpc("my_contact_access") : { data: null };
  const access = (accessData as ContactAccess | null) ?? null;
  const verified = !!access?.email_verified && !!access?.verified;

  // Nabídka mé firmy (jen přihlášená firma s ověřeným IČO, ne u ukázek)
  let offerData: { offer: MyOffer | null; count: number } | null = null;
  let firm: Awaited<ReturnType<typeof requireCompany>> | null = null;
  if (active && verified && !q.is_demo) {
    firm = await requireCompany();
    if (firm.role !== "worker") {
      const { data } = await supabase.rpc("my_offer_for", { p_company: firm.id, p_inquiry: q.id });
      offerData = (data as { offer: MyOffer | null; count: number } | null) ?? { offer: null, count: 0 };
    }
  }

  let contact: InquiryContact | null = null;
  let contactError: string | null = null;
  const owner = !!access?.owner;
  if (active && loggedIn && verified && owner && sp.kontakt === "1") {
    const { data, error } = await supabase.rpc("inquiry_contact", { p_id: q.id });
    if (error) contactError = error.message.includes("50 kontaktů")
      ? "Dnes jste zobrazili už 50 kontaktů. Další uvidíte zítra."
      : error.message.includes("tento měsíc")
        ? `Tento měsíc jste zobrazili už ${error.message.match(/\d+/)?.[0] ?? 15} kontaktů – to je limit tarifu Start. Neomezeně kontaktů mají tarify Profi a Firma; další uvidíte od 1. dne příštího měsíce.`
        : "Kontakt se nepodařilo načíst. Zkuste to prosím znovu.";
    else {
      contact = data as InquiryContact;
      q = (await load(q.id)) ?? q; // počítadlo zobrazení už zahrnuje i toto
    }
  }

  const { data: catData } = await supabase.rpc("inquiry_catalog_info", { p_id: q.id });
  const catalog = (catData ?? { services: [], answers: [] }) as { services: { name: string; path: string; breadcrumb: string; primary: boolean }[]; answers: { label: string; value: unknown }[] };
  const qty = formatQuantity(q.quantity, q.unit);
  const budget = formatBudget(q);
  const back = inquiryHref(q);

  return (
    <main>
      <SiteHeader current="poptavky" />
      <div className="mx-auto max-w-3xl space-y-5 px-5 py-8">
        <Link href={inquiryListHref(q.category, q.region ?? null)} className="text-[14px] text-muted hover:text-ink">← {listHeading(q.category, q.region ?? null)}</Link>

        <article className="card p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
            <span className="rounded-full bg-paper px-2 py-0.5 font-semibold text-ink">{categoryText(q)}</span>
            {q.is_demo ? <DemoBadge long /> : <span>zadáno {timeAgo(q.created_at)}</span>}
            {!active && <span className="rounded-full bg-warn-soft px-2 py-0.5 font-semibold text-warn">{q.status === "closed" ? "Uzavřeno" : "Platnost skončila"}</span>}
          </div>
          <h1 className="mt-2 font-display text-[26px] font-extrabold leading-tight sm:text-[30px]">{q.title}</h1>

          <dl className="mt-4 grid gap-3 rounded-xl bg-paper p-4 text-[15px] sm:grid-cols-2">
            <div data-testid="detail-rozpocet"><dt className="text-[13px] text-muted">Orientační cena realizace</dt>
              <dd className={budget ? "num text-[17px] font-bold" : "text-muted"}>{budget ?? "neuvedena – navrhne řemeslník"}</dd></div>
            {qty && <div><dt className="text-[13px] text-muted">Rozsah</dt><dd className="num font-semibold">{qty}</dd></div>}
            <div><dt className="text-[13px] text-muted">Místo</dt><dd className="font-semibold">{q.city}{q.zip ? `, ${q.zip}` : ""}{q.region && REGION_LABEL[q.region] ? <span className="block text-[13px] font-normal text-muted">{REGION_LABEL[q.region]} kraj</span> : null}</dd></div>
            <div><dt className="text-[13px] text-muted">Termín</dt><dd className="font-semibold">{formatTerm(q.term, q.term_date, q.term_from)}</dd></div>
          </dl>

          {catalog.services.length > 0 && (
            <p className="mt-3 text-[14px]" data-testid="detail-sluzba">
              Služba:{" "}
              {catalog.services.map((x, i) => (
                <span key={x.path}>{i > 0 && ", "}<Link href={catalogHref(x.path)} className="font-semibold underline" title={x.breadcrumb}>{x.name}</Link></span>
              ))}
            </p>
          )}
          {catalog.answers.length > 0 && (
            <dl className="mt-3 grid gap-x-4 gap-y-2 text-[15px] sm:grid-cols-2" data-testid="detail-upresneni">
              {catalog.answers.map((x) => (
                <div key={x.label}><dt className="text-[13px] text-muted">{x.label}</dt><dd className="font-semibold">{answerText(x.value)}</dd></div>
              ))}
            </dl>
          )}

          <h2 className="mt-5 font-display text-[17px] font-bold">Popis</h2>
          <p className="mt-1 whitespace-pre-line text-[15px] leading-relaxed">{q.description}</p>
          {active && (q.photos?.length ?? 0) > 0 && (
            <>
              <h2 className="mt-5 font-display text-[17px] font-bold">Fotky</h2>
              <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {q.photos!.map((name, i) => (
                  <li key={name}>
                    <a href={photoUrl(name)} target="_blank" rel="noreferrer" className="block aspect-[4/3] overflow-hidden rounded-xl border border-line bg-paper">
                      {/* eslint-disable-next-line @next/next/no-img-element -- veřejné úložiště, fotky jsou už zmenšené */}
                      <img src={photoUrl(name)} alt={`Fotka ${i + 1} k poptávce ${q.title}`} loading="lazy" className="h-full w-full object-cover transition hover:scale-[1.02]" />
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
          {active && <p className="mt-4 text-[13px] text-muted">Poptávka platí do {formatDate(q.expires_at.slice(0, 10))}.</p>}
        </article>

        {active && (
          <section className="card p-5 sm:p-6" aria-labelledby="kontakt">
            <h2 id="kontakt" className="font-display text-[20px] font-extrabold">Kontakt na zadavatele</h2>
            {contact ? (
              <dl className="mt-3 space-y-2 text-[16px]">
                <div><dt className="text-[13px] text-muted">Jméno</dt><dd className="font-semibold">{contact.name}</dd></div>
                {contact.phone && <div><dt className="text-[13px] text-muted">Telefon</dt><dd><a className="num font-semibold text-accent-ink underline" href={`tel:${contact.phone.replace(/\s/g, "")}`}>{contact.phone}</a></dd></div>}
                <div><dt className="text-[13px] text-muted">E-mail</dt><dd><a className="break-all font-semibold text-accent-ink underline" href={`mailto:${contact.email}?subject=${encodeURIComponent(`Poptávka: ${q.title}`)}`}>{contact.email}</a></dd></div>
                {contact.street && <div><dt className="text-[13px] text-muted">Adresa</dt><dd>{contact.street}, {contact.city}{contact.zip ? `, ${contact.zip}` : ""}</dd></div>}
                <p className="pt-2 text-[13px] text-muted">Kontakt použijte jen k odpovědi na tuto poptávku.</p>
              </dl>
            ) : !loggedIn ? (
              <div className="mt-2">
                <p className="text-[15px] text-muted">Jméno, telefon, e-mail a přesnou adresu vidí jen řemeslníci a firmy s IČO ověřeným v ARES. Registrace je zdarma, IČO ověříme automaticky.</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link href={`/prihlaseni?next=${encodeURIComponent(back + "?kontakt=1")}`} className="btn-dark">Přihlásit se</Link>
                  <Link href={`/prihlaseni?rezim=registrace&next=${encodeURIComponent(back)}`} className="btn-ghost">Registrovat se zdarma</Link>
                </div>
              </div>
            ) : !access?.email_verified ? (
              <p className="mt-2 text-[15px] text-muted">
                Kontakt se zobrazí po potvrzení vašeho e-mailu. Odkaz jsme vám poslali při registraci; nový si pošlete v <Link href="/app" className="font-semibold text-accent-ink underline">aplikaci</Link>.
              </p>
            ) : !access.has_company ? (
              <div className="mt-2">
                <p className="text-[15px] text-muted">Kontakt vidí jen firmy a živnostníci s IČO ověřeným v ARES. Zaregistrujte svou firmu – IČO ověříme automaticky.</p>
                <Link href={`/registrace-firmy?next=${encodeURIComponent(back)}`} className="btn-dark mt-4">Zaregistrovat firmu</Link>
              </div>
            ) : !verified ? (
              <p className="mt-2 text-[15px] text-muted">
                {access.not_found && !access.pending
                  ? <>IČO vaší firmy se v ARES nepodařilo ověřit. Zkontrolujte ho v <Link href="/app/nastaveni" className="font-semibold text-accent-ink underline">nastavení firmy</Link>, nebo napište na <a href="mailto:info@iremeslo.cz" className="font-semibold text-accent-ink underline">info@iremeslo.cz</a>.</>
                  : <>Ověřujeme IČO vaší firmy v ARES. Obvykle to trvá do dvou minut – pak <Link href={back} className="font-semibold text-accent-ink underline">obnovte stránku</Link>.</>}
              </p>
            ) : !owner ? (
              <p className="mt-2 text-[15px] text-muted" data-testid="kontakt-jen-majitel">
                Kontakt na zadavatele vidí jen majitel firmy. {firm && firm.role !== "worker" ? "Nabídku můžete poslat níže – když vás zadavatel vybere, kontakt dostane majitel." : ""}
              </p>
            ) : (
              <div className="mt-2">
                {contactError && <p className="mb-3 rounded-xl bg-warn-soft px-3 py-2.5 text-[14px] text-warn" role="alert">{contactError}</p>}
                <Link href={`${back}?kontakt=1`} className="btn-primary" rel="nofollow">Zobrazit kontakt</Link>
                <p className="mt-2 text-[13px] text-muted">Zadavatel uvidí, kolik řemeslníků si kontakt zobrazilo.</p>
              </div>
            )}
            {q.views > 0 && <p className="mt-4 border-t border-line pt-3 text-[13px] text-muted">Kontakt si zobrazil{q.views === 1 ? " 1 řemeslník" : q.views < 5 ? `i ${q.views} řemeslníci` : "o " + q.views + " řemeslníků"}.</p>}
          </section>
        )}

        {offerData && firm && (
          <OfferPanel inquiryId={q.id} offer={offerData.offer} count={Number(offerData.count)} vatPayer={firm.vatPayer} today={todayInPrague()} budget={budget} />
        )}

        <aside className="card flex flex-wrap items-center justify-between gap-3 border-dashed p-5">
          <p className="text-[15px]"><strong>Také hledáte řemeslníka?</strong> Poptávku zadáte zdarma a bez registrace.</p>
          <Link href="/poptavky/nova" className="btn-ghost">Zadat poptávku</Link>
        </aside>
      </div>
      <SiteFooter />
    </main>
  );
}
