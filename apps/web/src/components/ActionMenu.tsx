"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "./Icon";

export interface MenuLink { href: string; label: string; hint?: string }

/** Rozbalovací nabídka akcí (tlačítko „Další ▾“ apod.). Zavře se klikem vedle, klávesou Esc nebo výběrem. */
export function ActionMenu({ label, items, primary = false, align = "right" }: { label: string; items: MenuLink[]; primary?: boolean; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState(align);
  const ref = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  // Po otevření ověřit, že se nabídka vejde na obrazovku; když přečuhuje (tlačítko u okraje telefonu), zarovnat na druhou stranu.
  // Měření rozměrů po vykreslení musí nastavit stav v efektu (jinak nejde zjistit, zda nabídka přečuhuje).
  /* eslint-disable react-hooks/set-state-in-effect */
  useLayoutEffect(() => {
    if (!open) { setSide(align); return; }
    const r = list.current?.getBoundingClientRect();
    if (!r) return;
    if (r.left < 8 && side === "right") setSide("left");
    else if (r.right > window.innerWidth - 8 && side === "left") setSide("right");
  }, [open, side, align]);
  /* eslint-enable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className={`${primary ? "btn-primary" : "btn-ghost"} inline-flex items-center gap-1.5`}>
        {label} <Icon name="chevron" className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul ref={list} role="menu" className={`absolute z-30 mt-1 w-72 max-w-[calc(100vw-1rem)] rounded-xl border border-line bg-white p-1 shadow-[0_12px_32px_rgba(5,38,76,0.16)] ${side === "right" ? "right-0" : "left-0"}`}>
          {items.map((i) => (
            <li key={i.href} role="none">
              <Link role="menuitem" href={i.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 hover:bg-paper">
                <span className="block text-[15px] font-semibold">{i.label}</span>
                {i.hint && <span className="block text-[13px] text-muted">{i.hint}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
