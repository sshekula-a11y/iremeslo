import type { Metadata } from "next";
import { requireSvj, svjBuildings } from "@/lib/svj";
import { createClient } from "@/lib/supabase/server";
import { todayInPrague } from "@/lib/calendar";
import { formatDate } from "@/lib/format";
import { daysTo, revisionLabel, revisionTone, type RevisionKind } from "@/lib/svj-labels";
import { deleteRevision, revisionDone, saveRevision } from "../../actions";
import { DangerButton, Field, SvjForm } from "../../SvjForm";
import { FileUpload } from "../../FileBox";
import { FileList, type SvjFile } from "../../FileList";
import { RevisionFields } from "./RevisionFields";

export const metadata: Metadata = { title: "Revize" };

type Rev = { id: string; kind: RevisionKind; title: string; last_on: string | null; next_on: string; interval_months: number; building_id: string;
  supplier_name: string | null; supplier_email: string | null; supplier_phone: string | null; note: string | null; svj_files: SvjFile[] };

export default async function RevisionsPage() {
  const svj = await requireSvj();
  const supabase = await createClient();
  const today = todayInPrague();
  const [{ data }, buildings] = await Promise.all([
    supabase.from("svj_revisions").select("id, kind, title, last_on, next_on, interval_months, building_id, supplier_name, supplier_email, supplier_phone, note, svj_files(id, name, size, created_at)")
      .eq("svj_id", svj.id).order("next_on"),
    svjBuildings(svj.id),
  ]);
  const rows = (data ?? []) as unknown as Rev[];
  const bname = new Map(buildings.map((b) => [b.id, b.name]));
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
      <section className="min-w-0 space-y-3">
        <div>
          <h1 className="font-display text-[26px] font-extrabold">Revize a kontroly</h1>
          <p className="text-[14px] text-muted">Upozorníme e-mailem všechny členy výboru 30 a 7 dní před termínem a po jeho propadnutí. Po revizi zadejte datum – další termín se spočítá sám.</p>
        </div>
        <div className="card divide-y divide-line" data-testid="revize-seznam">
          {rows.length === 0 && <p className="px-4 py-8 text-center text-muted">Zatím žádné revize. Přidejte elektroinstalaci, hromosvod, plyn nebo výtah vpravo.</p>}
          {rows.map((r) => {
            const days = daysTo(r.next_on, today);
            return (
              <details key={r.id} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0">
                    <span className="block font-semibold">{r.title}</span>
                    <span className="block text-[13px] text-muted">
                      {buildings.length > 1 ? `${bname.get(r.building_id)} · ` : ""}{r.last_on ? `naposledy ${formatDate(r.last_on)} · ` : ""}každých {r.interval_months} měs.{r.supplier_name ? ` · ${r.supplier_name}` : ""}
                      {r.svj_files.length ? ` · ${r.svj_files.length} příloh` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="num block font-semibold">{formatDate(r.next_on)}</span>
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-[12px] font-bold ${revisionTone(days)}`}>{revisionLabel(days)}</span>
                  </span>
                </summary>
                <div className="grid gap-5 border-t border-line bg-paper/60 p-4 md:grid-cols-2">
                  <div className="space-y-4">
                    <SvjForm action={revisionDone} submit="Zapsat provedení" testid="revize-provedena">
                      <input type="hidden" name="id" value={r.id} />
                      <Field label="Revize provedena dne" name="done_on" type="date" defaultValue={today} required />
                    </SvjForm>
                    <div className="space-y-2">
                      <p className="label">Revizní zprávy</p>
                      <FileList files={r.svj_files} />
                      <FileUpload svj={svj.id} revision={r.id} label="Nahrát revizní zprávu" />
                    </div>
                  </div>
                  <div>
                    <SvjForm action={saveRevision} submit="Uložit změny">
                      <input type="hidden" name="id" value={r.id} />
                      <RevisionFields kind={r.kind} title={r.title} months={r.interval_months} />
                      <div className="grid grid-cols-2 gap-2">
                        <Field label="Poslední revize" name="last_on" type="date" defaultValue={r.last_on ?? ""} />
                        <Field label="Příští termín" name="next_on" type="date" defaultValue={r.next_on} hint="Bez poslední revize" />
                      </div>
                      <Field label="Revizní technik / firma" name="supplier_name" defaultValue={r.supplier_name ?? ""} maxLength={200} />
                      <div className="grid grid-cols-2 gap-2">
                        <Field label="Telefon" name="supplier_phone" defaultValue={r.supplier_phone ?? ""} maxLength={30} />
                        <Field label="E-mail" name="supplier_email" type="email" defaultValue={r.supplier_email ?? ""} maxLength={254} />
                      </div>
                      <label className="block"><span className="label">Poznámka</span><textarea name="note" defaultValue={r.note ?? ""} maxLength={2000} rows={2} className="field min-h-16 py-2" /></label>
                    </SvjForm>
                    <form action={deleteRevision} className="mt-3"><input type="hidden" name="id" value={r.id} /><DangerButton label="Smazat revizi" confirm={`Smazat „${r.title}“ i s revizními zprávami?`} /></form>
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      </section>
      <aside className="card h-fit p-4">
        <h2 className="mb-3 font-display text-[18px] font-extrabold">Přidat revizi</h2>
        <SvjForm action={saveRevision} submit="Přidat revizi" reset testid="nova-revize">
          {buildings.length > 1 ? (
            <label className="block"><span className="label">Dům</span>
              <select name="building" className="field">{buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          ) : <input type="hidden" name="building" value={buildings[0]?.id ?? ""} />}
          <RevisionFields />
          <Field label="Poslední revize" name="last_on" type="date" hint="Příští termín se spočítá z intervalu." />
          <Field label="…nebo rovnou příští termín" name="next_on" type="date" />
          <Field label="Revizní technik / firma" name="supplier_name" maxLength={200} />
          <Field label="Telefon technika" name="supplier_phone" maxLength={30} />
        </SvjForm>
      </aside>
    </div>
  );
}
