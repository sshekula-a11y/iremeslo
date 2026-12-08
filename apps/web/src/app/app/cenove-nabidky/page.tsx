import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { czk, formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Cenové nabídky" };

interface Quote {
  id: string; number: string; status: string; issue_date: string; total_due: string; customer: string | null;
  job_id: string | null; job_title: string | null; sent_at: string | null; sent_to: string | null; opened_at: string | null;
  superseded: boolean; expired: boolean; decision: "accepted" | "rejected" | null; decided_at: string | null;
}

type State = "accepted" | "rejected" | "opened" | "sent" | "draft" | "old";
const STATE: Record<State, { label: string; cls: string }> = {
  accepted: { label: "Přijata zákazníkem", cls: "bg-ok-soft text-ok" },
  rejected: { label: "Odmítnuta", cls: "bg-warn-soft text-warn" },
  opened: { label: "Zákazník otevřel", cls: "bg-accent-soft text-accent-ink" },
  sent: { label: "Čeká na zákazníka", cls: "bg-accent-soft text-accent-ink" },
  draft: { label: "Neodeslaná", cls: "bg-paper text-muted ring-1 ring-line" },
  old: { label: "Nahrazena / neplatná", cls: "bg-paper text-muted ring-1 ring-line" },
};
const FILTERS = [
  { id: "vse", label: "Vše" },
  { id: "ceka", label: "Čeká na zákazníka" },
  { id: "prijate", label: "Přijaté" },
  { id: "odmitnute", label: "Odmítnuté" },
] as const;

function stateOf(q: Quote): State {
  if (q.decision) return q.decision;
  if (q.status === "canceled" || q.superseded || (q.sent_at && q.expired)) return "old";
  if (!q.sent_at) return "draft";
  return q.opened_at ? "opened" : "sent";
}
const day = (ts: string) => formatDate(new Date(ts).toLocaleDateString("sv-SE", { timeZone: "Europe/Prague" }));

/** Cenové nabídky firmy: komu odešly a jak zákazník rozhodl. */
export default async function QuotesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const company = await requireStaff();
  const sp = await searchParams;
  const f = FILTERS.find((x) => x.id === sp.f)?.id ?? "vse";
  const { data } = await (await createClient()).rpc("my_quotes", { p_company: company.id });
  const all = ((data ?? []) as Quote[]).map((q) => ({ ...q, state: stateOf(q) }));
  const count = (s: State[]) => all.filter((q) => s.includes(q.state)).length;
  const shown = all.filter((q) => f === "vse" ? true : f === "ceka" ? q.state === "sent" || q.state === "opened" || q.state === "draft"
    : f === "prijate" ? q.state === "accepted" : q.state === "rejected");

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[24px] font-extrabold">Cenové nabídky</h1>
          <p className="text-[14px] text-muted">Nabídky poslané zákazníkům ke schválení a jak rozhodli.</p>
        </div>
        <Link href="/app/zakazky/nova?cil=nabidka" className="btn-primary">+ Nová nabídka</Link>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="card p-3 sm:p-4"><p className="text-[13px] text-muted">Čeká</p><p className="num font-display text-[22px] font-extrabold">{count(["sent", "opened", "draft"])}</p></div>
        <div className="card p-3 sm:p-4"><p className="text-[13px] text-muted">Přijato</p><p className="num font-display text-[22px] font-extrabold text-ok">{count(["accepted"])}</p></div>
        <div className="card p-3 sm:p-4"><p className="text-[13px] text-muted">Odmítnuto</p><p className="num font-display text-[22px] font-extrabold">{count(["rejected"])}</p></div>
      </div>

      <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Filtr nabídek">
        {FILTERS.map((x) => (
          <Link key={x.id} href={x.id === "vse" ? "/app/cenove-nabidky" : `/app/cenove-nabidky?f=${x.id}`} aria-current={f === x.id ? "page" : undefined}
            className={`shrink-0 rounded-full px-3 py-1.5 text-[14px] font-semibold ${f === x.id ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink"}`}>{x.label}</Link>
        ))}
      </nav>

      {all.length === 0 ? (
        <div className="card p-6 text-center">
          <p className="font-semibold">Zatím nemáte žádnou cenovou nabídku.</p>
          <p className="mt-1 text-[14px] text-muted">Vyplňte zákazníka a práci, dole klepněte na „Poslat ke schválení“ – zákazník nabídku jedním kliknutím přijme.</p>
          <Link href="/app/zakazky/nova?cil=nabidka" className="btn-primary mt-4 inline-flex">Vytvořit nabídku</Link>
        </div>
      ) : shown.length === 0 ? (
        <p className="card p-4 text-[14px] text-muted">Žádná nabídka v tomto filtru.</p>
      ) : (
        <ul className="card divide-y divide-line" data-testid="cenove-nabidky">
          {shown.map((q) => (
            <li key={q.id}>
              <Link href={`/app/doklady/${q.id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-paper">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{q.job_title ?? q.customer ?? "Nabídka"}</span>
                  <span className="block truncate text-[13px] text-muted">
                    <span className="num">{q.number}</span>{q.customer ? ` · ${q.customer}` : ""}
                    {q.decided_at ? ` · ${q.decision === "accepted" ? "přijal" : "odmítl"} ${day(q.decided_at)}` : q.sent_at ? ` · odesláno ${day(q.sent_at)}` : ` · vystaveno ${formatDate(q.issue_date)}`}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className={`inline-block rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${STATE[q.state].cls}`}>{STATE[q.state].label}</span>
                  <span className="num mt-1 block text-[14px] font-semibold">{czk(q.total_due)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
