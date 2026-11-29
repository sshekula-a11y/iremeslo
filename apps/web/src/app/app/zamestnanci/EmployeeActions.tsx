"use client";

import { useActionState, useState } from "react";
import { useFormAction } from "@/lib/use-form-action";
import { deleteEmployee, removeAccess, setEmployeeActive, updateEmployee, type EmployeeState } from "./actions";

export interface EmployeeCard { id: string; name: string; phone: string | null; rate_hour: string; rate_day: string; active: boolean; user_id: string | null }

const show = (v: string) => String(Number(v)).replace(".", ",");

function Status({ s }: { s: EmployeeState }) {
  if (s.error) return <p className="text-[13px] font-medium text-warn" role="alert">{s.error}</p>;
  if (s.ok) return <p className="text-[13px] font-medium text-ok" role="status">{s.message}</p>;
  return null;
}

/** Úprava, vyřazení, smazání a odebrání přístupu u karty zaměstnance. */
export function EmployeeActions({ e, isOwner }: { e: EmployeeCard; isOwner: boolean }) {
  const [open, setOpen] = useState(false);
  const [saveState, saveForm, saving] = useFormAction<EmployeeState>(updateEmployee, {});
  const [delState, del, deleting] = useActionState<EmployeeState, FormData>(deleteEmployee, {});
  const [accState, acc, removing] = useActionState<EmployeeState, FormData>(removeAccess, {});
  const p = `emp-${e.id.slice(0, 8)}`;

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <button type="button" className="min-h-11 text-[14px] font-semibold text-accent-ink underline sm:min-h-0" aria-expanded={open} aria-controls={`${p}-form`} onClick={() => setOpen((o) => !o)}>
          {open ? "Zavřít úpravy" : "Upravit"}
        </button>
        <form action={setEmployeeActive}>
          <input type="hidden" name="id" value={e.id} />
          <input type="hidden" name="active" value={e.active ? "0" : "1"} />
          <button className="min-h-11 text-[14px] text-muted underline hover:text-ink sm:min-h-0">{e.active ? "Vyřadit" : "Vrátit mezi aktivní"}</button>
        </form>
        {!e.user_id && (
          <form action={del} onSubmit={(ev) => { if (!confirm(`Smazat zaměstnance „${e.name}“?\n\nPokud je v nějaké zakázce, jen ho vyřadíme – staré zakázky zůstanou beze změny.`)) ev.preventDefault(); }}>
            <input type="hidden" name="id" value={e.id} />
            <button className="min-h-11 text-[14px] text-muted underline hover:text-warn sm:min-h-0" disabled={deleting}>{deleting ? "Mažu…" : "Smazat"}</button>
          </form>
        )}
        {e.user_id && isOwner && (
          <form action={acc} onSubmit={(ev) => { if (!confirm(`Odebrat přístup do aplikace zaměstnanci „${e.name}“?\n\nKarta zaměstnance i jeho zakázky zůstanou, jen se už nepřihlásí.`)) ev.preventDefault(); }}>
            <input type="hidden" name="id" value={e.id} />
            <button className="min-h-11 text-[14px] text-muted underline hover:text-warn sm:min-h-0" disabled={removing}>{removing ? "Odebírám…" : "Odebrat přístup do aplikace"}</button>
          </form>
        )}
      </div>
      <Status s={delState} />
      <Status s={accState} />
      {open && (
        <form id={`${p}-form`} {...saveForm} className="mt-3 space-y-3 rounded-xl border border-line bg-paper/60 p-3">
          <input type="hidden" name="id" value={e.id} />
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor={`${p}-name`}>Jméno</label>
              <input className="field" id={`${p}-name`} name="name" required maxLength={120} defaultValue={e.name} />
            </div>
            <div>
              <label className="label" htmlFor={`${p}-phone`}>Telefon</label>
              <input className="field" id={`${p}-phone`} name="phone" type="tel" maxLength={40} defaultValue={e.phone ?? ""} />
            </div>
            <div>
              <label className="label" htmlFor={`${p}-hour`}>Kč / hod</label>
              <input className="field num" id={`${p}-hour`} name="rate_hour" inputMode="decimal" defaultValue={show(e.rate_hour)} />
            </div>
            <div>
              <label className="label" htmlFor={`${p}-day`}>Kč / den</label>
              <input className="field num" id={`${p}-day`} name="rate_day" inputMode="decimal" defaultValue={show(e.rate_day)} />
            </div>
          </div>
          <p className="text-[12px] text-muted">Nové sazby se použijí v nových řádcích zakázek. Už spočítané zakázky se nemění.</p>
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn-primary min-h-10" disabled={saving}>{saving ? "Ukládám…" : "Uložit změny"}</button>
            <Status s={saveState} />
          </div>
        </form>
      )}
    </div>
  );
}
