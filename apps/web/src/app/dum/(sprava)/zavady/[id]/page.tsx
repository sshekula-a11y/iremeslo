import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSvj } from "@/lib/svj";
import { createClient } from "@/lib/supabase/server";
import { DEFECT_PRIORITY, DEFECT_STATUS, REPAIR_STATUS, defectTone, type DefectPriority, type DefectStatus, type RepairStatus } from "@/lib/svj-labels";
import { addDefectNote, createRepair, deleteDefect, setDefectStatus, tellReporter } from "../../../actions";
import { DangerButton, SvjForm } from "../../../SvjForm";

export const metadata: Metadata = { title: "Závada" };

type Defect = { id: string; number: number; title: string; description: string; location: string | null; status: DefectStatus; priority: DefectPriority;
  source: string; reporter_name: string | null; reporter_email: string | null; reporter_phone: string | null; photos_folder: string | null; created_at: string;
  svj_buildings: { name: string; street: string; city: string } | null; svj_units: { label: string } | null };

const when = (iso: string) => new Date(iso).toLocaleString("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function DefectPage({ params }: { params: Promise<{ id: string }> }) {
  const svj = await requireSvj();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("svj_defects")
    .select("id, number, title, description, location, status, priority, source, reporter_name, reporter_email, reporter_phone, photos_folder, created_at, svj_buildings(name, street, city), svj_units(label)")
    .eq("id", id).eq("svj_id", svj.id).maybeSingle();
  const d = data as unknown as Defect | null;
  if (!d) notFound();
  const [{ data: events }, { data: repairs }, photos] = await Promise.all([
    supabase.from("svj_defect_events").select("id, kind, text, created_at").eq("defect_id", id).order("created_at"),
    supabase.from("svj_repairs").select("id, title, status").eq("defect_id", id).order("created_at"),
    d.photos_folder
      ? supabase.storage.from("svj-photos").list(d.photos_folder, { limit: 10, sortBy: { column: "created_at", order: "asc" } })
          .then(async ({ data: files }) => {
            const names = (files ?? []).filter((f) => f.name !== ".emptyFolderPlaceholder").map((f) => `${d.photos_folder}/${f.name}`);
            if (!names.length) return [];
            const { data: signed } = await supabase.storage.from("svj-photos").createSignedUrls(names, 3600);
            return (signed ?? []).map((s) => s.signedUrl).filter(Boolean) as string[];
          })
      : Promise.resolve([] as string[]),
  ]);
  return (
    <div className="space-y-5">
      <Link href="/dum/zavady" className="text-[14px] font-semibold text-accent-ink">← Závady</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-extrabold leading-tight"><span className="text-muted">č. {d.number}</span> {d.title}</h1>
          <p className="text-[14px] text-muted">{d.svj_buildings?.name}{d.svj_units ? ` · ${d.svj_units.label}` : ""}{d.location ? ` · ${d.location}` : ""} · {when(d.created_at)}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-[13px] font-bold ${defectTone(d.status)}`} data-testid="zavada-stav">{DEFECT_STATUS[d.status]}</span>
      </div>
      <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
        <section className="min-w-0 space-y-4">
          <div className="card space-y-3 p-4">
            {d.priority !== "bezna" && <p className="font-bold text-warn">{DEFECT_PRIORITY[d.priority]}</p>}
            {d.description ? <p className="whitespace-pre-line">{d.description}</p> : <p className="text-muted">Bez popisu.</p>}
            {photos.length > 0 && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="zavada-fotky">
                {photos.map((u) => (
                  <a key={u} href={u} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-xl border border-line">
                    {/* eslint-disable-next-line @next/next/no-img-element -- podepsaný odkaz ze soukromého úložiště */}
                    <img src={u} alt="Fotka závady" className="h-full w-full object-cover" />
                  </a>
                ))}
              </div>
            )}
            {(d.reporter_name || d.reporter_email || d.reporter_phone) && (
              <p className="border-t border-line pt-3 text-[14px]">
                <span className="text-muted">Nahlásil(a): </span>{d.reporter_name}
                {d.reporter_phone && <> · <a href={`tel:${d.reporter_phone}`} className="underline">{d.reporter_phone}</a></>}
                {d.reporter_email && <> · <a href={`mailto:${d.reporter_email}`} className="underline">{d.reporter_email}</a></>}
              </p>
            )}
          </div>
          <div className="card p-4">
            <h2 className="mb-2 font-display text-[17px] font-extrabold">Historie</h2>
            <ul className="space-y-2 text-[14px]" data-testid="zavada-historie">
              {(events ?? []).map((e) => (
                <li key={e.id}><span className="text-muted">{when(e.created_at)}</span> – <span className="whitespace-pre-line">{e.text}</span></li>
              ))}
            </ul>
            <div className="mt-3 border-t border-line pt-3">
              <SvjForm action={addDefectNote} submit="Přidat poznámku" reset>
                <input type="hidden" name="id" value={d.id} />
                <textarea name="text" required maxLength={2000} rows={2} className="field min-h-16 py-2" aria-label="Poznámka" placeholder="Např. volali jsme instalatéra, přijde ve čtvrtek." />
              </SvjForm>
            </div>
          </div>
        </section>
        <aside className="space-y-4">
          <form action={setDefectStatus} className="card space-y-3 p-4" data-testid="zavada-stav-form">
            <input type="hidden" name="id" value={d.id} />
            <label className="block"><span className="label">Stav</span>
              <select name="status" defaultValue={d.status} className="field">
                {Object.entries(DEFECT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></label>
            <label className="block"><span className="label">Naléhavost</span>
              <select name="priority" defaultValue={d.priority} className="field">
                {Object.entries(DEFECT_PRIORITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></label>
            <button className="btn-dark">Uložit stav</button>
          </form>
          <div className="card space-y-3 p-4">
            <h2 className="font-display text-[17px] font-extrabold">Oprava</h2>
            {(repairs ?? []).map((r) => (
              <Link key={r.id} href={`/dum/opravy/${r.id}`} className="block rounded-xl border border-line p-3 hover:bg-paper">
                <span className="block font-semibold">{r.title}</span>
                <span className="text-[13px] text-muted">{REPAIR_STATUS[r.status as RepairStatus]}</span>
              </Link>
            ))}
            <SvjForm action={createRepair} submit={(repairs ?? []).length ? "Založit další opravu" : "Založit opravu"} testid="zalozit-opravu">
              <input type="hidden" name="defect" value={d.id} />
              <p className="text-[13px] text-muted">Oprava převezme popis závady. Dodavatele pak můžete poptat přes iRemeslo.</p>
            </SvjForm>
          </div>
          {d.source === "odkaz" && d.reporter_email && (
            <div className="card p-4">
              <h2 className="mb-2 font-display text-[17px] font-extrabold">Dát vědět nahlašovateli</h2>
              <SvjForm action={tellReporter} submit="Poslat e-mail" testid="oznamit-nahlasovateli">
                <input type="hidden" name="id" value={d.id} />
                <p className="text-[13px] text-muted">E-mail s aktuálním stavem ({DEFECT_STATUS[d.status]}) a vaší zprávou.</p>
                <textarea name="message" maxLength={1500} rows={3} className="field min-h-20 py-2" aria-label="Zpráva" placeholder="Např. Oprava proběhne v pondělí dopoledne." />
              </SvjForm>
            </div>
          )}
          <form action={deleteDefect}>
            <input type="hidden" name="id" value={d.id} />
            <DangerButton label="Smazat závadu (např. omylem zapsanou)" confirm="Opravdu smazat závadu i s fotkami a historií?" />
          </form>
        </aside>
      </div>
    </div>
  );
}
