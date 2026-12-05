"use client";

import { useEffect, useId, useRef, useState } from "react";
import { childrenOf, type CatalogHit, type TreeNode } from "@/lib/catalog";

export type PickedCategory = { id: string; name: string; breadcrumb: string; path: string };

/**
 * Výběr oboru / služby z katalogu: našeptávač (názvy, synonyma, bez diakritiky, s překlepy) a procházení stromu.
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
  const [browse, setBrowse] = useState(false);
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
        setHits(d.filter((h) => !exclude.includes(h.id)));
        setActive(0);
        setOpen(true);
      }).catch(() => {}).finally(() => { if (my === seq.current) setLoading(false); });
    }, 180);
  };

  const pick = (h: { id: string; name: string; breadcrumb: string; path: string }) => {
    onPick({ id: h.id, name: h.name, breadcrumb: h.breadcrumb, path: h.path });
    seq.current++; setQ(""); setHits([]); setOpen(false); setBrowse(false);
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
              <li className="px-3 py-2.5 text-[14px] text-muted">Nic jsme nenašli. Zkuste jiné slovo, nebo obor vyberte v seznamu níže.</li>
            )}
            {hits.map((h, i) => (
              <li key={h.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                className={`cursor-pointer px-3 py-2 ${i === active ? "bg-accent-soft" : ""}`}
                onMouseDown={(e) => { e.preventDefault(); pick(h); }} onMouseEnter={() => setActive(i)}>
                <span className="block text-[15px] font-semibold">{h.name}</span>
                <span className="block text-[12px] text-muted">{h.breadcrumb}{h.matched && h.matched.toLowerCase() !== h.name.toLowerCase() ? ` · „${h.matched}“` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button type="button" className="text-[14px] font-semibold text-accent-ink underline" aria-expanded={browse} onClick={() => setBrowse((b) => !b)}>
        {browse ? "Skrýt seznam oborů" : "Vybrat ze seznamu oborů"}
      </button>
      {browse && <CatalogBrowser onPick={pick} exclude={exclude} />}
    </div>
  );
}

let treeCache: Promise<TreeNode[]> | null = null;
function loadTree() {
  treeCache ??= fetch("/api/categories").then((r) => r.json() as Promise<TreeNode[]>).catch(() => { treeCache = null; return []; });
  return treeCache;
}

/** Procházení katalogu po úrovních (obor → kategorie → podkategorie → služba). Vybrat jde kterákoli úroveň. */
function CatalogBrowser({ onPick, exclude }: { onPick: (h: { id: string; name: string; breadcrumb: string; path: string }) => void; exclude: string[] }) {
  const [tree, setTree] = useState<TreeNode[] | null>(null);
  const [trail, setTrail] = useState<TreeNode[]>([]);
  useEffect(() => { loadTree().then(setTree); }, []);
  if (!tree) return <p className="text-[14px] text-muted">Načítám obory…</p>;
  const parent = trail.at(-1) ?? null;
  const items = childrenOf(tree, parent?.id ?? null);
  const crumb = (n: TreeNode) => [...trail.filter((t) => t.level < n.level), n].map((t) => t.name).join(" › ");
  return (
    <div className="rounded-xl border border-line bg-white p-3" data-testid="prochazeni-oboru">
      {trail.length > 0 && (
        <nav className="mb-2 flex flex-wrap items-center gap-1 text-[13px]" aria-label="Úroveň katalogu">
          <button type="button" className="text-accent-ink underline" onClick={() => setTrail([])}>Všechny obory</button>
          {trail.map((t, i) => (
            <span key={t.id}> › <button type="button" className="text-accent-ink underline" onClick={() => setTrail(trail.slice(0, i + 1))}>{t.name}</button></span>
          ))}
        </nav>
      )}
      {parent && !exclude.includes(parent.id) && (
        <button type="button" className="btn-dark mb-2 min-h-10 w-full" onClick={() => onPick({ id: parent.id, name: parent.name, path: parent.path, breadcrumb: crumb(parent) })}>
          Vybrat „{parent.name}“
        </button>
      )}
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {items.map((n) => {
          const has = tree.some((x) => x.parent_id === n.id);
          return (
            <li key={n.id}>
              <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-line px-3 text-left text-[14px] hover:border-ink/40"
                onClick={() => has ? setTrail([...trail, n]) : onPick({ id: n.id, name: n.name, path: n.path, breadcrumb: crumb(n) })}>
                <span>{n.name}</span>
                <span className="text-muted" aria-hidden="true">{has ? "›" : "+"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
