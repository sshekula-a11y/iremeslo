"use client";

import { useMemo, useState, useTransition } from "react";
import { MAX_SPECIALIZATIONS, type Specialization } from "@/lib/catalog";
import { ServicePicker } from "@/components/catalog/ServicePicker";
import { REGIONS, REGION_LABEL } from "@/lib/inquiries";
import { RegionMap } from "@/components/RegionMap";
import { saveSpecializations } from "./actions";

/**
 * Specializace firmy: konkrétní obory, kategorie nebo služby z katalogu (např. „Oprava DSG“) a u každé kraje.
 * Čím konkrétnější výběr, tím přesnější poptávky – firma s jen celým hlavním oborem dostane poptávku,
 * až když v kraji není žádný specialista.
 */
export function SpecializationEditor({ initial, canEdit, alertRegions }: { initial: Specialization[]; canEdit: boolean; alertRegions: string[] }) {
  const [items, setItems] = useState<Specialization[]>(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial.map((i) => [i.category_id, [...i.regions].sort()])));
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string } | null>(null);
  const [pending, start] = useTransition();
  const key = JSON.stringify(items.map((i) => [i.category_id, [...i.regions].sort()]));
  const dirty = key !== saved;
  const full = items.length >= MAX_SPECIALIZATIONS;
  const exclude = useMemo(() => items.map((i) => i.category_id), [items]);
  const fallback = alertRegions.length ? alertRegions.map((r) => REGION_LABEL[r]).join(", ") : "celá ČR";

  const update = (id: string, f: (s: Specialization) => Specialization | null) => {
    setMsg(null);
    setItems((v) => v.flatMap((s) => (s.category_id === id ? (f(s) ? [f(s)!] : []) : [s])));
  };

  return (
    <section id="specializace" className="scroll-mt-4 space-y-3" aria-labelledby="specializace-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="specializace-title" className="font-display text-[17px] font-bold">Specializace a kraje</h3>
        <p className="num text-[14px] font-semibold text-muted" aria-live="polite">{items.length} z {MAX_SPECIALIZATIONS}</p>
      </div>
      <p className="text-[14px] text-muted">
        Vyberte, co děláte – obor, kategorii nebo konkrétní službu (např. „Oprava DSG“, „Mytí fasád“). Podle toho vám posíláme poptávky:
        čím konkrétnější výběr, tím přesnější poptávky. U každé specializace můžete omezit kraje (jinak platí kraje z upozornění: {fallback}).
      </p>

      {items.length > 0 ? (
        <ul className="space-y-2" data-testid="specializace-seznam">
          {items.map((s) => (
            <li key={s.category_id} className={`rounded-xl border px-3 py-2.5 ${s.active ? "border-line bg-white" : "border-warn/40 bg-warn-soft"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span>
                  <span className="block text-[15px] font-semibold">{s.name}</span>
                  <span className="block text-[13px] text-muted">{s.breadcrumb}{!s.active && " · služba už v katalogu není aktivní"}</span>
                  <span className="block text-[13px]">
                    Kraje: <strong>{s.regions.length ? s.regions.map((r) => REGION_LABEL[r]).join(", ") : `podle upozornění (${fallback})`}</strong>
                  </span>
                </span>
                {canEdit && (
                  <span className="flex gap-3 text-[14px] font-semibold">
                    <button type="button" className="text-accent-ink underline" aria-expanded={open === s.category_id}
                      onClick={() => setOpen(open === s.category_id ? null : s.category_id)}>Kraje</button>
                    <button type="button" className="text-warn underline" onClick={() => update(s.category_id, () => null)} aria-label={`Odebrat ${s.name}`}>Odebrat</button>
                  </span>
                )}
              </div>
              {open === s.category_id && canEdit && (
                <>
                <div className="mt-2">
                  <RegionMap selected={s.regions} label={`Kraje pro ${s.name}`}
                    onToggle={(id) => update(s.category_id, (x) => ({ ...x, regions: x.regions.includes(id) ? x.regions.filter((r) => r !== id) : [...x.regions, id] }))} />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`Kraje pro ${s.name}`}>
                  {REGIONS.map(([id, label]) => {
                    const on = s.regions.includes(id);
                    return (
                      <button key={id} type="button" aria-pressed={on}
                        onClick={() => update(s.category_id, (x) => ({ ...x, regions: on ? x.regions.filter((r) => r !== id) : [...x.regions, id] }))}
                        className={`inline-flex min-h-10 items-center rounded-full px-3 text-[13px] font-semibold ring-1 ${on ? "bg-accent-soft text-ink ring-accent" : "bg-white text-ink/80 ring-line hover:bg-paper"}`}>{label}</button>
                    );
                  })}
                </div>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl bg-accent-soft px-3 py-2 text-[14px]">Zatím nemáte žádnou specializaci – bez ní vám nepošleme žádné poptávky.</p>
      )}

      {canEdit && !full && (
        <div>
          <label className="label" htmlFor="specializace-pridat">Přidat specializaci</label>
          <ServicePicker id="specializace-pridat" value={null} exclude={exclude} placeholder="např. oprava převodovek, malování, úklid kanceláří"
            onPick={(c) => { if (!c) return; setMsg(null); setItems((v) => [...v, { category_id: c.id, name: c.name, path: c.path, breadcrumb: c.breadcrumb, regions: [], active: true }]); }} />
        </div>
      )}
      {full && canEdit && <p className="text-[13px] text-muted">Máte {MAX_SPECIALIZATIONS} specializací. Pro další nejdřív některou odeberte, nebo vyberte nadřazenou kategorii.</p>}

      {canEdit ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-dark min-h-10" disabled={pending || !dirty} onClick={() => start(async () => {
            const res = await saveSpecializations(items.map((i) => ({ category_id: i.category_id, regions: i.regions })));
            setMsg(res);
            if (res.ok) setSaved(key);
          })}>{pending ? "Ukládám…" : "Uložit specializace"}</button>
          {msg?.error && <p className="text-[13px] font-medium text-warn" role="alert">{msg.error}</p>}
          {msg?.ok && !dirty && <p className="text-[13px] font-medium text-ok" role="status">Uloženo</p>}
        </div>
      ) : <p className="text-[13px] text-muted">Specializace může měnit majitel firmy.</p>}
    </section>
  );
}
