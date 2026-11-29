"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { EmailTypoHint } from "@/components/EmailTypoHint";

/** Žádost o nové heslo – volá databázi z prohlížeče (limit podle adresy návštěvníka). Odpověď neprozradí, jestli účet existuje. */
export function ResetRequestForm({ initialEmail }: { initialEmail: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  if (state === "sent") {
    return (
      <div className="rounded-xl bg-ok-soft p-4 text-[15px] text-ok" role="status">
        <p className="font-semibold">Zkontrolujte e-mail.</p>
        <p className="mt-1">Na adresu <strong>{email}</strong> jsme poslali e-mail: buď odkaz pro nastavení nového hesla (platí 1 hodinu), nebo informaci, že k této adrese účet nemáme a co dělat dál.</p>
        <p className="mt-2 text-[14px]">Nic nepřišlo do pár minut? Podívejte se do spamu a do složek Hromadné / Promo akce, případně zkontrolujte, jestli je adresa napsaná správně.</p>
        <button type="button" className="mt-2 text-[14px] font-semibold underline" onClick={() => setState("idle")}>Zadat jiný e-mail</button>
      </div>
    );
  }
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setState("error"); setError("Zadejte platný e-mail."); return; }
      setState("sending");
      createClient().rpc("request_password_reset", { p_email: email.trim().toLowerCase() }).then(({ error: err }) => {
        if (err) { setState("error"); setError("Odkaz se nepodařilo odeslat. Zkuste to prosím znovu."); return; }
        setState("sent");
      }, () => { setState("error"); setError("Nepodařilo se spojit se serverem. Zkontrolujte připojení."); });
    }}>
      <div>
        <label className="label" htmlFor="email">E-mail, se kterým se přihlašujete</label>
        <input className="field" id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <EmailTypoHint inputId="email" />
      </div>
      {state === "error" && <p className="rounded-xl bg-warn-soft px-3 py-2.5 text-[14px] text-warn" role="alert">{error}</p>}
      <button className="btn-primary w-full" disabled={state === "sending"}>{state === "sending" ? "Odesílám…" : "Poslat odkaz na nové heslo"}</button>
      <p className="text-[13px] text-muted">
        Zadávali jste jen poptávku? Pak účet ani heslo nemáte – poptávku spravujete odkazem z e-mailu, který přišel po jejím zadání.
      </p>
    </form>
  );
}
