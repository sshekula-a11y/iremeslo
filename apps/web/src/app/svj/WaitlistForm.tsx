"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { EmailTypoHint } from "@/components/EmailTypoHint";

const ROLES = [["vybor", "Jsem ve výboru SVJ"], ["spravce", "Spravuji bytové domy"], ["vlastnik", "Jsem vlastník bytu"], ["jine", "Jiné"]] as const;

/** Přihláška zájemce o iRemeslo SVJ. Odesílá prohlížeč (databáze hlídá limit podle skutečné IP). */
export function WaitlistForm() {
  const [started] = useState(() => Date.now());
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (done) {
    return (
      <div className="rounded-2xl bg-ok-soft p-5 text-ok" role="status">
        <p className="font-display text-[20px] font-extrabold">Děkujeme, máme vás.</p>
        <p className="mt-1 text-[15px]">Jakmile bude iRemeslo SVJ připravené, napíšeme vám e-mail. Nic dalšího vám posílat nebudeme.</p>
      </div>
    );
  }

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    if (String(f.get("web") ?? "") !== "" || Date.now() - started < 2500) { setDone(true); return; } // robot
    const email = String(f.get("email") ?? "").trim();
    const units = String(f.get("units") ?? "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { setError("Zkontrolujte e-mail – na něj vám dáme vědět."); return; }
    if (units && !/^\d{1,5}$/.test(units)) { setError("Počet jednotek zadejte číslem, nebo ho nechte prázdný."); return; }
    if (f.get("consent") !== "on") { setError("Potvrďte prosím souhlas, abychom vám mohli napsat."); return; }
    start(async () => {
      const { error: err } = await createClient().rpc("svj_waitlist_join", {
        p_email: email, p_role: String(f.get("role") ?? "vybor"), p_units: units ? Number(units) : null,
        p_city: String(f.get("city") ?? "").trim() || null, p_note: String(f.get("note") ?? "").trim() || null,
      });
      if (err) { setError(err.message.includes("příliš mnoho") ? "Zkuste to prosím za chvíli znovu." : "Nepodařilo se to uložit. Zkuste to prosím znovu."); return; }
      setDone(true);
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="absolute -left-[10000px] h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor="w-web">Web</label>
        <input id="w-web" name="web" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="w-email">E-mail</label>
          <input id="w-email" name="email" type="email" inputMode="email" autoComplete="email" className="field" required maxLength={254} />
          <EmailTypoHint inputId="w-email" />
        </div>
        <div>
          <label className="label" htmlFor="w-role">Kdo jste</label>
          <select id="w-role" name="role" className="field" defaultValue="vybor">
            {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="w-units">Počet bytů v domě (nepovinné)</label>
          <input id="w-units" name="units" inputMode="numeric" className="field" maxLength={5} placeholder="např. 24" />
        </div>
        <div>
          <label className="label" htmlFor="w-city">Obec (nepovinné)</label>
          <input id="w-city" name="city" autoComplete="address-level2" className="field" maxLength={100} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="w-note">Co vás při správě domu nejvíc trápí? (nepovinné)</label>
        <textarea id="w-note" name="note" className="field min-h-20" maxLength={1000} placeholder="Pomůže nám to připravit, co opravdu potřebujete." />
      </div>
      <label className="flex items-start gap-2 text-[14px] text-muted">
        <input type="checkbox" name="consent" className="mt-0.5 size-4 accent-accent" />
        <span>Souhlasím, aby mi iRemeslo.cz napsalo e-mail o spuštění iRemeslo SVJ. Údaje smažeme nejpozději za 12 měsíců nebo na požádání. Více v <Link href="/ochrana-osobnich-udaju#svj" className="underline">zásadách ochrany osobních údajů</Link>.</span>
      </label>
      {error && <p role="alert" className="rounded-xl bg-warn-soft px-3 py-2.5 text-[14px] text-warn">{error}</p>}
      <button className="btn-primary w-full sm:w-auto" disabled={pending}>{pending ? "Ukládám…" : "Chci vědět o spuštění"}</button>
    </form>
  );
}
