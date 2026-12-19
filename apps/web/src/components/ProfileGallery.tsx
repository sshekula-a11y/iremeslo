"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface GalleryImage { src: string; href: string; alt: string }

/**
 * Ukázky prací: mřížka (první fotka větší) a zvětšení přes celou obrazovku –
 * šipky, klávesy ← →, tažení prstem, Esc. Fotka se otevře na stránce (žádné stahování),
 * adresa stránky dostane ?foto=N, takže jde poslat odkaz přímo na fotku.
 */
export function ProfileGallery({ images }: { images: GalleryImage[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const touchX = useRef<number | null>(null);
  const n = images.length;

  const setUrl = (i: number | null) => {
    try {
      const u = new URL(window.location.href);
      if (i === null) u.searchParams.delete("foto"); else u.searchParams.set("foto", String(i + 1));
      window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
    } catch {}
  };
  const show = useCallback((i: number) => {
    const k = ((i % n) + n) % n;
    setOpen(k);
    setUrl(k);
    if (!dialog.current?.open) dialog.current?.showModal();
  }, [n]);
  const close = () => dialog.current?.close();

  useEffect(() => {
    const f = Number(new URLSearchParams(window.location.search).get("foto"));
    if (Number.isInteger(f) && f >= 1 && f <= n) show(f - 1);
  }, [n, show]);

  useEffect(() => {
    if (open === null) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") show(open + 1);
      else if (e.key === "ArrowLeft") show(open - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, show]);

  const big = n >= 3;
  return (
    <>
      <ul className={`grid gap-2 ${big ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2"}`} data-testid="profil-galerie">
        {images.map((g, i) => (
          <li key={g.src} className={big && i === 0 ? "col-span-2 row-span-2" : ""}>
            <a href={g.href} onClick={(e) => { e.preventDefault(); show(i); }} data-testid="profil-foto"
              className="group relative block h-full overflow-hidden rounded-xl bg-line ring-1 ring-line focus-visible:outline-3 focus-visible:outline-accent">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.src} alt={g.alt} loading={i < 4 ? "eager" : "lazy"} draggable={false}
                className={`h-full w-full object-cover transition duration-300 group-hover:scale-[1.04] ${big && i === 0 ? "aspect-square sm:aspect-auto" : "aspect-[4/3]"}`} />
              <span aria-hidden="true" className="absolute bottom-2 right-2 rounded-full bg-black/55 px-2 py-0.5 text-[12px] text-white opacity-0 transition group-hover:opacity-100">🔍 Zvětšit</span>
            </a>
          </li>
        ))}
      </ul>

      <dialog ref={dialog} onClose={() => { setOpen(null); setUrl(null); }} aria-label="Zvětšená fotka"
        onClick={(e) => { if (e.target === e.currentTarget) close(); }}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-black p-0 text-white backdrop:bg-black/80" data-testid="profil-lightbox">
        {open !== null && (
          <div className="relative flex h-full w-full items-center justify-center"
            onClick={(e) => { if (e.target === e.currentTarget) close(); }}
            onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
            onTouchEnd={(e) => {
              if (touchX.current === null) return;
              const d = e.changedTouches[0].clientX - touchX.current;
              touchX.current = null;
              if (Math.abs(d) > 50) show(open + (d < 0 ? 1 : -1));
            }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={images[open].src} alt={images[open].alt} draggable={false} onContextMenu={(e) => e.preventDefault()}
              className="max-h-[88dvh] max-w-[94vw] select-none rounded-lg object-contain shadow-2xl" data-testid="profil-lightbox-foto" />
            <p className="absolute left-1/2 top-4 -translate-x-1/2 rounded-full bg-white/15 px-3 py-1 text-[14px]" data-testid="profil-lightbox-pocet">{open + 1} / {n}</p>
            <button type="button" onClick={close} aria-label="Zavřít" autoFocus
              className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-white/15 text-[22px] hover:bg-white/30">✕</button>
            {n > 1 && (
              <>
                <button type="button" onClick={() => show(open - 1)} aria-label="Předchozí fotka"
                  className="absolute left-2 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-[26px] hover:bg-white/30 sm:left-5">‹</button>
                <button type="button" onClick={() => show(open + 1)} aria-label="Další fotka" data-testid="profil-lightbox-dalsi"
                  className="absolute right-2 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-[26px] hover:bg-white/30 sm:right-5">›</button>
              </>
            )}
            <p className="absolute bottom-4 left-1/2 max-w-[90vw] -translate-x-1/2 truncate text-center text-[14px] text-white/80">{images[open].alt}</p>
          </div>
        )}
      </dialog>
    </>
  );
}
