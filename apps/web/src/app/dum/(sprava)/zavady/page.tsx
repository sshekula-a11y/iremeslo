import type { Metadata } from "next";
import Link from "next/link";
import { requireSvj, svjBuildings } from "@/lib/svj";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { DEFECT_PRIORITY, DEFECT_STATUS, defectTone, tone, type DefectPriority, type DefectStatus } from "@/lib/svj-labels";
import { NewDefect } from "./NewDefect";

export const metadata: Metadata = { title: "Závady" };

type Row = { id: string; number: number; title: string; status: DefectStatus; priority: DefectPriority; source: string; location: string | null;
  created_at: string; reporter_name: string | null; building_id: string; svj_units: { label: string } | null };

export default async function DefectsPage({ searchParams }: { searchParams: Promise<{ vse?: string }> }) {
  const svj = await requireSvj();
  const supabase = await createClient();
  const all = !!(await searchParams).vse;
  let q = supabase.from("svj_defects").select("id, number, title, status, priority, source, location, created_at, reporter_name, building_id, svj_units(label)")
    .eq("svj_id", svj.id).order("created_at", { ascending: false }).limit(300);
  if (!all) q = q.in("status", ["nova", "resi_se"]);
  const [{ data }, buildings, { data: units }] = await Promise.all([
    q, svjBuildings(svj.id), supabase.from("svj_units").select("id, label, building_id").eq("svj_id", svj.id).order("label"),
  ]);
  const rows = (data ?? []) as unknown as Row[];
  const bname = new Map(buildings.map((b) => [b.id, b.name]));
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_24rem]">
      <section className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h1 className="font-display text-[26px] font-extrabold">Závady</h1>
          <nav className="flex gap-1 text-[14px] font-semibold">
            <Link href="/dum/zavady" className={`rounded-lg px-3 py-1.5 ${!all ? "bg-ink text-white" : "text-muted hover:bg-paper"}`}>Otevřené</Link>
            <Link href="/dum/zavady?vse=1" className={`rounded-lg px-3 py-1.5 ${all ? "bg-ink text-white" : "text-muted hover:bg-paper"}`}>Všechny</Link>
          </nav>
        </div>
        <div className="card divide-y divide-line" data-testid="zavady-seznam">
          {rows.length === 0 && <p className="px-4 py-8 text-center text-muted">{all ? "Zatím žádné závady." : "Žádná otevřená závada. 👍"}</p>}
          {rows.map((d) => (
            <Link key={d.id} href={`/dum/zavady/${d.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-paper/60">
              <span className="min-w-0">
                <span className="block font-semibold">
                  <span className="text-muted">č. {d.number}</span> {d.title}
                  {d.priority !== "bezna" && <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${d.priority === "havarie" ? tone.bad : tone.warn}`}>{DEFECT_PRIORITY[d.priority]}</span>}
                </span>
                <span className="block text-[13px] text-muted">
                  {formatDate(d.created_at)}{buildings.length > 1 ? ` · ${bname.get(d.building_id)}` : ""}{d.svj_units ? ` · ${d.svj_units.label}` : ""}{d.location ? ` · ${d.location}` : ""}
                  {d.source === "odkaz" ? ` · nahlásil(a) ${d.reporter_name ?? "vlastník"} odkazem` : ""}
                </span>
              </span>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold ${defectTone(d.status)}`}>{DEFECT_STATUS[d.status]}</span>
            </Link>
          ))}
        </div>
      </section>
      <aside id="nova" className="card h-fit scroll-mt-20 p-4">
        <h2 className="mb-3 font-display text-[18px] font-extrabold">Zapsat závadu</h2>
        <NewDefect buildings={buildings.map((b) => ({ id: b.id, name: b.name }))} units={(units ?? []) as { id: string; label: string; building_id: string }[]} />
      </aside>
    </div>
  );
}
