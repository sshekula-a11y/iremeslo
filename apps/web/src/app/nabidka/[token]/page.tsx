import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { DocumentPaper } from "@/components/DocumentPaper";
import { PdfDownload } from "@/components/PdfDownload";
import { createClient } from "@/lib/supabase/server";
import { buildView } from "@/lib/documents/load";
import { czk, formatDate } from "@/lib/format";
import { QuoteDecision } from "./QuoteDecision";

export const metadata: Metadata = { title: "Cenová nabídka", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

type QuoteData =
  | { state: "invalid" }
  | { state: "expired"; supplier: string | null; number: string }
  | { state: "superseded"; supplier: string | null; number: string; newer: string | null }
  | {
      state: "open" | "accepted" | "rejected";
      version: number;
      expires_at: string;
      theme: string | null;
      decision: { decision: "accepted" | "rejected"; name: string; note: string | null; decided_at: string } | null;
      document: { type: string; number: string; issue_date: string | null; taxable_date: string | null; due_date: string | null; valid_until: string | null; total_due: number; snapshot: Record<string, unknown> };
    };

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main>
      <SiteHeader />
      <div className="mx-auto max-w-xl px-4 py-12">
        <div className="card space-y-2 p-6">
          <h1 className="font-display text-[24px] font-extrabold">{title}</h1>
          <div className="text-muted">{children}</div>
        </div>
      </div>
    </main>
  );
}

const when = (ts: string) => new Date(ts).toLocaleString("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Veřejná stránka: zákazník si přes odkaz od řemeslníka prohlédne cenovou nabídku a přijme ji, nebo odmítne. */
export default async function QuotePage({ params }: PageProps<"/nabidka/[token]">) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_quote", { p_token: token });
  const r = (data ?? { state: "invalid" }) as QuoteData;

  if (r.state === "invalid") {
    return <Notice title="Odkaz neplatí">Odkaz na nabídku je neplatný, nebo ho firma zrušila. Požádejte ji o nový.</Notice>;
  }
  if (r.state === "superseded") {
    return <Notice title="Nabídka byla nahrazena">{r.supplier ? <strong className="text-ink">{r.supplier}</strong> : "Firma"} vám poslala novější verzi nabídky{r.newer ? <> (<span className="num">{r.newer}</span>)</> : ""}. Otevřete prosím odkaz z posledního e-mailu nebo zprávy.</Notice>;
  }
  if (r.state === "expired") {
    return <Notice title="Platnost nabídky vypršela">Nabídka <span className="num">{r.number}</span> už neplatí. Požádejte {r.supplier ? <strong className="text-ink">{r.supplier}</strong> : "firmu"} o aktuální nabídku.</Notice>;
  }

  const d = r.document;
  const view = await buildView(d.type, d.snapshot, d.number, d.due_date, {
    number: d.number, issueDate: d.issue_date, validUntil: d.valid_until, taxableDate: d.taxable_date, dueDate: d.due_date,
    theme: r.theme ?? "oranzova", logoUrl: null, stampUrl: null, signatureUrl: null,
  });
  const supplier = (d.snapshot.supplier as { name?: string } | undefined)?.name ?? "Firma";
  const customer = d.snapshot.customer as { name?: string; ico?: string | null; email?: string | null } | null | undefined;
  const dec = r.decision;

  return (
    <main>
      <SiteHeader />
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-6">
        <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="nabidka-h">
          {dec ? (
            <>
              <h1 id="nabidka-h" className={`font-display text-[24px] font-extrabold ${dec.decision === "accepted" ? "text-ok" : ""}`}>
                {dec.decision === "accepted" ? "Nabídka přijata ✓" : "Nabídka odmítnuta"}
              </h1>
              <p>
                {dec.decision === "accepted" ? "Přijali" : "Odmítli"} jste cenovou nabídku <span className="num">{d.number}</span> ({dec.name}, {when(dec.decided_at)}).
                {" "}<strong>{supplier}</strong> o tom dostal zprávu{dec.decision === "accepted" ? " a ozve se vám kvůli termínu" : ""}.
              </p>
              {dec.decision === "accepted" && (
                <p className="text-[14px] text-muted">Přijetí nabídky vyjadřuje souhlas s cenou a rozsahem prací. Nejde o podpis smlouvy o dílo – tu vám firma případně pošle zvlášť.</p>
              )}
              <PdfDownload view={view} fileName={`Nabidka-${d.number}.pdf`} />
            </>
          ) : (
            <>
              <h1 id="nabidka-h" className="font-display text-[24px] font-extrabold">Cenová nabídka <span className="num">{d.number}</span></h1>
              <p className="text-muted">
                <strong className="text-ink">{supplier}</strong> vám posílá cenovou nabídku{r.version > 1 ? ` (${r.version}. verze)` : ""} na{" "}
                <strong className="num text-ink">{czk(d.total_due)}</strong>. Prohlédněte si ji níže a dejte firmě vědět, jestli ji přijímáte.
                {d.valid_until && <> Nabídka platí do {formatDate(d.valid_until)}.</>}
              </p>
              <QuoteDecision token={token} defaultName={customer && !customer.ico ? customer.name ?? "" : ""} />
            </>
          )}
        </section>
        <DocumentPaper v={view} />
      </div>
    </main>
  );
}
