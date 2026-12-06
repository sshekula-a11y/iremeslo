"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { CatalogHit } from "@/lib/catalog";

export type PickedCategory = { id: string; name: string; breadcrumb: string; path: string };

/**
 * Výběr oboru / služby z katalogu: našeptávač (názvy, synonyma, bez diakritiky, s překlepy).
 * Zákazník tak vždy najde správný obor, i když neví, jak se odborně jmenuje.
 */
export function ServicePicker({ id, value, onPick, placeholder = "např. oprava DSG, mytí fasády, výmalba bytu", invalid, describedBy, exclude = [] }: {
  id: string; value: PickedCategory | null; onPick: (c: PickedCategory | null) => void;
  placeholder?: string; invalid?: boolean; describedBy?: string; exclude?: string[];
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<CatalogHit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const listId = useId();
  const seq = useRef(0);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // Našeptávání: dotaz po krátké pauze v psaní; starší odpovědi se zahodí
  const search = (value: string) => {
    setQ(value);
    if (timer.current) clearTimeout(timer.current);
    const term = value.trim();
    const my = ++seq.current;
    if (term.length < 2) { setHits([]); setLoading(false); return; }
    setLoading(true);
    timer.current = setTimeout(() => {
      fetch(`/api/categories/search?q=${encodeURIComponent(term)}&limit=8`).then((r) => r.json()).then((d: CatalogHit[]) => {
        if (my !== seq.current) return;
        // už vybrané obory nezahazovat – ukázat je jako „už máte“, ať nevypadá, že v katalogu chybí
        setHits(d);
        setActive(Math.max(0, d.findIndex((h) => !exclude.includes(h.id))));
        setOpen(true);
      }).catch(() => {}).finally(() => { if (my === seq.current) setLoading(false); });
    }, 180);
  };

  const pick = (h: { id: string; name: string; breadcrumb: string; path: string }) => {
    if (exclude.includes(h.id)) return;
    onPick({ id: h.id, name: h.name, breadcrumb: h.breadcrumb, path: h.path });
    seq.current++; setQ(""); setHits([]); setOpen(false);
  };

  if (value) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink bg-white px-3 py-2.5" data-testid={`${id}-vybrano`}>
        <span>
          <span className="block text-[15px] font-semibold">{value.name}</span>
          <span className="block text-[13px] text-muted">{value.breadcrumb}</span>
        </span>
        <button type="button" className="text-[14px] font-semibold text-accent-ink underline" onClick={() => onPick(null)}>Změnit</button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <input id={id} className="field" role="combobox" aria-expanded={open && hits.length > 0} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={open && hits[active] ? `${listId}-${active}` : undefined} aria-invalid={invalid ? "true" : undefined}
          aria-describedby={describedBy} autoComplete="off" placeholder={placeholder} value={q}
          onChange={(e) => search(e.target.value)} onFocus={() => hits.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, hits.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            else if (e.key === "Enter") { if (open && hits[active]) { e.preventDefault(); pick(hits[active]!); } }
            else if (e.key === "Escape") setOpen(false);
          }} />
        {open && q.trim().length >= 2 && (
          <ul id={listId} role="listbox" className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-xl border border-line bg-white py-1 shadow-lg">
            {hits.length === 0 && !loading && (
              <li className="px-3 py-2.5 text-[14px] text-muted">Nic jsme nenašli. Zkuste jiné slovo, např. „malíř“, „instalatér“ nebo „autoservis“.</li>
            )}
            {hits.map((h, i) => {
              const taken = exclude.includes(h.id);
              return (
              <li key={h.id} id={`${listId}-${i}`} role="option" aria-selected={i === active} aria-disabled={taken || undefined}
                data-testid={taken ? `${id}-uz-mate` : undefined}
                className={`px-3 py-2 ${taken ? "cursor-default" : "cursor-pointer"} ${i === active && !taken ? "bg-accent-soft" : ""}`}
                onMouseDown={(e) => { e.preventDefault(); pick(h); }} onMouseEnter={() => setActive(i)}>
                <span className={`block text-[15px] font-semibold ${taken ? "text-muted" : ""}`}>
                  {h.name}{taken && <span className="ml-2 rounded-full bg-paper px-2 py-0.5 text-[12px] font-semibold text-ok">✓ už máte</span>}
                </span>
                <span className="block text-[12px] text-muted">{h.breadcrumb}{h.matched && h.matched.toLowerCase() !== h.name.toLowerCase() ? ` · „${h.matched}“` : ""}</span>
              </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
