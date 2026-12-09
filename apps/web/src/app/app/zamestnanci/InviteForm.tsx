"use client";

import { useFormAction } from "@/lib/use-form-action";
import { inviteMember, type InviteState } from "./actions";
import { EmailTypoHint } from "@/components/EmailTypoHint";

/** Pozvat člověka do aplikace (u karty zaměstnance nebo samostatně – kancelář, účetní). */
export function InviteForm({ employeeId, compact }: { employeeId?: string; compact?: boolean }) {
  const [state, form, pending] = useFormAction<InviteState>(inviteMember, {}, { resetOnOk: true });
  const id = employeeId ?? "new";
  return (
    <form {...form} className={compact ? "mt-2 space-y-2 rounded-xl bg-paper p-3" : "space-y-3"}>
      {employeeId && <input type="hidden" name="employee" value={employeeId} />}
      <div>
        <label className="label" htmlFor={`inv-email-${id}`}>E-mail</label>
        <input className="field" id={`inv-email-${id}`} name="email" type="email" inputMode="email" autoComplete="off" required />
        <EmailTypoHint inputId={`inv-email-${id}`} />
      </div>
      <div>
        <label className="label" htmlFor={`inv-role-${id}`}>Co uvidí</label>
        <select className="field" id={`inv-role-${id}`} name="role" defaultValue={employeeId ? "worker" : "office"}>
          <option value="worker">Pracovník – své zakázky a termíny, bez cen a kontaktů na zákazníky</option>
          <option value="office">Kancelář – zakázky, zákazníci a doklady (kontakty z poptávek jen majitel)</option>
        </select>
      </div>
      <button className="btn-primary min-h-11 w-full" disabled={pending}>{pending ? "Odesílám…" : "Poslat pozvánku e-mailem"}</button>
      {state.error && <p className="text-[13px] font-medium text-warn" role="alert">{state.error}</p>}
      {state.ok && <p className="text-[13px] font-medium text-ok" role="status">{state.message}</p>}
    </form>
  );
}
