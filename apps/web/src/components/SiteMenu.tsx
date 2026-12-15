"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SITE_LINKS, SITE_LINKS_MORE, type SiteSection } from "@/lib/site-links";
import { useSignedIn } from "@/lib/use-signed-in";

/** Tlačítko „Menu“ (telefon, tablet, menší počítač) a rozbalený seznam odkazů pod hlavičkou. */
export function SiteMenu({ current }: { current?: SiteSection }) {
  const [open, setOpen] = useState(false);
  const signedIn = useSignedIn();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const item = (l: { href: string; label: string; id: SiteSection }, small = false) => (
    <li key={l.href}>
      <Link href={l.href} onClick={() => setOpen(false)} aria-current={current === l.id ? "page" : undefined}
        className={`flex min-h-12 items-center border-b border-line font-semibold ${small ? "text-[15px]" : "text-[17px]"} ${current === l.id ? "text-accent-ink" : small ? "text-muted" : "text-ink"}`}>
        {l.label}
      </Link>
    </li>
  );

  return (
    <>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="site-menu"
        aria-label="Menu"
        className="inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-2 min-[390px]:px-2.5 text-[14px] font-semibold text-ink hover:bg-paper xl:hidden">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
        <span className="hidden min-[390px]:inline">Menu</span>
      </button>
      {open && (
        <nav id="site-menu" data-place="menu" aria-label="Menu" className="absolute inset-x-0 top-full z-40 border-b border-line bg-white shadow-lg xl:hidden">
          <ul className="mx-auto max-w-6xl px-4 py-2 sm:px-5">
            {SITE_LINKS.map((l) => item(l))}
            {SITE_LINKS_MORE.map((l) => item(l, true))}
            {signedIn ? (
              <li className="py-3">
                <Link href="/app" onClick={() => setOpen(false)} className="btn-dark w-full">← Zpět do aplikace</Link>
              </li>
            ) : (
              <>
                <li>
                  <Link href="/prihlaseni" onClick={() => setOpen(false)} className="flex min-h-12 items-center border-b border-line text-[17px] font-semibold text-ink">
                    Přihlášení
                  </Link>
                </li>
                <li className="py-3 md:hidden">
                  <Link href="/prihlaseni?rezim=registrace" onClick={() => setOpen(false)} className="btn-dark w-full">Vyzkoušet 3 měsíce zdarma</Link>
                </li>
              </>
            )}
          </ul>
        </nav>
      )}
    </>
  );
}
