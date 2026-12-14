"use client";

import { useRef } from "react";
import { useAres, aresStatusClass } from "@/lib/use-ares";

/** Název, IČO a adresa prvního domu. Po zadání platného IČO se údaje načtou z ARES (jako u firem). */
export function SvjAresFields() {
  const name = useRef<HTMLInputElement>(null);
  const street = useRef<HTMLInputElement>(null);
  const city = useRef<HTMLInputElement>(null);
  const zip = useRef<HTMLInputElement>(null);
  const ico = useRef<HTMLInputElement>(null);
  const { status, load, onIcoInput } = useAres((c) => {
    if (name.current && c.name) name.current.value = c.name;
    if (street.current && c.street) street.current.value = c.street;
    if (city.current && c.city) city.current.value = c.city;
    if (zip.current && c.zip) zip.current.value = c.zip;
  });
  return (
    <>
      <label className="block">
        <span className="label">IČO (nepovinné)</span>
        <div className="flex gap-2">
          <input ref={ico} id="svj-ico" name="ico" className="field" inputMode="numeric" maxLength={10} placeholder="8 číslic"
            onChange={(e) => onIcoInput(e.target.value)} />
          <button type="button" className="btn-dark shrink-0" disabled={status.loading} onClick={() => void load(ico.current?.value ?? "")}>
            {status.loading ? "Načítám…" : "Načíst z ARES"}
          </button>
        </div>
        <span className="mt-1 block text-[12px] text-muted">Po zadání IČO doplníme název a adresu z ARES.</span>
        {(status.loading || status.message) && (
          <span role="status" data-testid="svj-ares" className={`mt-1 block text-[13px] font-medium ${aresStatusClass(status)}`}>
            {status.loading ? "Načítám údaje z ARES…" : status.message}
          </span>
        )}
      </label>
      <label className="block">
        <span className="label">Název společenství</span>
        <input ref={name} name="name" className="field" required minLength={2} maxLength={200} placeholder="Společenství vlastníků Lipová 12, Brno" />
      </label>
      <fieldset className="space-y-3 border-t border-line pt-3">
        <legend className="label pt-3">První dům</legend>
        <label className="block">
          <span className="label">Ulice a číslo domu</span>
          <input ref={street} name="street" className="field" required minLength={2} maxLength={200} placeholder="Lipová 12" />
        </label>
        <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
          <label className="block">
            <span className="label">Obec</span>
            <input ref={city} name="city" className="field" required minLength={2} maxLength={100} placeholder="Brno" />
          </label>
          <label className="block">
            <span className="label">PSČ</span>
            <input ref={zip} name="zip" className="field" inputMode="numeric" maxLength={6} placeholder="602 00" />
          </label>
        </div>
        <label className="block">
          <span className="label">Název domu (nepovinné)</span>
          <input name="building" className="field" maxLength={120} placeholder="např. Vchod A" />
          <span className="mt-1 block text-[12px] text-muted">Když má SVJ víc vchodů nebo domů, pojmenujte je – každý dostane vlastní odkaz pro hlášení závad.</span>
        </label>
      </fieldset>
    </>
  );
}
