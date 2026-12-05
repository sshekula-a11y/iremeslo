"use client";

import { useActionState } from "react";
import { useFormAction } from "@/lib/use-form-action";
import { saveEetSettings, verifyEet, type EetState } from "@/app/app/eet/actions";

function Status({ s }: { s: EetState }) {
  if (s.error) return <p className="text-[13px] font-medium text-warn" role="alert">{s.error}</p>;
  if (s.ok) return <p className="text-[13px] font-medium text-ok" role="status">{s.message}</p>;
  return null;
}

export function EetSettingsForm({ initial }: { initial: { enabled: boolean; environment: string; unitId: string; registerId: string; timeoutS: string; hasCert: boolean } }) {
  const [state, form, pending] = useFormAction<EetState>(saveEetSettings, {});
  return (
    <form {...form} className="card space-y-4 p-4" data-testid="eet-form">
      <div>
        <label className="label" htmlFor="eet-cert">Pokladní certifikát z DIS+ (.p12)</label>
        <input id="eet-cert" name="cert" type="file" accept=".p12,.pfx,application/x-pkcs12" className="field" />
        <p className="mt-1 text-[12px] text-muted">{initial.hasCert ? "Certifikát je nahraný. Nový nahrajte jen při výměně." : "Zatím nenahraný."}</p>
      </div>
      <div>
        <label className="label" htmlFor="eet-pass">Heslo k certifikátu</label>
        <input id="eet-pass" name="password" type="password" autoComplete="off" className="field sm:max-w-xs" />
        <p className="mt-1 text-[12px] text-muted">Heslo neukládáme – použije se jen k otevření souboru.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="eet-unit">Evidenční jednotka (číslo z DIS+)</label>
          <input id="eet-unit" name="unit_id" inputMode="numeric" pattern="[0-9]*" maxLength={9} className="field num" defaultValue={initial.unitId} />
        </div>
        <div>
          <label className="label" htmlFor="eet-reg">Označení pokladny</label>
          <input id="eet-reg" name="register_id" maxLength={20} className="field" defaultValue={initial.registerId} />
        </div>
        <div>
          <label className="label" htmlFor="eet-timeout">Čekat na odpověď (s)</label>
          <input id="eet-timeout" name="timeout_s" type="number" min={2} max={20} step={1} className="field num" defaultValue={initial.timeoutS} />
        </div>
      </div>
      <fieldset>
        <legend className="label">Prostředí</legend>
        <div className="flex flex-wrap gap-4 text-[14px]">
          <label className="flex items-center gap-2"><input type="radio" name="environment" value="production" defaultChecked={initial.environment !== "playground"} /> Ostré (Finanční správa)</label>
          <label className="flex items-center gap-2"><input type="radio" name="environment" value="playground" defaultChecked={initial.environment === "playground"} /> Zkušební (playground – tržby se nepočítají)</label>
        </div>
      </fieldset>
      <label className="flex items-center gap-2 text-[15px] font-semibold">
        <input type="checkbox" name="enabled" defaultChecked={initial.enabled} className="h-5 w-5" /> Evidovat tržby v EET
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primary min-h-10" disabled={pending}>{pending ? "Ukládám…" : "Uložit nastavení"}</button>
        <Status s={state} />
      </div>
    </form>
  );
}

export function EetVerify() {
  const [state, run, pending] = useActionState<EetState>(verifyEet, {});
  return (
    <form action={run} className="card flex flex-wrap items-center gap-3 p-4">
      <button className="btn-dark min-h-10" disabled={pending}>{pending ? "Ověřuji…" : "Ověřit spojení"}</button>
      <span className="text-[13px] text-muted">Zkušební zpráva v ověřovacím módu – nic se neeviduje.</span>
      <div className="w-full"><Status s={state} /></div>
    </form>
  );
}
