import type { Metadata } from "next";
import { requireSvj, svjBuildings } from "@/lib/svj";
import { createClient } from "@/lib/supabase/server";
import { PERSON_ROLE, UNIT_KIND, type PersonRole, type UnitKind } from "@/lib/svj-labels";
import { deletePerson, deleteUnit, savePerson, saveUnit } from "../../actions";
import { DangerButton, Field, SvjForm } from "../../SvjForm";

export const metadata: Metadata = { title: "Jednotky a vlastníci" };

type Person = { id: string; name: string; role: PersonRole; email: string | null; phone: string | null; note: string | null };
type Unit = { id: string; building_id: string; label: string; kind: UnitKind; floor: string | null; area_m2: string | null; share_num: number | null; share_den: number | null; note: string | null; svj_people: Person[] };

const czNum = (v: string | null) => (v ? String(Number(v)).replace(".", ",") : "");

function UnitFields({ u }: { u?: Unit }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Označení" name="label" defaultValue={u?.label} required maxLength={40} placeholder="1234/5 nebo Byt 12" />
        <label className="block"><span className="label">Druh</span>
          <select name="kind" defaultValue={u?.kind ?? "byt"} className="field">{Object.entries(UNIT_KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <Field label="Podlaží" name="floor" defaultValue={u?.floor ?? ""} maxLength={20} />
        <Field label="Plocha (m²)" name="area" defaultValue={czNum(u?.area_m2 ?? null)} inputMode="decimal" />
      </div>
      <Field label="Podíl na společných částech" name="share" defaultValue={u?.share_num ? `${u.share_num}/${u.share_den}` : ""} placeholder="6123/100000" hint="Jako zlomek, jak je v prohlášení vlastníka." />
    </>
  );
}

export default async function UnitsPage() {
  const svj = await requireSvj();
  const supabase = await createClient();
  const [{ data }, buildings] = await Promise.all([
    supabase.from("svj_units").select("id, building_id, label, kind, floor, area_m2, share_num, share_den, note, svj_people(id, name, role, email, phone, note)").eq("svj_id", svj.id).order("label"),
    svjBuildings(svj.id),
  ]);
  const units = ((data ?? []) as unknown as Unit[]).sort((a, b) => a.label.localeCompare(b.label, "cs", { numeric: true }));
  const shareSum = units.reduce((s, u) => s + (u.share_num && u.share_den ? u.share_num / u.share_den : 0), 0);
  const withShare = units.filter((u) => u.share_num).length;
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
      <section className="min-w-0 space-y-3">
        <div>
          <h1 className="font-display text-[26px] font-extrabold">Jednotky a vlastníci</h1>
          <p className="text-[14px] text-muted">
            {units.length} jednotek{withShare ? ` · součet zadaných podílů ${(shareSum * 100).toLocaleString("cs-CZ", { maximumFractionDigits: 3 })} %` : ""}
            {withShare === units.length && units.length > 0 && Math.abs(shareSum - 1) > 0.00001 ? " – podíly nedávají dohromady 100 %, zkontrolujte je" : ""}
          </p>
        </div>
        {buildings.map((b) => {
          const list = units.filter((u) => u.building_id === b.id);
          return (
            <div key={b.id} className="space-y-2">
              {buildings.length > 1 && <h2 className="font-display text-[18px] font-extrabold">{b.name}</h2>}
              <div className="card divide-y divide-line" data-testid="jednotky-seznam">
                {list.length === 0 && <p className="px-4 py-8 text-center text-muted">Zatím žádné jednotky. Přidejte je vpravo (na telefonu níže).</p>}
                {list.map((u) => (
                  <details key={u.id} className="group">
                    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0">
                        <span className="block font-semibold">{u.label} <span className="font-normal text-muted">· {UNIT_KIND[u.kind]}{u.floor ? ` · ${u.floor}. NP` : ""}{u.area_m2 ? ` · ${czNum(u.area_m2)} m²` : ""}</span></span>
                        <span className="block truncate text-[13px] text-muted">{u.svj_people.length ? u.svj_people.map((p) => `${p.name} (${PERSON_ROLE[p.role].toLowerCase()})`).join(", ") : "bez vlastníka"}</span>
                      </span>
                      <span className="shrink-0 text-right text-[13px] text-muted">{u.share_num ? `${u.share_num}/${u.share_den}` : ""}<span className="block font-semibold text-accent-ink group-open:hidden">Upravit</span></span>
                    </summary>
                    <div className="grid gap-5 border-t border-line bg-paper/60 p-4 md:grid-cols-2">
                      <div className="space-y-3">
                        <p className="label">Vlastníci a nájemníci</p>
                        {u.svj_people.map((p) => (
                          <details key={p.id} className="rounded-xl border border-line bg-white">
                            <summary className="cursor-pointer list-none px-3 py-2 text-[14px] [&::-webkit-details-marker]:hidden">
                              <strong>{p.name}</strong> · {PERSON_ROLE[p.role]}{p.phone ? ` · ${p.phone}` : ""}{p.email ? ` · ${p.email}` : ""}
                            </summary>
                            <div className="border-t border-line p-3">
                              <SvjForm action={savePerson} submit="Uložit"><input type="hidden" name="id" value={p.id} /><PersonFields p={p} /></SvjForm>
                              <form action={deletePerson} className="mt-2"><input type="hidden" name="id" value={p.id} /><DangerButton label="Odebrat" confirm={`Odebrat ${p.name}?`} /></form>
                            </div>
                          </details>
                        ))}
                        <div className="rounded-xl border border-dashed border-line bg-white p-3">
                          <SvjForm action={savePerson} submit="Přidat osobu" reset testid="pridat-osobu"><input type="hidden" name="unit" value={u.id} /><PersonFields /></SvjForm>
                        </div>
                      </div>
                      <div>
                        <SvjForm action={saveUnit} submit="Uložit jednotku"><input type="hidden" name="id" value={u.id} /><UnitFields u={u} /></SvjForm>
                        <form action={deleteUnit} className="mt-3"><input type="hidden" name="id" value={u.id} /><DangerButton label="Smazat jednotku" confirm={`Smazat jednotku ${u.label} i s vlastníky?`} /></form>
                      </div>
                    </div>
                  </details>
                ))}
              </div>
            </div>
          );
        })}
      </section>
      <aside className="card h-fit p-4">
        <h2 className="mb-3 font-display text-[18px] font-extrabold">Přidat jednotku</h2>
        <SvjForm action={saveUnit} submit="Přidat jednotku" reset testid="nova-jednotka">
          {buildings.length > 1 ? (
            <label className="block"><span className="label">Dům</span>
              <select name="building" className="field">{buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          ) : <input type="hidden" name="building" value={buildings[0]?.id ?? ""} />}
          <UnitFields />
        </SvjForm>
        <p className="mt-4 text-[12px] text-muted">Kontakty na vlastníky vidí jen členové výboru a správce tohoto SVJ. Za jejich zákonné zpracování odpovídá SVJ.</p>
      </aside>
    </div>
  );
}

function PersonFields({ p }: { p?: Person }) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Jméno" name="name" defaultValue={p?.name} required minLength={2} maxLength={120} />
        <label className="block"><span className="label">Vztah</span>
          <select name="role" defaultValue={p?.role ?? "vlastnik"} className="field">{Object.entries(PERSON_ROLE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <Field label="Telefon" name="phone" defaultValue={p?.phone ?? ""} maxLength={30} />
        <Field label="E-mail" name="email" type="email" defaultValue={p?.email ?? ""} maxLength={254} />
      </div>
    </div>
  );
}
