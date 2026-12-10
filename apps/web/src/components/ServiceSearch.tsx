"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ServicePicker, type PickedCategory } from "@/components/catalog/ServicePicker";
import { pushEvent } from "@/lib/consent";

/**
 * Hledání „služba + místo“ (úvodní stránka, /hledat). Služba z katalogu (našeptávač bez diakritiky),
 * místo jako obec nebo PSČ (našeptávač obcí). Výsledek: /hledat?sluzba=…&misto=…
 */
export function ServiceSearch({ initialService = null, initialPlace = "", tone = "dark" }: {
  initialService?: PickedCategory | null; initialPlace?: string; tone?: "dark" | "light";
}) {
  const router = useRouter();
  const [service, setService] = useState<PickedCategory | null>(initialService);
  const [place, setPlace] = useState(initialPlace);
  const [places, setPlaces] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const listId = useId();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const typePlace = (v: string) => {
    setPlace(v);
    if (timer.current) clearTimeout(timer.current);
    const t = v.trim();
    if (t.length < 2 || /^\d/.test(t)) { setPlaces([]); return; }
    timer.current = setTimeout(() => {
      fetch(`/api/places?q=${encodeURIComponent(t)}`).then((r) => r.json())
        .then((d: { obec: string }[]) => setPlaces([...new Set(d.map((p) => p.obec))])).catch(() => {});
    }, 180);
  };

  const label = tone === "dark" ? "text-white/85" : "";
  return (
    <form role="search" aria-label="Najít řemeslníka" data-testid="hledat-formular"
      className={`grid gap-3 rounded-2xl p-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] sm:items-end ${tone === "dark" ? "bg-white/10" : "card"}`}
      onSubmit={(e) => {
        e.preventDefault();
        if (!service) { setError(true); document.getElementById("hledat-sluzba")?.focus(); return; }
        const misto = place.trim();
        pushEvent("search_submit", { search_service: service.path, search_place: misto });
        const qs = new URLSearchParams({ sluzba: service.path });
        if (misto) qs.set("misto", misto);
        router.push(`/hledat?${qs}`);
      }}>
      <div>
        <label className={`label ${label}`} htmlFor="hledat-sluzba">Co potřebujete?</label>
        <div className="text-ink">
          <ServicePicker id="hledat-sluzba" value={service} invalid={error} describedBy={error ? "hledat-chyba" : undefined}
            placeholder="např. instalatér, výmalba, elektrikář"
            onPick={(c) => { setService(c); if (c) setError(false); }} />
        </div>
        {error && <p id="hledat-chyba" className={`mt-1 text-[13px] font-semibold ${tone === "dark" ? "text-accent" : "text-warn"}`} role="alert">Vyberte službu ze seznamu.</p>}
      </div>
      <div>
        <label className={`label ${label}`} htmlFor="hledat-misto">Obec nebo PSČ</label>
        <input id="hledat-misto" className="field text-ink" list={listId} value={place} autoComplete="off" maxLength={60}
          placeholder="např. Brno nebo 602 00" onChange={(e) => typePlace(e.target.value)} />
        <datalist id={listId}>{places.map((p) => <option key={p} value={p} />)}</datalist>
      </div>
      <button type="submit" className="btn-primary min-h-12 px-6" data-testid="hledat-odeslat">Hledat</button>
    </form>
  );
}
