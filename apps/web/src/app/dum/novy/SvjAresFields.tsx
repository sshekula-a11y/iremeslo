"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useAres, aresStatusClass } from "@/lib/use-ares";

interface SvjHit { ico: string; name: string; address: string }
interface Lookup { address: { text: string; street: string; city: string; zip: string }; svj: SvjHit[] }
type AddrStatus = { loading?: boolean; ok?: boolean; message?: string };

/**
 * Založení SVJ: adresa domu s našeptávačem z registru adres (RÚIAN) – po výběru adresy doplníme ulici, obec, PSČ
 * a v ARES dohledáme společenství vlastníků se sídlem v domě (IČO a název). IČO jde zadat i ručně (načte se z ARES).
 */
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

  // našeptávač adres
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [searching, setSearching] = useState(false);
  const [addr, setAddr] = useState<AddrStatus>({});
  const [choices, setChoices] = useState<SvjHit[]>([]);
  const listId = useId();
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const search = (value: string) => {
    setQ(value);
    if (timer.current) clearTimeout(timer.current);
    const term = value.trim();
    const my = ++seq.current;
    if (term.length < 3) { setHits([]); setSearching(false); setOpen(false); return; }
    setSearching(true);
    timer.current = setTimeout(() => {
      fetch(`/api/adresy?q=${encodeURIComponent(term)}`).then((r) => (r.ok ? r.json() : [])).then((d: string[]) => {
        if (my !== seq.current) return;
        setHits(d); setActive(0); setOpen(true);
      }).catch(() => {}).finally(() => { if (my === seq.current) setSearching(false); });
    }, 200);
  };

  const fillSvj = (s: SvjHit) => {
    if (ico.current) ico.current.value = s.ico;
    if (name.current) name.current.value = s.name;
  };

  const pick = async (text: string) => {
    seq.current++;
    setQ(text); setHits([]); setOpen(false); setChoices([]);
    setAddr({ loading: true, message: "Hledám společenství na této adrese v ARES…" });
    try {
      const res = await fetch(`/api/adresy?svj=${encodeURIComponent(text)}`);
      const body = (await res.json()) as Lookup | { error: string };
      if (!res.ok || "error" in body) { setAddr({ message: "error" in body ? body.error : "Adresu se nepodařilo načíst." }); return; }
      if (street.current) street.current.value = body.address.street;
      if (city.current) city.current.value = body.address.city;
      if (zip.current) zip.current.value = body.address.zip;
      if (body.svj.length === 1) {
        fillSvj(body.svj[0]!);
        setAddr({ ok: true, message: `Na adrese je v ARES zapsané ${body.svj[0]!.name} (IČO ${body.svj[0]!.ico}). Doplnili jsme ho – zkontrolujte.` });
      } else if (body.svj.length > 1) {
        setChoices(body.svj);
        setAddr({ ok: true, message: "V domě je zapsaných víc společenství. Vyberte to své:" });
      } else {
        setAddr({ message: "Adresu jsme doplnili. SVJ se sídlem v tomto domě jsme v ARES nenašli – IČO doplňte ručně, pokud ho máte." });
      }
    } catch {
      setAddr({ message: "Registr adres teď neodpovídá. Údaje vyplňte ručně." });
    }
  };

  return (
    <>
      <div className="block">
        <label htmlFor="svj-adresa" className="label">Adresa domu – ulice a číslo</label>
        <div className="relative">
          <input id="svj-adresa" className="field" role="combobox" aria-expanded={open && hits.length > 0} aria-controls={listId}
            aria-autocomplete="list" aria-activedescendant={open && hits[active] ? `${listId}-${active}` : undefined}
            aria-describedby="svj-adresa-napoveda" autoComplete="off" placeholder="např. Údolní 5 Brno" value={q}
            onChange={(e) => search(e.target.value)} onFocus={() => hits.length && setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, hits.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); if (open && hits[active]) void pick(hits[active]!); }
              else if (e.key === "Escape") setOpen(false);
            }} />
          {open && q.trim().length >= 3 && (
            <ul id={listId} role="listbox" data-testid="svj-adresy" className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-xl border border-line bg-white py-1 shadow-lg">
              {hits.length === 0 && !searching && (
                <li className="px-3 py-2.5 text-[14px] text-muted">Adresu jsme nenašli. Pište s diakritikou ulici a číslo domu, např. „Údolní 5 Brno“.</li>
              )}
              {hits.map((h, i) => (
                <li key={h} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                  className={`cursor-pointer px-3 py-2 text-[15px] ${i === active ? "bg-accent-soft" : ""}`}
                  onMouseDown={(e) => { e.preventDefault(); void pick(h); }} onMouseEnter={() => setActive(i)}>
                  {h}
                </li>
              ))}
            </ul>
          )}
        </div>
        <span id="svj-adresa-napoveda" className="mt-1 block text-[12px] text-muted">
          Začněte psát ulici a číslo domu – nabídneme adresy z registru a podle adresy dohledáme IČO vašeho SVJ.
        </span>
        {addr.message && (
          <span role="status" data-testid="svj-adresa-stav" className={`mt-1 block text-[13px] font-medium ${addr.ok ? "text-ok" : addr.loading ? "text-muted" : "text-warn"}`}>
            {addr.message}
          </span>
        )}
        {choices.length > 0 && (
          <div className="mt-2 space-y-1.5" data-testid="svj-volba">
            {choices.map((s) => (
              <button key={s.ico} type="button" className="block w-full rounded-xl border border-line bg-white px-3 py-2 text-left hover:border-ink"
                onClick={() => { fillSvj(s); setChoices([]); setAddr({ ok: true, message: `Vybráno: ${s.name} (IČO ${s.ico}).` }); }}>
                <span className="block text-[14px] font-semibold">{s.name}</span>
                <span className="block text-[12px] text-muted">IČO {s.ico} · {s.address}</span>
              </button>
            ))}
          </div>
        )}
      </div>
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
