"use client";

import { useState } from "react";
import { parseCzAccount, isValidIban, normalizeIban } from "@iremeslo/core";
import { aresStatusClass, useAres } from "@/lib/use-ares";
import { EmailTypoHint } from "@/components/EmailTypoHint";

/** Kontrola čísla účtu při psaní (stejná pravidla jako na serveru): český účet nebo IBAN. */
function accountProblem(raw: string): string | null {
  const s = raw.replace(/\s/g, "");
  if (!s) return null;
  if (/^[A-Za-z]{2}\d/.test(s)) return isValidIban(normalizeIban(s)) ? null : "IBAN není platný.";
  try { parseCzAccount(s); return null; } catch (e) { return `Číslo účtu: ${e instanceof Error ? e.message : "neplatné"}.`; }
}

/**
 * Nový zákazník ve dvou podobách:
 *  - soukromá osoba: jméno, příjmení, telefon, e-mail, číslo účtu, adresa;
 *  - firma: IČO (název, DIČ a sídlo se načtou z ARES), číslo účtu, telefon, e-mail.
 */
export function NewClientFields() {
  const [kind, setKind] = useState<"person" | "company">("person");
  const [v, setV] = useState({ first: "", last: "", name: "", ico: "", dic: "", street: "", city: "", zip: "", account: "" });
  const [accountTouched, setAccountTouched] = useState(false);
  const { status, onIcoInput } = useAres((c) => {
    setV((x) => ({ ...x, ico: c.ico, name: c.name, dic: c.dic ?? "", street: c.street, city: c.city, zip: c.zip }));
  });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((x) => ({ ...x, [k]: e.target.value }));
  const accErr = accountTouched ? accountProblem(v.account) : null;
  const company = kind === "company";

  const address = (
    <div>
      <label className="label" htmlFor="c-street">{company ? "Sídlo" : "Adresa"}</label>
      <input className="field" id="c-street" name="street" placeholder="Ulice a číslo" value={v.street} onChange={set("street")} autoComplete={company ? "off" : "street-address"} />
      <div className="mt-2 grid grid-cols-[1fr_6.5rem] gap-2">
        <input className="field" id="c-city" name="city" placeholder="Obec" aria-label="Obec" value={v.city} onChange={set("city")} />
        <input className="field num" id="c-zip" name="zip" placeholder="PSČ" aria-label="PSČ" inputMode="numeric" value={v.zip} onChange={set("zip")} />
      </div>
    </div>
  );

  return (
    <>
      <fieldset>
        <legend className="sr-only">Typ zákazníka</legend>
        <div className="grid grid-cols-2 gap-2 text-[14px]" role="radiogroup">
          {([["person", "Soukromá osoba"], ["company", "Firma (IČO)"]] as const).map(([k, label]) => (
            <label key={k} className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border px-2 py-2 font-semibold ${kind === k ? "border-accent bg-accent-soft" : "border-line bg-white"}`}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" data-testid={`zakaznik-${k}`} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      {company ? (
        <>
          <div>
            <label className="label" htmlFor="c-ico">IČO</label>
            <input className="field num" id="c-ico" name="ico" inputMode="numeric" maxLength={8} required value={v.ico} placeholder="8 číslic"
              onChange={(e) => { const ico = e.target.value.replace(/\D/g, "").slice(0, 8); setV((x) => ({ ...x, ico })); onIcoInput(ico); }} />
            <p className={`mt-1 text-[13px] ${status.loading || status.message ? aresStatusClass(status) : "text-muted"}`} role="status">
              {status.loading ? "Načítám z ARES…" : status.message || "Název, DIČ a sídlo načteme z ARES."}
            </p>
          </div>
          <div>
            <label className="label" htmlFor="c-name">Název firmy</label>
            <input className="field" id="c-name" name="name" required value={v.name} onChange={set("name")} />
          </div>
          <div>
            <label className="label" htmlFor="c-dic">DIČ</label>
            <input className="field" id="c-dic" name="dic" value={v.dic} onChange={set("dic")} placeholder="CZ12345678" />
          </div>
          {address}
        </>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="c-first">Jméno</label>
            <input className="field" id="c-first" name="first_name" required autoComplete="given-name" value={v.first} onChange={set("first")} />
          </div>
          <div>
            <label className="label" htmlFor="c-last">Příjmení</label>
            <input className="field" id="c-last" name="last_name" required autoComplete="family-name" value={v.last} onChange={set("last")} />
          </div>
        </div>
      )}

      <div>
        <label className="label" htmlFor="c-phone">Telefon</label>
        <input className="field" id="c-phone" name="phone" type="tel" autoComplete="tel" />
      </div>
      <div>
        <label className="label" htmlFor="c-email">E-mail</label>
        <input className="field" id="c-email" name="email" type="email" autoComplete="email" />
        <EmailTypoHint inputId="c-email" />
      </div>
      <div>
        <label className="label" htmlFor="c-account">Číslo účtu</label>
        <input className="field num" id="c-account" name="bank_account" value={v.account} placeholder="123456789/0800 nebo IBAN"
          aria-invalid={accErr ? true : undefined} aria-describedby={accErr ? "c-account-err" : undefined}
          onChange={set("account")} onBlur={() => setAccountTouched(true)} />
        {accErr && <p id="c-account-err" className="mt-1 text-[13px] font-medium text-warn">{accErr}</p>}
      </div>

      {!company && address}
    </>
  );
}
