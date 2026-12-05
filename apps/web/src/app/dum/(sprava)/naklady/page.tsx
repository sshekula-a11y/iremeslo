import type { Metadata } from "next";
import Link from "next/link";
import { requireSvj, svjBuildings } from "@/lib/svj";
import { createClient } from "@/lib/supabase/server";
import { todayInPrague } from "@/lib/calendar";
import { czk, formatDate } from "@/lib/format";
import { toHundredths, toInput } from "@/lib/money";
import { formatCzk } from "@iremeslo/core";
import { categoryLabel, type EntryKind } from "@/lib/svj-labels";
import { deleteEntry, saveEntry } from "../../actions";
import { DangerButton, SvjForm } from "../../SvjForm";
import { FileUpload } from "../../FileBox";
import { FileList, type SvjFile } from "../../FileList";
import { EntryFields } from "./EntryFields";

export const metadata: Metadata = { title: "Náklady a příjmy" };

type Entry = { id: string; kind: EntryKind; category: string; entry_date: string; amount: string; counterparty: string | null; description: string | null;
  document_number: string | null; building_id: string | null; repair_id: string | null; svj_files: SvjFile[] };

export default async function EntriesPage({ searchParams }: { searchParams: Promise<{ rok?: string; druh?: string }> }) {
  const svj = await requireSvj();
  const sp = await searchParams;
  const today = todayInPrague();
  const thisYear = Number(today.slice(0, 4));
  const y = Number(sp.rok);
  const year = Number.isInteger(y) && y >= 2000 && y <= thisYear + 1 ? y : thisYear;
  const kind = sp.druh === "naklad" || sp.druh === "prijem" ? sp.druh : null;
  const supabase = await createClient();
  let q = supabase.from("svj_entries")
    .select("id, kind, category, entry_date, amount, counterparty, description, document_number, building_id, repair_id, svj_files(id, name, size, created_at)")
    .eq("svj_id", svj.id).gte("entry_date", `${year}-01-01`).lte("entry_date", `${year}-12-31`).order("entry_date", { ascending: false }).limit(1000);
  if (kind) q = q.eq("kind", kind);
  const [{ data }, buildings] = await Promise.all([q, svjBuildings(svj.id)]);
  const rows = (data ?? []) as unknown as Entry[];
  const sum = (k: EntryKind) => rows.filter((r) => r.kind === k).reduce((a, r) => a + toHundredths(r.amount), 0);
  const costs = sum("naklad"), income = sum("prijem");
  const link = (p: { rok?: number; druh?: string | null }) => {
    const u = new URLSearchParams();
    const r = p.rok ?? year, d = p.druh === undefined ? kind : p.druh;
    if (r !== thisYear) u.set("rok", String(r));
    if (d) u.set("druh", d);
    const s = u.toString();
    return `/dum/naklady${s ? `?${s}` : ""}`;
  };
  const tab = (on: boolean) => `rounded-lg px-3 py-1.5 ${on ? "bg-ink text-white" : "text-muted hover:bg-paper"}`;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
      <section className="min-w-0 space-y-3">
        <div>
          <h1 className="font-display text-[26px] font-extrabold">Náklady a příjmy</h1>
          <p className="text-[14px] text-muted">Zaplacené opravy se sem zapíší samy. Ostatní faktury, energie, úklid i příspěvky vlastníků zapište ručně – souhrn najdete v <Link href={`/dum/rozpocet${year !== thisYear ? `?rok=${year}` : ""}`} className="font-semibold text-accent-ink underline">rozpočtu</Link>.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">
          <span className="flex gap-1 rounded-xl border border-line bg-white p-1">
            <Link href={link({ rok: year - 1 })} className="rounded-lg px-2 py-1.5 text-muted hover:bg-paper" aria-label="Předchozí rok">←</Link>
            <span className="px-2 py-1.5">{year}</span>
            {year <= thisYear && <Link href={link({ rok: year + 1 })} className="rounded-lg px-2 py-1.5 text-muted hover:bg-paper" aria-label="Další rok">→</Link>}
          </span>
          <span className="flex gap-1 rounded-xl border border-line bg-white p-1">
            <Link href={link({ druh: null })} className={tab(!kind)}>Vše</Link>
            <Link href={link({ druh: "naklad" })} className={tab(kind === "naklad")}>Náklady</Link>
            <Link href={link({ druh: "prijem" })} className={tab(kind === "prijem")}>Příjmy</Link>
          </span>
        </div>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="naklady-souhrn">
          {(!kind || kind === "naklad") && <div className="card p-3"><dt className="text-[12px] font-semibold text-muted">Náklady {year}</dt><dd className="num font-display text-[16px] font-extrabold sm:text-[18px]">{formatCzk(costs)}</dd></div>}
          {(!kind || kind === "prijem") && <div className="card p-3"><dt className="text-[12px] font-semibold text-muted">Příjmy {year}</dt><dd className="num font-display text-[16px] font-extrabold sm:text-[18px]">{formatCzk(income)}</dd></div>}
          {!kind && <div className="card p-3"><dt className="text-[12px] font-semibold text-muted">Rozdíl</dt><dd className={`num font-display text-[16px] font-extrabold sm:text-[18px] ${income - costs < 0 ? "text-warn" : ""}`}>{formatCzk(income - costs)}</dd></div>}
        </dl>
        <div className="card divide-y divide-line" data-testid="naklady-seznam">
          {rows.length === 0 && <p className="px-4 py-8 text-center text-muted">V roce {year} zatím nic. Zapište první náklad nebo příjem vpravo (na telefonu níže).</p>}
          {rows.map((r) => (
            <details key={r.id} className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{r.counterparty || r.description || categoryLabel(r.kind, r.category)}</span>
                  <span className="block truncate text-[13px] text-muted">{formatDate(r.entry_date)} · {categoryLabel(r.kind, r.category)}{r.document_number ? ` · ${r.document_number}` : ""}{r.svj_files.length ? ` · ${r.svj_files.length} příloh` : ""}{r.repair_id ? " · z opravy" : ""}</span>
                </span>
                <span className={`num shrink-0 font-semibold ${r.kind === "prijem" ? "text-[#1f7a4d]" : ""}`}>{r.kind === "prijem" ? "+" : "−"}{czk(r.amount)}</span>
              </summary>
              <div className="space-y-4 border-t border-line bg-paper/60 p-4">
                {r.repair_id ? (
                  <p className="text-[14px]">Zapsáno ze zaplacené opravy. Částku, datum a dodavatele změníte <Link href={`/dum/opravy/${r.repair_id}`} className="font-semibold text-accent-ink underline">u opravy</Link>.</p>
                ) : (
                  <SvjForm action={saveEntry} submit="Uložit změny">
                    <input type="hidden" name="id" value={r.id} />
                    <EntryFields kind={r.kind} category={r.category} date={r.entry_date} amount={toInput(toHundredths(r.amount))} counterparty={r.counterparty ?? ""}
                      documentNumber={r.document_number ?? ""} description={r.description ?? ""} building={r.building_id} buildings={buildings} />
                  </SvjForm>
                )}
                {!r.repair_id && (
                  <div className="space-y-2">
                    <p className="label">Doklady</p>
                    <FileList files={r.svj_files} />
                    <FileUpload svj={svj.id} entry={r.id} label="Nahrát fakturu nebo doklad" />
                  </div>
                )}
                {!r.repair_id && <form action={deleteEntry}><input type="hidden" name="id" value={r.id} /><DangerButton label="Smazat položku" confirm="Smazat položku i s doklady?" /></form>}
              </div>
            </details>
          ))}
        </div>
      </section>
      <aside id="novy" className="card h-fit p-4">
        <h2 className="mb-3 font-display text-[18px] font-extrabold">Zapsat náklad nebo příjem</h2>
        <SvjForm action={saveEntry} submit="Zapsat" reset testid="novy-naklad">
          <EntryFields kind={kind === "prijem" ? "prijem" : "naklad"} date={today} buildings={buildings} />
        </SvjForm>
        <p className="mt-3 text-[12px] text-muted">Fakturu nebo výpis přiložíte po uložení – otevřete položku v seznamu.</p>
      </aside>
    </div>
  );
}
