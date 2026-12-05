import type { Metadata } from "next";
import Link from "next/link";
import { formatCzk } from "@iremeslo/core";
import { requireSvj, svjBuildings } from "@/lib/svj";
import { createClient } from "@/lib/supabase/server";
import { toHundredths } from "@/lib/money";
import { formatDate } from "@/lib/format";
import { REPAIR_STATUS, repairTone, type RepairStatus } from "@/lib/svj-labels";
import { createRepair } from "../../actions";
import { Field, SvjForm } from "../../SvjForm";

export const metadata: Metadata = { title: "Opravy" };

type Row = { id: string; title: string; status: RepairStatus; supplier_name: string | null; price_estimate: string | null; price_final: string | null; created_at: string; planned_on: string | null };

export default async function RepairsPage() {
  const svj = await requireSvj();
  const supabase = await createClient();
  const [{ data }, buildings] = await Promise.all([
    supabase.from("svj_repairs").select("id, title, status, supplier_name, price_estimate, price_final, created_at, planned_on").eq("svj_id", svj.id).order("created_at", { ascending: false }).limit(300),
    svjBuildings(svj.id),
  ]);
  const rows = (data ?? []) as Row[];
  const year = new Date().getFullYear();
  const paidThisYear = rows.filter((r) => r.status === "zaplaceno" && r.created_at.startsWith(String(year))).reduce((s, r) => s + toHundredths(r.price_final ?? r.price_estimate), 0);
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
      <section className="min-w-0 space-y-3">
        <div>
          <h1 className="font-display text-[26px] font-extrabold">Opravy</h1>
          <p className="text-[14px] text-muted">Od závady přes poptávku a objednávku až po předání a fakturu.{paidThisYear ? ` Zaplaceno za opravy založené v roce ${year}: ${formatCzk(paidThisYear)}.` : ""}</p>
        </div>
        <div className="card divide-y divide-line" data-testid="opravy-seznam">
          {rows.length === 0 && <p className="px-4 py-8 text-center text-muted">Zatím žádné opravy. Založte ji vpravo, nebo přímo u závady.</p>}
          {rows.map((r) => {
            const price = toHundredths(r.price_final ?? r.price_estimate);
            return (
              <Link key={r.id} href={`/dum/opravy/${r.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-paper/60">
                <span className="min-w-0">
                  <span className="block font-semibold">{r.title}</span>
                  <span className="block text-[13px] text-muted">{r.supplier_name ?? "bez dodavatele"}{r.planned_on ? ` · termín ${formatDate(r.planned_on)}` : ""}</span>
                </span>
                <span className="shrink-0 text-right">
                  {price > 0 && <span className="num block font-semibold">{formatCzk(price)}</span>}
                  <span className={`inline-block rounded-full px-2.5 py-1 text-[12px] font-bold ${repairTone(r.status)}`}>{REPAIR_STATUS[r.status]}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>
      <aside className="card h-fit p-4">
        <h2 className="mb-3 font-display text-[18px] font-extrabold">Nová oprava</h2>
        <SvjForm action={createRepair} submit="Založit opravu" testid="nova-oprava">
          <Field label="Co se má opravit" name="title" required minLength={3} maxLength={120} placeholder="např. Výměna zvonkového tabla" />
          {buildings.length > 1 ? (
            <label className="block"><span className="label">Dům</span>
              <select name="building" className="field">{buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          ) : <input type="hidden" name="building" value={buildings[0]?.id ?? ""} />}
          <label className="block"><span className="label">Popis</span><textarea name="description" maxLength={4000} rows={3} className="field min-h-20 py-2" /></label>
        </SvjForm>
      </aside>
    </div>
  );
}
