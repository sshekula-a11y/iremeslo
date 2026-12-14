"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * Adresa domu v iRemeslo SVJ: „Ulice a číslo“ s našeptávačem z registru adres (RÚIAN) – po výběru adresy
 * doplníme ulici s číslem, obec a PSČ. Pole jsou dál obyčejná (jdou přepsat ručně, odesílají se jako street/city/zip).
 */
export function BuildingAddressFields({ street = "", city = "", zip = "", testid }: { street?: string; city?: string; zip?: string; testid?: string }) {
  const streetRef = useRef<HTMLInputElement>(null);
  const cityRef = useRef<HTMLInputElement>(null);
  const zipRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [searching, setSearching] = useState(false);
  const [status, setStatus] = useState<{ ok?: boolean; message?: string }>({});
  const listId = useId();
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const search = (value: string) => {
    setQ(value);
    setStatus({});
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

  const pick = async (text: string) => {
    seq.current++;
    setHits([]); setOpen(false); setQ("");
    if (streetRef.current) streetRef.current.value = text;
    setStatus({ message: "Načítám adresu z registru…" });
    try {
      const res = await fetch(`/api/adresy?svj=${encodeURIComponent(text)}`);
      const body = (await res.json()) as { address?: { street: string; city: string; zip: string }; svj?: { ico: string; name: string }[]; error?: string };
      if (!res.ok || !body.address) { setStatus({ message: body.error ?? "Adresu se nepodařilo načíst. Doplňte obec a PSČ ručně." }); return; }
      if (streetRef.current) streetRef.current.value = body.address.street;
      if (cityRef.current) cityRef.current.value = body.address.city;
      if (zipRef.current) zipRef.current.value = body.address.zip;
      const svj = body.svj ?? [];
      setStatus({ ok: true, message: "Ulici, obec a PSČ jsme doplnili z registru adres – zkontrolujte."
        + (svj.length ? ` V domě je v ARES zapsané: ${svj.map((x) => `${x.name} (IČO ${x.ico})`).join(", ")}.` : "") });
    } catch {
      setStatus({ message: "Registr adres teď neodpovídá. Doplňte obec a PSČ ručně." });
    }
  };

  return (
    <div className="space-y-1" data-testid={testid}>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_7rem]">
        <label className="block">
          <span className="label">Ulice a číslo</span>
          <div className="relative">
            <input ref={streetRef} name="street" className="field" required defaultValue={street} maxLength={200} autoComplete="off"
              placeholder="např. Údolní 5 Brno" role="combobox" aria-expanded={open && hits.length > 0} aria-controls={listId}
              aria-autocomplete="list" aria-activedescendant={open && hits[active] ? `${listId}-${active}` : undefined}
              onChange={(e) => search(e.target.value)} onFocus={() => hits.length && setOpen(true)}
              onBlur={() => setTimeout(() => setOpen(false), 150)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, hits.length - 1)); }
                else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
                else if (e.key === "Enter" && open && hits[active]) { e.preventDefault(); void pick(hits[active]!); }
                else if (e.key === "Escape") setOpen(false);
              }} />
            {open && q.trim().length >= 3 && (
              <ul id={listId} role="listbox" data-testid="dum-adresy" className="absolute z-20 mt-1 max-h-80 w-full min-w-72 overflow-auto rounded-xl border border-line bg-white py-1 shadow-lg">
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
        </label>
        <label className="block">
          <span className="label">Obec</span>
          <input ref={cityRef} name="city" className="field" required defaultValue={city} maxLength={100} />
        </label>
        <label className="block">
          <span className="label">PSČ</span>
          <input ref={zipRef} name="zip" className="field" inputMode="numeric" defaultValue={zip} maxLength={6} />
        </label>
      </div>
      <span className="block text-[12px] text-muted">Začněte psát ulici a číslo domu – nabídneme adresy z registru a doplníme obec i PSČ.</span>
      {status.message && (
        <span role="status" data-testid="dum-adresa-stav" className={`block text-[13px] font-medium ${status.ok ? "text-ok" : "text-muted"}`}>{status.message}</span>
      )}
    </div>
  );
}
