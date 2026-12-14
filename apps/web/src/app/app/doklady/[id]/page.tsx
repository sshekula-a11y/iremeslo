import type { Metadata } from "next";
import Link from "next/link";
import type { InvoiceSnapshot } from "@iremeslo/core";
import { requireStaff } from "@/lib/data";
import { DOC_STATUS_LABELS, DOC_TYPE_LABELS, SIGNABLE_TYPES, loadDocument } from "@/lib/documents/load";
import { czk, formatDate } from "@/lib/format";
import { addDays, todayInPrague } from "@/lib/calendar";
import { DocumentPaper } from "@/components/DocumentPaper";
import { PdfDownload } from "@/components/PdfDownload";
import { DocStatusBadge, docState } from "@/components/DocStatusBadge";
import { IssueDdppButton, MarkPaidForm, UnmarkPaidButton } from "./PaymentPanel";
import { SignPanel, type SignLinkStatus, type SignSlot } from "./SignPanel";
import { QuotePanel, type QuoteStatus } from "./QuotePanel";
import { ListinaControls } from "./ListinaControls";
import { CreditNoteForm, RefundForm, UnmarkRefundButton } from "./CreditNotePanel";
import { InvoiceEditPanel } from "./InvoiceEditPanel";
import { createClient } from "@/lib/supabase/server";
import { after } from "next/server";
import { stampDocumentSignatures } from "@/lib/signature-timestamp";
import { eetActive, loadEet } from "@/lib/eet/service";

export const metadata: Metadata = { title: "Doklad" };

const FILE_PREFIX: Record<string, string> = {
  quote: "Nabidka", invoice: "Faktura", invoice_non_payer: "Faktura", advance: "Zalohova-faktura", ddpp: "Danovy-doklad",
  contract: "Smlouva-o-dilo", handover: "Predavaci-protokol", delivery: "Dodaci-list", cash_in: "Prijmovy-pokladni-doklad",
  cash_out: "Vydajovy-pokladni-doklad", reminder: "Upominka", claim: "Reklamacni-protokol", amendment: "Dodatek",
};
const QUESTION_TOPICS: Record<string, string> = { realizace: "termín a realizace", cena: "cena a platba", rozsah: "rozsah prací a materiál", jine: "jiný dotaz" };
const METHOD_LABELS: Record<string, string> = { bank: "převodem", cash: "hotově", card: "kartou", other: "jinak" };

export default async function DocumentPage({ params, searchParams }: PageProps<"/app/doklady/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const justIssued = sp.rychla === "1";
  const company = await requireStaff();
  const doc = await loadDocument(company.id, id);
  const today = todayInPrague();
  const payable = ["invoice", "invoice_non_payer", "advance"].includes(doc.type);
  const state = docState(doc.type, doc.status, doc.dueDate, today);
  const snap = doc.snapshot as InvoiceSnapshot;
  const payerAdvance = doc.type === "advance" && snap.vatPayer && snap.vatMode === "standard";
  const ddpp = doc.related.find((r) => r.type === "ddpp");
  const paidOn = doc.payments.map((p) => p.paid_on).sort().at(-1);
  const supabaseEet = await createClient();
  const [eetSettings, { data: eetRows }] = await Promise.all([
    loadEet(company.id),
    supabaseEet.from("eet_records").select("id, seq, status, pok, amount, error_text, storno_of, environment").eq("company_id", company.id).eq("document_id", id).order("created_at"),
  ]);
  const eetOn = eetActive(eetSettings);
  // Neplátce: nezaplacenou fakturu bez navazujících listin jde upravit nebo smazat.
  const editable = doc.type === "invoice_non_payer" && !company.vatPayer && (doc.status === "issued" || doc.status === "sent")
    && doc.payments.length === 0 && !doc.related.some((r) => r.type === "reminder");
  // Plátce DPH: špatně vystavenou fakturu smaže, jen když je poslední v řadě a nezaplacená (číslo se vrátí).
  const deletableLast = !editable && doc.type === "invoice" && (doc.status === "issued" || doc.status === "sent")
    && doc.payments.length === 0 && !!(await supabaseEet.rpc("invoice_deletable", { p_document: doc.id })).data;
  // Každou nezaplacenou fakturu či zálohu jde stornovat (číslo zůstane v řadě).
  const cancelable = payable && (doc.status === "issued" || doc.status === "sent") && doc.payments.length === 0;
  const canceled = doc.status === "canceled";
  // Listiny (nabídka, smlouva, protokol, upomínka, reklamace, dodatek): ruční stav a smazání.
  const listina = ["quote", "contract", "handover", "delivery", "reminder", "claim", "amendment"].includes(doc.type) && !!doc.number;
  // Opravný daňový doklad (dobropis): k vystavené faktuře plátce DPH bez odečtených záloh a EET.
  const isCredit = doc.type === "credit_note";
  const { data: creditRows } = doc.type === "invoice"
    ? await supabaseEet.from("documents").select("total_due").eq("company_id", company.id).eq("related_document_id", doc.id).eq("type", "credit_note").not("number", "is", null)
    : { data: [] as { total_due: string }[] };
  const credited = (creditRows ?? []).reduce((a, r) => a - Number(r.total_due), 0);
  const hasCredit = (creditRows ?? []).length > 0;
  const creditable = doc.type === "invoice" && snap.vatPayer && !!doc.number && ["issued", "sent", "paid"].includes(doc.status)
    && snap.deductions.length === 0 && (eetRows ?? []).length === 0 && credited < Number(doc.totalDue) - 0.005;
  const blockedBy = listina
    ? ((await supabaseEet.from("documents").select("number").eq("company_id", company.id).eq("related_document_id", doc.id).limit(1).maybeSingle()).data?.number ?? null)
    : null;

  // Podpis bez časového razítka (autorita při podpisu neodpověděla): doplní se na pozadí, ukáže se po obnovení.
  if (doc.signatures.some((s) => !s.tsa)) {
    const supabase = await createClient();
    after(() => stampDocumentSignatures(supabase, doc.id).catch(() => 0));
  }

  // Podpis prstem: jen u listin s podpisovým polem a jen vystavených (ne stornovaných).
  const sv = doc.view.signatures;
  const signable = !!sv && (SIGNABLE_TYPES as readonly string[]).includes(doc.type) && doc.status !== "canceled";
  const party = snap as unknown as { supplier?: { name?: string; city?: string; ico?: string | null }; customer?: { name?: string; ico?: string | null; email?: string | null } | null };
  let link: SignLinkStatus | null = null;
  if (signable && sv?.right) {
    const { data } = await (await createClient()).rpc("sign_request_status", { p_document: doc.id });
    const r = data as { state: SignLinkStatus["state"]; sent_to: string | null; expires_at: string; opened_at: string | null } | null;
    if (r) link = { state: r.state, sentTo: r.sent_to, expires: formatDate(r.expires_at.slice(0, 10)), opened: r.opened_at ? formatDate(r.opened_at.slice(0, 10)) : null };
  }
  let quote: QuoteStatus | null = null;
  let questions: { topic: string; question: string; name: string | null; email: string | null; phone: string | null; at: string }[] = [];
  let quoteEmail = party.customer?.email ?? "";
  if (doc.type === "quote") {
    // Nabídka má údaje zákazníka z doby vystavení; e-mail doplněný u zákazníka později předvyplníme taky.
    if (!quoteEmail) {
      const { data: c } = await (await createClient()).from("documents").select("clients(email)").eq("id", doc.id).maybeSingle();
      const cl = (c as { clients?: { email?: string | null } | { email?: string | null }[] | null } | null)?.clients;
      quoteEmail = (Array.isArray(cl) ? cl[0]?.email : cl?.email) ?? "";
    }
    const { data } = await (await createClient()).rpc("quote_status", { p_document: doc.id });
    const q = data as { version: number; link: { state: NonNullable<QuoteStatus["link"]>["state"]; sent_to: string | null; created_at: string; expires_at: string; opened_at: string | null; newer: string | null;
        reminders?: { sent: number; last: string | null; off: boolean; next: string | null } } | null;
      decision: { decision: "accepted" | "rejected"; name: string; note: string | null; decided_at: string } | null;
      questions?: { topic: string; question: string; name: string | null; email: string | null; phone: string | null; at: string }[] } | null;
    questions = q?.questions ?? [];
    const when = (ts: string) => new Date(ts).toLocaleString("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
    if (q) quote = {
      version: q.version,
      link: q.link ? { state: q.link.state, sentTo: q.link.sent_to, sent: when(q.link.created_at), expires: formatDate(q.link.expires_at.slice(0, 10)), opened: q.link.opened_at ? when(q.link.opened_at) : null, newer: q.link.newer,
        reminders: q.link.reminders ? { sent: q.link.reminders.sent, last: q.link.reminders.last ? when(q.link.reminders.last) : null, off: q.link.reminders.off,
          next: q.link.reminders.next ? new Date(q.link.reminders.next).toLocaleDateString("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "numeric" }) : null } : null } : null,
      decision: q.decision ? { decision: q.decision.decision, name: q.decision.name, note: q.decision.note, at: when(q.decision.decided_at) } : null,
    };
  }
  const signedBy = (side: "supplier" | "customer") => {
    const x = doc.signatures.find((g) => g.side === side);
    return x ? {
      name: x.signerName, at: formatDate(x.signedAt.slice(0, 10)),
      stamp: x.tsa && x.tsTime ? { tsa: x.tsa, at: new Date(x.tsTime).toLocaleString("cs-CZ", { timeZone: "Europe/Prague" }), href: `/app/doklady/${doc.id}/razitko?strana=${side}` } : null,
    } : null;
  };
  const slots: SignSlot[] = sv ? [
    { side: "supplier", label: sv.left, defaultName: party.supplier?.ico && !/s\.\s?r\.\s?o|a\.\s?s\.|spol\./i.test(party.supplier?.name ?? "") ? party.supplier?.name ?? "" : "", signed: signedBy("supplier") },
    ...(sv.right ? [{ side: "customer" as const, label: sv.right, defaultName: party.customer && !party.customer.ico ? party.customer.name ?? "" : "", signed: signedBy("customer") }] : []),
  ] : [];

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          {doc.jobId && <Link href={`/app/zakazky/${doc.jobId}`} className="text-[14px] text-muted hover:text-ink">← Zakázka</Link>}
          <h1 className="font-display text-[24px] font-extrabold">{doc.type === "reminder" && (snap as unknown as { level?: string }).level === "final" ? "Předžalobní výzva" : DOC_TYPE_LABELS[doc.type]} <span className="num">{doc.number}</span></h1>
          {isCredit ? (
            <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${doc.status === "paid" ? "bg-ok-soft text-ok" : "bg-accent-soft text-accent-ink"}`} data-testid="dobropis-stav">
              {doc.status === "paid" ? (doc.payments.length ? "Vráceno zákazníkovi" : "Vyrovnáno") : "K vrácení zákazníkovi"}
            </span>
          ) : payable ? <DocStatusBadge state={state} /> : (
            quote?.decision ? (
              <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${quote.decision.decision === "accepted" ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`}>
                {quote.decision.decision === "accepted" ? "Přijata zákazníkem" : "Odmítnuta zákazníkem"}
              </span>
            ) : <span className={`rounded-full bg-paper px-2.5 py-1 text-[12px] font-semibold text-muted ring-1 ring-line ${canceled ? "line-through" : ""}`}>{canceled && listina ? "Zrušeno" : DOC_STATUS_LABELS[doc.status] ?? doc.status}</span>
          )}
        </div>
        <PdfDownload view={doc.view} fileName={`${FILE_PREFIX[doc.type] ?? "Doklad"}-${doc.number}.pdf`} />
      </div>

      {/* Navazující listiny */}
      {(payable || doc.type === "contract") && (
        <nav className="flex flex-wrap gap-2" aria-label="Navazující listiny">
          {payable && doc.status !== "paid" && !canceled && <>
            <Link href={`/app/listiny/nova?typ=upominka&doklad=${doc.id}`} className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px]">Upomínka</Link>
            <Link href={`/app/listiny/nova?typ=vyzva&doklad=${doc.id}`} className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px]">Předžalobní výzva</Link>
            <Link href={`/app/listiny/nova?typ=prijmovy-doklad&doklad=${doc.id}`} className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px]">Příjmový pokladní doklad</Link>
          </>}
          {doc.type === "contract" && <Link href={`/app/listiny/nova?typ=dodatek&doklad=${doc.id}`} className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px]">Dodatek ke smlouvě</Link>}
          <Link href={`/app/listiny/nova?typ=reklamace&doklad=${doc.id}`} className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px]">Reklamace</Link>
        </nav>
      )}

      {justIssued && (
        // Po rychlé faktuře: hlavní je PDF pro zákazníka; další funkce jen nabídneme.
        <section className="card overflow-hidden" aria-label="Faktura vystavena">
          <div className="flex flex-wrap items-center gap-3 bg-ok-soft px-4 py-3">
            <span className="flex size-8 items-center justify-center rounded-full bg-ok font-bold text-white" aria-hidden="true">✓</span>
            <p className="font-semibold text-ok">Faktura {doc.number} je vystavená. Stáhněte PDF a pošlete ji zákazníkovi.</p>
          </div>
          {doc.jobId && (
            <p className="px-4 py-3 text-[14px] text-muted">
              Tip: faktura je uložená i jako zakázka. Když k ní doplníte materiál a čas, uvidíte, kolik jste na ní vydělali.{" "}
              <Link href={`/app/zakazky/${doc.jobId}`} className="font-semibold text-accent-ink hover:underline">Zobrazit zakázku →</Link>
            </p>
          )}
        </section>
      )}

      {(eetRows ?? []).length > 0 && (
        <section className="card space-y-1 p-4 text-[14px]" aria-label="EET" data-testid="doklad-eet">
          <p className="font-semibold">Evidence tržeb (EET)</p>
          {(eetRows ?? []).map((r) => (
            <p key={r.id} className="text-muted">
              <span className="num">{r.seq}</span> · {czk(r.amount)}{r.storno_of ? " · storno" : ""}{r.environment === "playground" ? " · zkušební" : ""} ·{" "}
              {r.status === "ok" ? <>POK <span className="num break-all text-ink">{r.pok}</span></>
                : r.status === "pending" ? <span className="font-semibold text-warn">čeká na odeslání</span>
                : <span className="font-semibold text-warn">odmítnuto: {r.error_text}</span>}
            </p>
          ))}
          <p><Link href="/app/eet" className="text-[13px] font-semibold text-accent-ink underline">Všechny evidované tržby →</Link></p>
        </section>
      )}

      {payable && (
        <section className="card space-y-3 p-4" aria-label="Platba">
          {doc.status === "paid" ? (
            <div className="space-y-1">
              <p className="font-semibold text-ok">Zaplaceno</p>
              {doc.payments.map((p, i) => (
                <p key={i} className="num text-[14px] text-muted">{formatDate(p.paid_on)} · {czk(p.amount)} · {METHOD_LABELS[p.method] ?? p.method}</p>
              ))}
              {doc.payments.length === 0 && <p className="text-[14px] text-muted">Uhrazeno zálohami.</p>}
              {doc.payments.length > 0 && !hasCredit && <UnmarkPaidButton documentId={doc.id} number={doc.number ?? ""} />}
            </div>
          ) : canceled ? (
            <p className="text-[14px] text-muted" data-testid="doklad-stornovan">{hasCredit
              ? <>Faktura je zrušená opravným daňovým dokladem – nic se po zákazníkovi nechce.</>
              : <>Doklad je stornovaný – nic se po zákazníkovi nechce. Číslo {doc.number} zůstává v řadě.</>}</p>
          ) : (
            <>
              <p className="text-[14px]">
                K úhradě <span className="num font-semibold">{czk(doc.totalDue)}</span>
                {doc.dueDate && <> do <span className={state === "overdue" ? "font-semibold text-warn" : "font-semibold"}>{formatDate(doc.dueDate)}</span></>}
                {state === "overdue" && <span className="text-warn"> – po splatnosti</span>}
              </p>
              <MarkPaidForm documentId={doc.id} today={today} amount={czk(doc.totalDue)} ddppHint={payerAdvance} eetOn={eetOn} />
            </>
          )}

          {payerAdvance && doc.status === "paid" && !ddpp && (
            <div className="space-y-2 border-t border-line pt-3">
              <p className="text-[14px]">K zaplacené záloze chybí daňový doklad k přijaté platbě.
                {paidOn && addDays(paidOn, 15) < today && <span className="text-warn"> Lhůta 15 dní od platby už uplynula.</span>}
              </p>
              <IssueDdppButton advanceId={doc.id} />
            </div>
          )}
        </section>
      )}

      {isCredit && doc.number && (
        <section className="card space-y-2 p-4" aria-label="Vyrovnání opravného dokladu" data-testid="dobropis-vyrovnani">
          {doc.status === "paid" && doc.payments.length > 0 ? (
            <>
              <p className="font-semibold text-ok">Vráceno zákazníkovi</p>
              {doc.payments.map((p, i) => (
                <p key={i} className="num text-[14px] text-muted">{formatDate(p.paid_on)} · {czk(String(-Number(p.amount)))} · {METHOD_LABELS[p.method] ?? p.method}</p>
              ))}
              <UnmarkRefundButton documentId={doc.id} number={doc.number} />
            </>
          ) : doc.status === "paid" ? (
            <p className="text-[14px] text-muted">Vyrovnáno: opravovaná faktura nebyla zaplacená, opravným dokladem se zrušila. Zákazníkovi se nic nevrací.</p>
          ) : (
            <>
              <p className="text-[14px]">Zákazníkovi vraťte <span className="num font-semibold">{czk(String(-Number(doc.totalDue)))}</span> a pak to tu zapište.</p>
              <RefundForm documentId={doc.id} today={today} amount={czk(String(-Number(doc.totalDue)))} />
            </>
          )}
        </section>
      )}

      {creditable && doc.number && (
        <CreditNoteForm invoiceId={doc.id} number={doc.number} paid={doc.status === "paid"} partialOnly={hasCredit}
          rates={(snap.recap ?? []).filter((r) => r.base > 0).map((r) => Number(r.rate))} />
      )}

      {doc.related.length > 0 && (
        <section className="card" aria-label="Navázané doklady">
          <h2 className="border-b border-line px-4 py-2.5 text-[14px] font-semibold text-muted">Navázané doklady</h2>
          <ul className="divide-y divide-line">
            {doc.related.map((r) => (
              <li key={r.id}>
                <Link href={`/app/doklady/${r.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-paper">
                  <span className="font-semibold">{DOC_TYPE_LABELS[r.type] ?? r.type} <span className="num">{r.number}</span></span>
                  <span className="text-[13px] text-muted">{r.type === "credit_note" ? `opravný doklad · ${r.status === "paid" ? "vyrovnáno" : "k vrácení"}` : isCredit ? "opravovaná faktura" : r.type === "invoice" || r.type === "invoice_non_payer" ? "záloha je na ní odečtená" : r.type === "handover" ? "k podpisu při předání díla" : r.type === "contract" ? "smlouva, ke které protokol patří" : DOC_STATUS_LABELS[r.status]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-[13px] text-muted">
        {doc.type === "quote"
          ? ""
          : doc.type === "contract"
            ? "Vystavená smlouva už nejde měnit (jen stav nebo smazání níže). Podepište ji s objednatelem prstem níže, nebo stáhněte PDF, vytiskněte ho dvakrát a podepište na papíře. Změny řešte dodatkem nebo novou smlouvou."
            : doc.type === "handover"
              ? "Při předání díla protokol podepište s objednatelem prstem níže, nebo ho vytiskněte, vyplňte a podepište na papíře."
              : editable || deletableLast || cancelable || canceled ? ""
                : payable && doc.status === "paid" ? "Stornovat nebo smazat jde jen nezaplacenou fakturu – nejdřív zrušte zaplacení."
                : listina ? "" : "Vystavený doklad už nejde měnit ani smazat."}
      </p>
      {(editable || deletableLast || cancelable) && doc.number && (
        <InvoiceEditPanel documentId={doc.id} number={doc.number} canEdit={editable} canDelete={editable || deletableLast} lastOnly={deletableLast}
          vatPayer={company.vatPayer} isAdvance={doc.type === "advance"} />
      )}
      {listina && <ListinaControls documentId={doc.id} title={`${DOC_TYPE_LABELS[doc.type] ?? "Doklad"} ${doc.number}`} isQuote={doc.type === "quote"}
        status={canceled ? "canceled" : quote?.decision?.decision ?? doc.status} blockedBy={blockedBy} jobId={doc.jobId} />}
      {quote && <QuotePanel documentId={doc.id} docTitle={`cenovou nabídku ${doc.number}`} customerEmail={quoteEmail} status={quote} canceled={doc.status === "canceled"}
        jobId={doc.jobId} autoOpen={sp.poslat === "1"} justSent={sp.odeslano === "1" ? true : sp.odeslano === "0" ? false : null} />}
      {questions.length > 0 && (
        <section className="card p-4" aria-label="Dotazy zákazníka" data-testid="dotazy-k-nabidce">
          <h2 className="font-semibold">Dotazy zákazníka k nabídce ({questions.length})</h2>
          <p className="text-[13px] text-muted">Každý dotaz vám přišel e-mailem – odpovězte na něj, odpověď půjde zákazníkovi. Když je potřeba něco změnit, upravte zakázku a pošlete novou verzi nabídky.</p>
          <ul className="mt-3 space-y-3">
            {questions.map((q, i) => (
              <li key={i} className="rounded-[10px] bg-paper p-3 ring-1 ring-line">
                <p className="text-[13px] text-muted">
                  {new Date(q.at).toLocaleString("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                  {" · "}{QUESTION_TOPICS[q.topic] ?? q.topic}{q.name ? ` · ${q.name}` : ""}
                </p>
                <p className="mt-1 whitespace-pre-line text-[15px]">{q.question}</p>
                <p className="mt-1 text-[13px]">
                  {q.email && <a href={`mailto:${q.email}?subject=${encodeURIComponent(`Re: dotaz k nabídce ${doc.number}`)}`} className="font-semibold text-accent-ink underline">Odpovědět e-mailem</a>}
                  {q.phone && <>{q.email ? " · " : ""}<a href={`tel:${q.phone.replace(/[^0-9+]/g, "")}`} className="font-semibold text-accent-ink underline">Zavolat {q.phone}</a></>}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {signable && <SignPanel documentId={doc.id} docTitle={`${DOC_TYPE_LABELS[doc.type]} ${doc.number}`} slots={slots} defaultPlace={party.supplier?.city ?? ""} customerEmail={quoteEmail} link={link} />}
      <DocumentPaper v={doc.view} />
    </div>
  );
}
