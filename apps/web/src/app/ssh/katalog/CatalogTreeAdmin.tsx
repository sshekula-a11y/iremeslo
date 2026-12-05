"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { TYPE_LABEL, type CatalogType } from "@/lib/catalog";
import { moveCategory, reorderCategory, toggleCategory } from "./actions";

export type AdminNode = {
  id: string; parent_id: string | null; name: string; slug: string; path: string; level: number; type: CatalogType;
  sort_order: number; is_active: boolean; is_featured: boolean; providers: number; inquiries: number; fields: number; synonyms: number;
};

const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/**
 * Strom katalogu v administraci: rozbalování, hledání, přetahování – horní okraj položky = pořadí (před ni),
 * zbytek položky = přesun pod ni, „Hlavní obory“ = nahoru. Rychlé přepnutí aktivní/doporučená a odkazy na úpravy.
 * Přesun hlídá databáze (cyklus, hloubka, unikátní slug); stará adresa se přesměruje (301).
 */
export function CatalogTreeAdmin({ nodes, initialQuery }: { nodes: AdminNode[]; initialQuery: string }) {
  const router = useRouter();
  const [q, setQ] = useState(initialQuery);
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [mode, setMode] = useState<"before" | "into">("into");
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string; message?: string } | null>(null);
  const [pending, start] = useTransition();

  const kids = useMemo(() => {
    const m = new Map<string | null, AdminNode[]>();
    for (const n of nodes) m.set(n.parent_id, [...(m.get(n.parent_id) ?? []), n]);
    for (const l of m.values()) l.sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, "cs"));
    return m;
  }, [nodes]);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  // Při hledání ukážeme shody a jejich předky
  const visible = useMemo(() => {
    const t = norm(q.trim());
    if (t.length < 2) return null;
    const s = new Set<string>();
    for (const n of nodes) if (norm(n.name).includes(t) || n.path.includes(t)) {
      let x: AdminNode | undefined = n;
      while (x) { s.add(x.id); x = x.parent_id ? byId.get(x.parent_id) : undefined; }
    }
    return s;
  }, [q, nodes, byId]);

  const isDescendant = (id: string, of: string) => { let x = byId.get(id); while (x) { if (x.id === of) return true; x = x.parent_id ? byId.get(x.parent_id) : undefined; } return false; };
  const drop = (target: string | null, how: "before" | "into" = "into") => {
    const id = drag; setDrag(null); setOver(null);
    if (!id || id === target) return;
    const n = byId.get(id)!;
    if (how === "before" && target) {
      const t = byId.get(target)!;
      if (t.parent_id && (t.parent_id === id || isDescendant(t.parent_id, id))) { setMsg({ error: "Kategorii nejde přesunout pod její vlastní podkategorii." }); return; }
      if (t.parent_id !== n.parent_id) {
        const where = t.parent_id ? `pod „${byId.get(t.parent_id)!.name}“` : "mezi hlavní obory";
        if (!confirm(`Přesunout „${n.name}“ ${where} (před „${t.name}“)? Adresa stránky se změní, stará se přesměruje.`)) return;
      }
      start(async () => { const r = await reorderCategory(id, t.parent_id, t.id); setMsg(r); if (r.ok) router.refresh(); });
      return;
    }
    if (n.parent_id === target) return;
    if (target && isDescendant(target, id)) { setMsg({ error: "Kategorii nejde přesunout pod její vlastní podkategorii." }); return; }
    const where = target ? `pod „${byId.get(target)!.name}“` : "mezi hlavní obory";
    if (!confirm(`Přesunout „${n.name}“ ${where}? Adresa stránky se změní, stará se přesměruje.`)) return;
    start(async () => { const r = await moveCategory(id, target); setMsg(r); if (r.ok) router.refresh(); });
  };
  const toggle = (n: AdminNode, field: "is_active" | "is_featured") => {
    if (field === "is_active" && n.is_active && !confirm(`Deaktivovat „${n.name}“? Zmizí z webu, našeptávače i párování (včetně podkategorií).`)) return;
    start(async () => { const r = await toggleCategory(n.id, field, !n[field]); setMsg(r); if (r.ok) router.refresh(); });
  };

  const row = (n: AdminNode) => {
    const children = kids.get(n.id) ?? [];
    const shown = visible ? children.filter((c) => visible.has(c.id)) : children;
    const isOpen = visible ? true : open.has(n.id);
    return (
      <li key={n.id}>
        <div draggable onDragStart={(e) => { setDrag(n.id); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => { setDrag(null); setOver(null); }}
          onDragOver={(e) => {
            if (!drag || drag === n.id) return;
            e.preventDefault(); setOver(n.id);
            const r = e.currentTarget.getBoundingClientRect();
            setMode(e.clientY - r.top < r.height * 0.35 ? "before" : "into");
          }} onDragLeave={() => setOver((o) => (o === n.id ? null : o))}
          onDrop={(e) => { e.preventDefault(); drop(n.id, mode); }}
          className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-2 py-1.5 text-[14px] ${over === n.id ? (mode === "before" ? "border-transparent border-t-accent border-t-[3px]" : "border-accent bg-accent-soft") : "border-transparent hover:bg-paper"}`}
          data-testid="katalog-uzel" data-path={n.path}>
          <span className="cursor-grab select-none text-muted" aria-hidden="true" title="Přetáhněte: na horní okraj položky = pořadí, na položku = pod ni">⋮⋮</span>
          {children.length > 0 ? (
            <button type="button" className="w-5 text-muted" aria-expanded={isOpen} aria-label={`${isOpen ? "Sbalit" : "Rozbalit"} ${n.name}`}
              onClick={() => setOpen((s) => { const x = new Set(s); if (x.has(n.id)) x.delete(n.id); else x.add(n.id); return x; })}>{isOpen ? "▾" : "▸"}</button>
          ) : <span className="w-5" />}
          <Link href={`/ssh/katalog/${n.id}`} className={`font-semibold hover:underline ${n.is_active ? "" : "text-muted line-through"}`}>{n.name}</Link>
          <span className="text-[12px] text-muted">{TYPE_LABEL[n.type]}</span>
          <button type="button" onClick={() => toggle(n, "is_active")} disabled={pending} data-testid="prepnout-aktivni"
            className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${n.is_active ? "bg-ok-soft text-ok" : "bg-paper text-muted"}`}
            title={n.is_active ? "Kliknutím deaktivovat" : "Kliknutím aktivovat"}>{n.is_active ? "Aktivní" : "Neaktivní"}</button>
          <button type="button" onClick={() => toggle(n, "is_featured")} disabled={pending} data-testid="prepnout-doporucene"
            className={`text-[12px] ${n.is_featured ? "font-semibold text-accent-ink" : "text-muted"}`} aria-pressed={n.is_featured}
            title={n.is_featured ? "Doporučená – kliknutím zrušit" : "Označit jako doporučenou"}>{n.is_featured ? "★ doporučená" : "☆"}</button>
          {n.level < 8 && <Link href={`/ssh/katalog/nova?rodic=${n.id}`} className="text-[12px] font-semibold text-accent-ink hover:underline" title="Přidat podkategorii nebo službu">+ pod</Link>}
          <Link href={`/ssh/katalog/${n.id}#formular`} className="text-[12px] text-accent-ink hover:underline" title="Formulář a synonyma">formulář</Link>
          <span className="ml-auto flex gap-3 text-[12px] text-muted num">
            <span title="Podkategorie">{children.length} pod.</span>
            <span title="Firmy se specializací">{n.providers} firem</span>
            <span title="Poptávky">{n.inquiries} popt.</span>
            <span title="Synonyma">{n.synonyms} syn.</span>
            <span title="Pole formuláře">{n.fields} polí</span>
          </span>
        </div>
        {isOpen && shown.length > 0 && <ul className="ml-5 border-l border-line pl-2">{shown.map(row)}</ul>}
      </li>
    );
  };

  const roots = (kids.get(null) ?? []).filter((n) => !visible || visible.has(n.id));
  return (
    <div className="card space-y-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="sr-only" htmlFor="katalog-hledat">Hledat v katalogu</label>
        <input id="katalog-hledat" className="field max-w-sm" placeholder="Hledat obor, kategorii, službu…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="text-[14px] font-semibold text-accent-ink underline" onClick={() => setOpen(new Set(nodes.map((n) => n.id)))}>Rozbalit vše</button>
        <button type="button" className="text-[14px] font-semibold text-accent-ink underline" onClick={() => setOpen(new Set())}>Sbalit vše</button>
        <p className="text-[13px] text-muted" aria-live="polite">
          {pending ? "Ukládám…" : msg?.error ? <span className="font-semibold text-warn" role="alert">{msg.error}</span> : msg?.message ? <span className="font-semibold text-ok">{msg.message}</span> : "Přetažením na horní okraj položky změníte pořadí, na položku samotnou ji přesunete pod ni."}
        </p>
      </div>
      <div onDragOver={(e) => { if (drag) { e.preventDefault(); setOver("__root"); } }} onDrop={(e) => { e.preventDefault(); drop(null); }}
        className={`rounded-lg border border-dashed px-3 py-1.5 text-[13px] ${over === "__root" ? "border-accent bg-accent-soft" : "border-line text-muted"} ${drag ? "" : "hidden"}`}>
        Pusťte sem pro přesun mezi hlavní obory
      </div>
      <ul className="space-y-0.5" data-testid="katalog-strom">{roots.map(row)}</ul>
      {roots.length === 0 && <p className="text-[14px] text-muted">Nic neodpovídá hledání.</p>}
    </div>
  );
}
