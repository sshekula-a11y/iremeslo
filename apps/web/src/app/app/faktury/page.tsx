import type { Metadata } from "next";
import Link from "next/link";
import { ActionMenu } from "@/components/ActionMenu";
import { plural } from "@/lib/svj-labels";
import { formatCzk } from "@iremeslo/core";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { toHundredths } from "@/lib/money";
import { czk, formatDate } from "@/lib/format";
import { todayInPrague } from "@/lib/calendar";
import { DOC_TYPE_LABELS } from "@/lib/documents/load";
import { DocStatusBadge, docState, type DocState } from "@/components/DocStatusBadge";
import { ImportedPdfLink } from "./ImportedPdfLink";
import { ImportedBulkBar, QuickPaid } from "./ImportedTools";

export const metadata: Metadata = { title: "Faktury" };

/** id formuláře hromadné změny stavu (ImportedTools.tsx) – políčka v řádcích se k němu hlásí atributem form */
const BULK_FORM = "prevzate-stav";

interface Doc {
  id: string; type: string; number: string; status: string; issue_date: string | null; due_date: string | null;
  total_due: string; clients: { name: string } | null; payments: { amount: string }[] | null;
}
interface Imported {
  id: string; kind: string; number: string; issue_date: string | null; due_date: string | null; customer_name: string;
  total: string; currency: string; source: string | null; pdf_path: string | null; paid_on: string | null; payment_status: string;
  variable_symbol: string | null; taxable_date: string | null; vat_base: string | null; vat_amount: string | null;
}

/** Jeden řádek seznamu – faktura vystavená v iŘemeslu nebo převzatá z jiného programu. */
type Row =
  | { from: "app"; key: string; date: string; state: DocState; cents: number; doc: Doc }
  | { from: "imported"; key: string; date: string; state: DocState; cents: number; inv: Imported };

export default async function InvoicesPage({ searchParams }: PageProps<"/app/faktury">) {
  const company = await requireStaff();
  const { f } = await searchParams;
  const filter = typeof f === "string" ? f : "";
  const today = todayInPrague();
  const supabase = await createClient();

  const [{ data: docs }, { data: imp }] = await Promise.all([
    supabase.from("documents")
      .select("id, type, number, status, issue_date, due_date, total_due, clients(name), payments(amount)")
      .eq("company_id", company.id)
      .in("type", ["invoice", "invoice_non_payer", "advance", "ddpp", "credit_note"])
      .not("number", "is", null)
      .neq("status", "canceled")
      .order("issue_date", { ascending: false })
      .limit(1000),
    supabase.from("imported_invoices")
      .select("id, kind, number, issue_date, due_date, customer_name, total, currency, source, pdf_path, paid_on, payment_status, variable_symbol, taxable_date, vat_base, vat_amount")
      .eq("company_id", company.id)
      .order("issue_date", { ascending: false })
      .limit(1000),
  ]);

  const all: Row[] = [
    ...((docs ?? []) as unknown as Doc[]).map((d): Row => {
      // Opravný doklad: do součtů jen peníze skutečně vrácené zákazníkovi (záporně). Vyrovnaný zápočtem
      // (zrušil nezaplacenou fakturu) nic nemění – stornovaná faktura se nepočítá.
      if (d.type === "credit_note") {
        const back = (d.payments ?? []).reduce((a, p) => a + toHundredths(p.amount), 0);
        return { from: "app", key: d.id, date: d.issue_date ?? "", doc: d, state: back ? "paid" : "info", cents: back };
      }
      return {
        from: "app", key: d.id, date: d.issue_date ?? "", doc: d,
        state: docState(d.type, d.status, d.due_date, today), cents: d.type === "ddpp" ? 0 : toHundredths(d.total_due),
      };
    }),
    ...((imp ?? []) as Imported[]).map((i): Row => ({
      from: "imported", key: i.id, date: i.issue_date ?? "", inv: i, cents: i.currency === "CZK" ? toHundredths(i.total) : 0,
      state: i.payment_status === "paid" ? "paid" : i.payment_status === "unknown" ? "unknown" : i.due_date && i.due_date < today ? "overdue" : "unpaid",
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  // Součty za všechny faktury (vlastní i převzaté), bez ohledu na filtr
  const money = all.filter((r) => r.state !== "info");
  const sum = (rows: Row[]) => rows.reduce((s, r) => s + r.cents, 0);
  const paid = money.filter((r) => r.state === "paid");
  const open = money.filter((r) => r.state === "unpaid" || r.state === "overdue");
  const overdue = money.filter((r) => r.state === "overdue");
  const unknown = money.filter((r) => r.state === "unknown");
  const importedCount = all.filter((r) => r.from === "imported").length;

  const FILTERS: [string, string, number][] = [
    ["", "Vše", all.length],
    ["nezaplacene", "Čeká na platbu", open.length],
    ["po-splatnosti", "Po splatnosti", overdue.length],
    ["zaplacene", "Zaplacené", paid.length],
    ...(unknown.length ? [["neovereno", "Platba neověřena", unknown.length] as [string, string, number]] : []),
    ...(importedCount ? [["prevzate", "Převzaté", importedCount] as [string, string, number]] : []),
  ];
  const rows = all.filter((r) =>
    filter === "nezaplacene" ? r.state === "unpaid" || r.state === "overdue"
    : filter === "po-splatnosti" ? r.state === "overdue"
    : filter === "zaplacene" ? r.state === "paid"
    : filter === "neovereno" ? r.state === "unknown"
    : filter === "prevzate" ? r.from === "imported"
    : true);
  const shown = rows.slice(0, 400);
  const shownImported = shown.filter((r) => r.from === "imported").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[26px] font-extrabold">Faktury</h1>
        <div className="flex flex-wrap items-center gap-2">
          <ActionMenu label="Další" items={[
            { href: "/app/faktury/import", label: "Převzít z jiného programu", hint: "ZIP s PDF nebo ISDOC (FakturaOnline, Fakturoid…)" },
            { href: "/app/faktury/export", label: "Export pro účetní", hint: "ZIP s PDF a ISDOC za období" },
            { href: "/app/doklady", label: "Všechny doklady a listiny", hint: "nabídky, smlouvy, upomínky, pokladní doklady" },
            { href: "/app/nastaveni/faktura", label: "Vzhled faktury", hint: "barva, logo, razítko a podpis" },
          ]} />
          <ActionMenu primary label="+ Vystavit fakturu" items={[
            { href: "/app/faktury/rychla", label: "Rychlá faktura", hint: "vyplníte zákazníka a položky – hotovo" },
            { href: "/app/faktury/nova", label: "Ze zakázky", hint: "položky a zálohy se převezmou ze zakázky" },
          ]} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="faktury-souhrn">
        <Card label={`Fakturováno celkem (${money.length})`} value={formatCzk(sum(money))} testId="faktury-celkem" />
        <Card label={`Zaplaceno (${paid.length})`} value={formatCzk(sum(paid))} tone="ok" />
        <Card label={`Čeká na platbu (${open.length})`} value={formatCzk(sum(open))} />
        <Card label={`Po splatnosti (${overdue.length})`} value={formatCzk(sum(overdue))} tone={overdue.length ? "warn" : undefined} />
      </div>

      {unknown.length > 0 && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-accent px-4 py-3" data-testid="prevzate-neovereno">
          <p className="text-[14px]">
            <b>{unknown.length} {plural(unknown.length, "převzatá faktura", "převzaté faktury", "převzatých faktur")} za {formatCzk(sum(unknown))}</b> {unknown.length === 1 ? "nemá" : unknown.length <= 4 ? "nemají" : "nemá"} ověřený stav platby, proto nejsou v „Zaplaceno“ ani „Čeká na platbu“.
            {filter !== "neovereno" && <> <Link href="?f=neovereno" className="font-semibold text-accent-ink underline">Zobrazit a označit</Link></>}
          </p>
        </div>
      )}

      <nav className="flex gap-1 overflow-x-auto" aria-label="Filtr">
        {FILTERS.map(([key, label, n]) => (
          <Link key={key} href={key ? `?f=${key}` : "?"} aria-current={filter === key ? "page" : undefined}
            className={`shrink-0 inline-flex min-h-11 items-center rounded-full px-3 py-1.5 sm:min-h-0 text-[14px] font-medium ${filter === key ? "bg-ink text-white" : "border border-line bg-white text-muted hover:text-ink"}`}>
            {label} <span className="num ml-1 opacity-70">{n}</span>
          </Link>
        ))}
      </nav>

      {shownImported > 0 && (
        <ImportedBulkBar count={shownImported} />
      )}

      {filter && rows.length > 0 && (
        <p className="num text-[14px] text-muted" data-testid="faktury-filtr-soucet">Ve filtru {rows.length} faktur · celkem {formatCzk(sum(rows.filter((r) => r.state !== "info")))}</p>
      )}

      <div className="card divide-y divide-line">
        {shown.length === 0 && <p className="px-4 py-10 text-center text-muted">{filter ? "Žádné faktury v tomto filtru." : "Zatím žádné faktury. Vystavíte je tlačítkem „Vystavit fakturu“, nebo je převezmete z jiného programu (Další → Převzít z jiného programu)."}</p>}
        {shown.map((r) => r.from === "app" ? (
          <div key={r.key} className="space-y-2 px-4 py-3 hover:bg-paper" data-testid="faktura-radek">
            <div className="flex items-start gap-3">
              <Link href={`/app/doklady/${r.doc.id}`} className="min-w-0 flex-1">
                <p className="break-words font-semibold">{r.doc.clients?.name ?? "Bez odběratele"}</p>
                <p className="text-[13px] text-muted"><span className="num">{r.doc.number}</span> · {DOC_TYPE_LABELS[r.doc.type]}</p>
                <p className="num text-[13px] text-muted">vystaveno {formatDate(r.doc.issue_date)}{r.doc.due_date && r.doc.type !== "ddpp" && r.doc.type !== "credit_note" ? ` · splatnost ${formatDate(r.doc.due_date)}` : ""}</p>
              </Link>
              <div className="shrink-0 text-right">
                <p className="num whitespace-nowrap font-semibold">{czk(r.doc.total_due)}</p>
                <DueInfo state={r.state} due={r.doc.due_date} today={today} />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <DocStatusBadge state={r.state} />
              {(r.state === "unpaid" || r.state === "overdue") && <QuickPaid id={r.doc.id} number={r.doc.number} imported={false} today={today} />}
            </div>
          </div>
        ) : (
          <div key={r.key} className="space-y-2 px-4 py-3" data-testid="prevzata-faktura">
            <div className="flex items-start gap-3">
              <input type="checkbox" name="ids" value={r.inv.id} form={BULK_FORM} className="mt-1 size-5 shrink-0" aria-label={`Vybrat fakturu ${r.inv.number}`} />
              <div className="min-w-0 flex-1">
                <p className="break-words font-semibold" data-testid="prevzata-odberatel">{r.inv.customer_name}</p>
                <p className="text-[13px] text-muted"><span className="num">{r.inv.number}</span> · {r.inv.kind === "advance" ? "Zálohová faktura" : "Faktura"} · převzatá{r.inv.source ? ` z ${r.inv.source}` : ""}</p>
                <p className="num text-[13px] text-muted">
                  vystaveno {formatDate(r.inv.issue_date)}{r.inv.due_date ? ` · splatnost ${formatDate(r.inv.due_date)}` : ""}{r.inv.paid_on ? ` · zaplaceno ${formatDate(r.inv.paid_on)}` : ""}
                </p>
                {(r.inv.variable_symbol || r.inv.taxable_date || r.inv.vat_base) && (
                  <p className="num break-words text-[13px] text-muted" data-testid="prevzata-udaje">
                    {[r.inv.variable_symbol && `VS ${r.inv.variable_symbol}`, r.inv.taxable_date && `DUZP ${formatDate(r.inv.taxable_date)}`,
                      r.inv.vat_base && `základ ${czk(r.inv.vat_base)}`, r.inv.vat_amount && `DPH ${czk(r.inv.vat_amount)}`].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
              <div className="shrink-0 text-right">
                <p className="num whitespace-nowrap font-semibold">{r.inv.currency === "CZK" ? czk(r.inv.total) : `${r.inv.total} ${r.inv.currency}`}</p>
                <DueInfo state={r.state} due={r.inv.due_date} today={today} />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pl-8">
              <DocStatusBadge state={r.state} />
              {r.state !== "paid" && <QuickPaid id={r.inv.id} number={r.inv.number} imported today={today} />}
              {r.inv.pdf_path && <ImportedPdfLink id={r.inv.id} />}
            </div>
          </div>
        ))}
      </div>
      {rows.length > shown.length && <p className="text-center text-[13px] text-muted">Zobrazeno prvních {shown.length} z {rows.length} faktur – zužte výběr filtrem.</p>}
    </div>
  );
}

function Card({ label, value, tone, testId }: { label: string; value: string; tone?: "ok" | "warn"; testId?: string }) {
  return (
    <div className="card min-w-0 px-3 py-3 sm:px-4" data-testid={testId}>
      <p className="text-[13px] text-muted">{label}</p>
      <p className={`num whitespace-nowrap font-display text-[17px] font-extrabold leading-tight min-[400px]:text-[19px] sm:text-[22px] ${tone === "warn" ? "text-warn" : tone === "ok" ? "text-ok" : ""}`}>{value}</p>
    </div>
  );
}

/** Kolik dní zbývá do splatnosti, nebo kolik dní je faktura po splatnosti (jen u nezaplacených). */
function DueInfo({ state, due, today }: { state: DocState; due: string | null; today: string }) {
  if (!due || state === "paid" || state === "info") return null;
  const days = Math.round((Date.parse(due) - Date.parse(today)) / 86_400_000);
  const n = Math.abs(days);
  const dni = n === 1 ? "den" : n >= 2 && n <= 4 ? "dny" : "dní";
  const text = days === 0 ? "splatná dnes" : days > 0 ? `splatnost za ${n} ${dni}` : `${n} ${dni} po splatnosti`;
  return <span className={`num block text-[13px] font-medium ${days < 0 ? "text-warn" : days <= 3 ? "text-accent-ink" : "text-muted"}`} data-testid="dni-splatnost">{text}</span>;
}
