import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/data";
import { JobForm } from "../JobForm";
import { loadDraft, loadJobReceipts, loadOptions } from "../load";
import { DOC_TYPE_LABELS, listJobDocuments } from "@/lib/documents/load";
import { czk, formatDate } from "@/lib/format";
import { todayInPrague } from "@/lib/calendar";
import { DocStatusBadge, docState } from "@/components/DocStatusBadge";
import { JobHistory } from "./JobHistory";
import { DoneButton } from "./DoneButton";
import { DeleteJobButton, JobStatusSelect } from "./JobControls";
import { JobPhotos } from "@/components/JobPhotos";
import { loadJobPhotos } from "@/lib/job-photos";
import { JobChat } from "@/components/JobChat";
import { loadThread } from "@/lib/job-messages";
import { lookupTrades } from "@/lib/ares-trades";

export const metadata: Metadata = { title: "Zakázka" };

export default async function JobPage({ params, searchParams }: PageProps<"/app/zakazky/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const company = await requireStaff();
  const [draft, { clients, employees, catalog, assets }, documents, photoMap, receipts, trades, messages] = await Promise.all([
    loadDraft(company.id, id), loadOptions(company.id), listJobDocuments(company.id, id), loadJobPhotos(company.id, [id]),
    loadJobReceipts(company.id, id, company.vatPayer), lookupTrades(company.ico), loadThread(id),
  ]);
  const photos = photoMap.get(id) ?? [];
  const today = todayInPrague();
  const invoiced = documents.some((d) => (d.type === "invoice" || d.type === "invoice_non_payer") && d.status !== "canceled");
  // Faktura otevřená k úpravě (neplátce): po úpravě se vystaví znovu se stejným číslem a datem.
  const reissue = !invoiced && !company.vatPayer && typeof sp.upravit === "string" && typeof sp.datum === "string"
    && /^[A-Za-z0-9][A-Za-z0-9/._-]{0,29}$/.test(sp.upravit) && /^\d{4}-\d{2}-\d{2}$/.test(sp.datum)
    ? { number: sp.upravit, date: sp.datum } : null;
  const invoiceHref = `/app/doklady/nova?zakazka=${id}&typ=faktura${reissue ? `&cislo=${encodeURIComponent(reissue.number)}&vystaveno=${reissue.date}` : ""}`;

  return (
    <>
      <div className="mb-4">
        <Link href="/app/zakazky" className="inline-flex min-h-11 items-center text-[14px] text-muted hover:text-ink sm:min-h-0">← Zakázky</Link>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h1 className="min-w-0 break-words font-display text-[24px] font-extrabold leading-tight">{draft.title}</h1>
          <div className="flex flex-wrap items-center gap-3">
            <JobStatusSelect key={draft.status} jobId={id} status={draft.status} />
            <DoneButton jobId={id} status={draft.status} />
          </div>
        </div>
      </div>

      {reissue && (
        <p className="mb-4 rounded-xl bg-accent-soft px-3 py-2.5 text-[14px]" role="status" data-testid="faktura-k-uprave">
          Faktura <span className="num font-semibold">{reissue.number}</span> je otevřená k úpravě. Upravte zakázku níže a pak{" "}
          <Link href={invoiceHref} className="font-semibold text-accent-ink underline">vystavte fakturu znovu</Link> – dostane stejné číslo a datum {formatDate(reissue.date)}.
        </p>
      )}
      <section className="card mb-5" aria-label="Doklady a fakturace">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
          <h2 className="text-[14px] font-semibold text-muted">Doklady a fakturace</h2>
          <div className="flex flex-wrap gap-2">
            <Link href={`/app/doklady/nova?zakazka=${id}&typ=smlouva`} className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px]">Smlouva o dílo</Link>
            <Link href={`/app/listiny/nova?typ=dodaci-list&zakazka=${id}`} className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px]">Dodací list</Link>
            <Link href={`/app/listiny/nova?typ=reklamace&zakazka=${id}`} className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px]">Reklamace</Link>
            {!invoiced && <>
              <Link href={`/app/doklady/nova?zakazka=${id}&typ=zaloha`} className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px]">Vystavit zálohu</Link>
              <Link href={invoiceHref} className="btn-dark min-h-11 sm:min-h-9 px-3 text-[14px]">Vystavit fakturu</Link>
            </>}
          </div>
        </div>
        {documents.length > 0 ? (
          <ul className="divide-y divide-line">
            {documents.map((doc) => (
              <li key={doc.id}>
                <Link href={`/app/doklady/${doc.id}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2.5 hover:bg-paper">
                  <span className="font-semibold">{DOC_TYPE_LABELS[doc.type] ?? doc.type} <span className="num">{doc.number}</span></span>
                  <span className="flex items-center gap-3">
                    <span className="num text-[13px] text-muted">{formatDate(doc.issue_date)} · {czk(doc.total_due)}</span>
                    <DocStatusBadge state={docState(doc.type, doc.status, doc.due_date, today)} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-3 text-[14px] text-muted">Zatím zde nejsou žádné doklady. Nabídku zákazníkovi pošlete dole tlačítkem „Poslat ke schválení“; smlouvu o dílo (s předávacím protokolem), zálohu a fakturu tlačítky výše. Do dokladu se převezme uložený stav zakázky.</p>
        )}
      </section>

      <details id="zpravy" className="card mb-5 group" open={(messages?.length ?? 0) > 0 || undefined}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
          <span className="text-[14px] font-semibold text-muted">Zprávy s pracovníky ({messages?.length ?? 0})</span>
          <span aria-hidden="true" className="text-[20px] text-muted transition group-open:rotate-45">+</span>
        </summary>
        <div className="border-t border-line p-4">
          <JobChat companyId={company.id} jobId={id} messages={messages ?? []}
            placeholder="Zatím žádné zprávy. Napište pracovníkům přiřazeným k zakázce, kdy a kde začínají a co je potřeba. Oni vám sem pošlou fotky a popis práce; e-mailem dostanou upozornění." />
        </div>
      </details>

      <details className="card mb-5 group" open={photos.length > 0 || undefined}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
          <span className="text-[14px] font-semibold text-muted">Fotky ze zakázky ({photos.length})</span>
          <span aria-hidden="true" className="text-[20px] text-muted transition group-open:rotate-45">+</span>
        </summary>
        <div className="border-t border-line p-4">
          <JobPhotos companyId={company.id} jobId={id} photos={photos} canDelete />
        </div>
      </details>

      <JobForm key={draft.id} initial={draft} clients={clients} employees={employees} catalog={catalog} assets={assets} markupPct={company.materialMarkupPct} minMarginPct={company.minMarginPct}
        receipts={receipts} vatPayer={company.vatPayer} trades={trades} quoteSent={documents.some((x) => x.type === "quote" && x.status === "sent")} bottomSpacer={false} />
      <JobHistory companyId={company.id} jobId={id} />
      <DeleteJobButton jobId={id} title={draft.title} issuedDocs={documents.filter((d) => d.number).length} />
      {/* Mobil: místo pod spodní lištou s cenou, ať jde dolistovat ke Smazat zakázku. */}
      <div className="h-28 lg:hidden" aria-hidden="true" />
    </>
  );
}
