"use client";

import { useState } from "react";
import { useFormAction } from "@/lib/use-form-action";
import { setNewPassword, type NewPasswordState } from "./actions";

export function NewPasswordForm({ token }: { token: string }) {
  const [state, form, pending] = useFormAction<NewPasswordState>(setNewPassword, {});
  const [show, setShow] = useState(false);
  return (
    <form {...form} className="space-y-4">
      <input type="hidden" name="t" value={token} />
      <div>
        <label className="label" htmlFor="password">Nové heslo</label>
        <input className="field" id="password" name="password" type={show ? "text" : "password"} minLength={8} maxLength={72} required autoComplete="new-password" />
        <p className="mt-1 text-[13px] text-muted">Alespoň 8 znaků.</p>
      </div>
      <div>
        <label className="label" htmlFor="password2">Nové heslo znovu</label>
        <input className="field" id="password2" name="password2" type={show ? "text" : "password"} minLength={8} maxLength={72} required autoComplete="new-password" />
      </div>
      <label className="flex items-center gap-2 text-[14px] text-muted">
        <input type="checkbox" className="size-5 accent-accent" checked={show} onChange={(e) => setShow(e.target.checked)} /> Zobrazit heslo
      </label>
      {state.error && <p className="rounded-xl bg-warn-soft px-3 py-2.5 text-[14px] text-warn" role="alert">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Ukládám…" : "Nastavit heslo a přihlásit se"}</button>
    </form>
  );
}
