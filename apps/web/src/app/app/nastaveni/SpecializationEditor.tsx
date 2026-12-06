"use client";

import { useMemo, useState, useTransition } from "react";
import { MAX_SPECIALIZATIONS, type Specialization } from "@/lib/catalog";
import { ServicePicker } from "@/components/catalog/ServicePicker";
import { saveSpecializations } from "./actions";

/**
 * Specializace firmy: konkrétní obory, kategorie nebo služby z katalogu (např. „Oprava DSG“).
 * Kde firma pracuje, určuje jedna „Oblast působení“ pro celou firmu (v upozorněních), ne kraje u každé služby.
 * Čím konkrétnější výběr, tím přesnější poptávky – firma s jen celým hlavním oborem dostane poptávku,
 * až když v kraji není žádný specialista.
 */
export function SpecializationEditor({ initial, canEdit }: { initial: Specialization[]; canEdit: boolean }) {
  const [items, setItems] = useState<Specialization[]>(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial.map((i) => i.category_id)));
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string } | null>(null);
  const [pending, start] = useTransition();
  const key = JSON.stringify(items.map((i) => i.category_id));
  const dirty = key !== saved;
  const full = items.length >= MAX_SPECIALIZATIONS;
  const exclude = useMemo(() => items.map((i) => i.category_id), [items]);

  const remove = (id: string) => { setMsg(null); setItems((v) => v.filter((s) => s.category_id !== id)); };

  return (
    <section id="specializace" className="scroll-mt-4 space-y-3" aria-labelledby="specializace-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="specializace-title" className="font-display text-[17px] font-bold">Specializace</h3>
        <p className="num text-[14px] font-semibold text-muted" aria-live="polite">{items.length} z {MAX_SPECIALIZATIONS}</p>
      </div>
      <p className="text-[14px] text-muted">
        Vyberte, co děláte – obor, kategorii nebo konkrétní službu (např. „Oprava DSG“, „Mytí fasád“). Podle toho vám posíláme poptávky:
        čím konkrétnější výběr, tím přesnější poptávky. Kraje, kde pracujete, nastavíte níže v <a href="#oblast-pusobeni" className="font-semibold text-accent-ink underline">oblasti působení</a>.
      </p>

      {items.length > 0 ? (
        <ul className="space-y-2" data-testid="specializace-seznam">
          {items.map((s) => (
            <li key={s.category_id} className={`rounded-xl border px-3 py-2.5 ${s.active ? "border-line bg-white" : "border-warn/40 bg-warn-soft"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span>
                  <span className="block text-[15px] font-semibold">{s.name}</span>
                  <span className="block text-[13px] text-muted">{s.breadcrumb}{!s.active && " · služba už v katalogu není aktivní"}</span>
                </span>
                {canEdit && (
                  <button type="button" className="text-[14px] font-semibold text-warn underline" onClick={() => remove(s.category_id)} aria-label={`Odebrat ${s.name}`}>Odebrat</button>
                )}
              </div>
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
            onPick={(c) => { if (!c) return; setMsg(null); setItems((v) => [...v, { category_id: c.id, name: c.name, path: c.path, breadcrumb: c.breadcrumb, active: true }]); }} />
        </div>
      )}
      {full && canEdit && <p className="text-[13px] text-muted">Máte {MAX_SPECIALIZATIONS} specializací. Pro další nejdřív některou odeberte, nebo vyberte nadřazenou kategorii.</p>}

      {canEdit ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-dark min-h-10" disabled={pending || !dirty} onClick={() => start(async () => {
            const res = await saveSpecializations(items.map((i) => i.category_id));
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
