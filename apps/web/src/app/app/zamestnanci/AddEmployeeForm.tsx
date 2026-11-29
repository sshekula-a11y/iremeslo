"use client";

import { useFormAction } from "@/lib/use-form-action";
import { addEmployee, type AddEmployeeState } from "./actions";

/** Přidání zaměstnance: při chybě zůstane formulář vyplněný, po uložení se vyčistí. */
export function AddEmployeeForm() {
  const [state, form, pending] = useFormAction<AddEmployeeState>(addEmployee, {}, { resetOnOk: true });
  return (
    <form {...form} className="card space-y-3 p-4">
      <h2 className="font-display text-[17px] font-bold">Přidat zaměstnance</h2>
      <div>
        <label className="label" htmlFor="e-name">Jméno</label>
        <input className="field" id="e-name" name="name" required maxLength={120} />
      </div>
      <div>
        <label className="label" htmlFor="e-phone">Telefon</label>
        <input className="field" id="e-phone" name="phone" type="tel" maxLength={40} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor="e-hour">Kč / hod</label>
          <input className="field num" id="e-hour" name="rate_hour" inputMode="decimal" />
        </div>
        <div>
          <label className="label" htmlFor="e-day">Kč / den</label>
          <input className="field num" id="e-day" name="rate_day" inputMode="decimal" />
        </div>
      </div>
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Ukládám…" : "Přidat zaměstnance"}</button>
      {state.error && <p className="text-[13px] font-medium text-warn" role="alert">{state.error}</p>}
      {state.ok && !pending && <p className="text-[13px] font-medium text-ok" role="status">{state.message}</p>}
    </form>
  );
}
