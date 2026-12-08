import { createClient } from "@/lib/supabase/server";
import { JOB_STATUSES } from "@/lib/labels";
import { DOC_STATUS_LABELS, DOC_TYPE_LABELS } from "@/lib/documents/load";

interface HistoryItem {
  at: string; kind: string; who?: string | null; number?: string | null; doc_type?: string; version?: number; to?: string | null; note?: string | null;
  changes?: Record<string, [unknown, unknown]> | null;
}

const when = (ts: string) => new Date(ts).toLocaleString("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
const jobStatus = (s: unknown) => JOB_STATUSES[s as keyof typeof JOB_STATUSES] ?? String(s ?? "–");
const FIELD = { title: "název", date_from: "začátek", date_to: "konec", client_id: "zákazník", site_address: "adresa" } as Record<string, string>;

function describe(e: HistoryItem): string {
  const doc = `${DOC_TYPE_LABELS[e.doc_type ?? ""] ?? "Doklad"} ${e.number ?? ""}`.trim();
  switch (e.kind) {
    case "job_insert": return "Zakázka založena";
    case "job_delete": return "Zakázka smazána";
    case "job_update": {
      const c = e.changes ?? {};
      const parts: string[] = [];
      if (c.status) parts.push(`stav ${jobStatus(c.status[0])} → ${jobStatus(c.status[1])}`);
      const other = Object.keys(c).filter((k) => k !== "status").map((k) => FIELD[k] ?? k);
      if (other.length) parts.push(`změna: ${other.join(", ")}`);
      return parts.length ? `Zakázka – ${parts.join("; ")}` : "Zakázka upravena";
    }
    case "doc_insert": return `Koncept: ${DOC_TYPE_LABELS[e.doc_type ?? ""] ?? "doklad"}`;
    case "doc_update": {
      const s = e.changes?.status;
      if (s && s[0] === "draft") return `Vystaveno: ${doc}`;
      if (s) return `${doc}: ${DOC_STATUS_LABELS[String(s[1])] ?? String(s[1])}`;
      return `Upraveno: ${doc}`;
    }
    case "doc_delete": return "Koncept dokladu smazán";
    case "quote_sent": return `Nabídka ${e.number ?? ""}${e.version && e.version > 1 ? ` (${e.version}. verze)` : ""} odeslána zákazníkovi${e.to ? ` na ${e.to}` : " odkazem"}`;
    case "quote_reminded": return `Zákazníkovi odešla připomínka nabídky ${e.number ?? ""}${e.to ? ` na ${e.to}` : ""}`;
    case "quote_opened": return `Zákazník otevřel nabídku ${e.number ?? ""}`;
    case "quote_accepted": return `Zákazník přijal nabídku ${e.number ?? ""}`;
    case "quote_rejected": return `Zákazník odmítl nabídku ${e.number ?? ""}`;
    default: return e.kind;
  }
}

/** Historie zakázky: změny stavu, doklady a schválení nabídky – kdo a kdy. */
export async function JobHistory({ companyId, jobId }: { companyId: string; jobId: string }) {
  const { data, error } = await (await createClient()).rpc("job_history", { p_company: companyId, p_job: jobId });
  if (error) return null;
  const items = ((data ?? []) as HistoryItem[]).slice(0, 100);
  if (items.length === 0) return null;
  return (
    <details className="card mt-5 group">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="text-[14px] font-semibold text-muted">Historie zakázky ({items.length})</span>
        <span aria-hidden="true" className="text-[20px] text-muted transition group-open:rotate-45">+</span>
      </summary>
      <ol className="divide-y divide-line border-t border-line">
        {items.map((e, i) => (
          <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-2 text-[14px]">
            <span className={e.kind === "quote_accepted" ? "font-semibold text-ok" : e.kind === "quote_rejected" ? "font-semibold text-warn" : ""}>
              {describe(e)}
              {e.note && <span className="block text-[13px] text-muted">„{e.note}“</span>}
            </span>
            <span className="num text-[12px] text-muted">{when(e.at)}{e.who ? ` · ${e.who}` : ""}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}
