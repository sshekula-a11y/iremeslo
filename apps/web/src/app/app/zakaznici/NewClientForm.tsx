"use client";

import { useState } from "react";
import { useFormAction } from "@/lib/use-form-action";
import { addClient, type ClientState } from "./actions";
import { NewClientFields } from "./NewClientFields";

/** Nový zákazník: při chybě zůstane formulář vyplněný, po uložení se vyčistí. */
export function NewClientForm() {
  const [round, setRound] = useState(0);
  const [state, form, pending] = useFormAction<ClientState>(async (prev, data) => {
    const r = await addClient(prev, data);
    if (r.ok) setRound((x) => x + 1);
    return r;
  }, {}, { resetOnOk: true });
  return (
    <form {...form} id="novy-zakaznik" className="card scroll-mt-20 space-y-3 p-4">
      <h2 className="font-display text-[17px] font-bold">Nový zákazník</h2>
      <NewClientFields key={round} />
      <label className="flex items-start gap-2 text-[13px] text-muted">
        <input type="checkbox" name="consent" className="mt-0.5 size-4 accent-accent" />
        Zákazník souhlasí se zasíláním nabídek e-mailem
      </label>
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Ukládám…" : "Uložit zákazníka"}</button>
      {state.error && <p className="text-[13px] font-medium text-warn" role="alert">{state.error}</p>}
      {state.ok && !pending && <p className="text-[13px] font-medium text-ok" role="status">{state.message}</p>}
    </form>
  );
}
