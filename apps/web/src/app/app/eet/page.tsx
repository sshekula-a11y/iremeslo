import type { Metadata } from "next";
import Link from "next/link";
import { formatCzk } from "@iremeslo/core";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { toHundredths } from "@/lib/money";
import { eetMissing, lateOk, loadEet, type EetRecord } from "@/lib/eet/service";
import { EetRetryAll, EetRowActions } from "./EetActions";

export const metadata: Metadata = { title: "Evidované tržby (EET)" };

const when = (iso: string) => new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export default async function EetPage() {
  const company = await requireStaff();
  const supabase = await createClient();
  const [s, { data }] = await Promise.all([
    loadEet(company.id),
    supabase.from("eet_records").select("*, documents(number, type)").eq("company_id", company.id).order("created_at", { ascending: false }).limit(300),
  ]);
  const rows = (data ?? []) as (EetRecord & { documents: { number: string | null; type: string } | null })[];
  const stornoed = new Set(rows.filter((r) => r.storno_of).map((r) => r.storno_of));
  const pending = rows.filter((r) => r.status === "pending");
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" }).format(new Date());
  const todaySum = rows.filter((r) => r.status === "ok" && r.environment === "production" && r.sale_at && new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" }).format(new Date(r.sale_at)) === today)
    .reduce((a, r) => a + toHundredths(r.amount), 0);
  const missing = eetMissing(s);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[26px] font-extrabold">Evidované tržby (EET)</h1>
        <Link href="/app/nastaveni/eet" className="btn-ghost">Nastavení EET</Link>
      </div>
      {!s?.enabled || missing ? (
        <div className="card bg-paper p-4 text-[14px]" data-testid="eet-vypnuto">
          <strong>Evidence tržeb je vypnutá.</strong> {missing && missing !== "EET není nastavené." ? `${missing} ` : ""}
          Zapnete ji v <Link href="/app/nastaveni/eet" className="font-semibold text-accent-ink underline">Nastavení EET</Link> – stačí pokladní certifikát a číslo evidenční jednotky z DIS+.
        </div>
      ) : (
        <p className="text-[14px] text-muted">
          {s.environment === "playground" ? "Zkušební prostředí – tržby se do EET nezapočítávají. " : ""}
          Platby hotově a kartou se evidují samy. Dnes přijato v EET: <strong className="num text-ink">{formatCzk(todaySum)}</strong>.
        </p>
      )}
      {pending.length > 0 && (
        <div className="card border-warn/40 bg-warn-soft p-4 text-[14px] text-warn" role="alert" data-testid="eet-cekajici">
          <p><strong>{pending.length} {pending.length === 1 ? "tržba čeká" : pending.length < 5 ? "tržby čekají" : "tržeb čeká"} na odeslání.</strong> Zákon dává na dodatečné odeslání 48 hodin od přijetí platby.</p>
          <div className="mt-2"><EetRetryAll /></div>
        </div>
      )}
      <div className="card divide-y divide-line" data-testid="eet-trzby">
        {rows.length === 0 && <p className="px-4 py-10 text-center text-muted">Zatím žádné evidované tržby.</p>}
        {rows.map((r) => {
          const amt = toHundredths(r.amount);
          return (
            <div key={r.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3" data-status={r.status}>
              <div className="min-w-0">
                <p className="font-semibold">
                  <span className="num">{r.seq}</span>
                  <span className="font-normal text-muted"> · {when(r.sale_at)}{r.storno_of ? " · storno" : ""}{r.environment === "playground" ? " · zkušební" : ""}</span>
                </p>
                <p className="text-[13px] text-muted">
                  {r.documents?.number ? <Link href={`/app/doklady/${r.document_id}`} className="underline">{r.documents.number}</Link> : "bez dokladu"}
                  {r.status === "ok" && <> · POK <span className="num break-all text-ink" data-testid="eet-pok">{r.pok}</span></>}
                  {r.status === "pending" && <> · <span className="font-semibold text-warn">čeká na odeslání{lateOk(r) ? "" : " – lhůta 48 h vypršela"}</span>{r.error_text ? ` (${r.error_text})` : ""}</>}
                  {r.status === "error" && <> · <span className="font-semibold text-warn">EET odmítlo: {r.error_text}</span></>}
                  {stornoed.has(r.id) && " · stornováno"}
                </p>
                {r.warnings?.length > 0 && <p className="text-[12px] text-warn">Upozornění EET: {r.warnings.map((w) => w.text).join("; ")}</p>}
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className={`num font-semibold ${amt < 0 ? "text-warn" : ""}`}>{formatCzk(amt)}</span>
                <EetRowActions id={r.id} canResend={r.status !== "ok"} canStorno={r.status === "ok" && !r.storno_of && !stornoed.has(r.id)} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
