"use client";

import { useState, useTransition } from "react";
import { REGIONS } from "@/lib/inquiries";
import { RegionMap } from "@/components/RegionMap";
import { saveAlertSettings } from "./alert-actions";

/** Nejvýš kolik krajů jde vybrat (hlídá i databáze, migrace 062). Bez výběru = celá ČR. */
export const MAX_REGIONS = 5;

export interface AlertState { enabled: boolean; frequency: "instant" | "daily"; regions: string[] }

/**
 * Upozornění na nové poptávky: zapnout/vypnout a z jakých krajů (nejvýš 5). Každá poptávka chodí
 * v samostatném e-mailu ihned po zveřejnění (bez volby frekvence a bez rozdílu tarifu) – ukládá se vždy „instant“.
 * Obory se berou ze specializací firmy (sekce nad tím), aby se nic nezadávalo dvakrát. Kraje zde platí pro specializace bez vlastních krajů.
 */
export function AlertSettings({ initial, professions, industries = [], verified, canEdit, received30d }: {
  initial: AlertState; professions: string[]; industries?: string[]; verified: boolean; canEdit: boolean; received30d: number;
}) {
  const [s, setS] = useState<AlertState>({ ...initial, frequency: "instant" });
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const allCz = s.regions.length === 0;
  const full = s.regions.length >= MAX_REGIONS;
  const fields = [...professions, ...industries];

  const change = (next: AlertState) => {
    setS(next); setSaved(null); setError(null);
    if (!canEdit) return;
    start(async () => {
      const r = await saveAlertSettings(next);
      if (r.ok) setSaved("Uloženo"); else setError(r.error);
    });
  };
  const toggleRegion = (id: string) => {
    if (!s.regions.includes(id) && full) { setError(`Vyberte nejvýše ${MAX_REGIONS} krajů – jiný kraj nejdřív odeberte.`); return; }
    change({ ...s, regions: s.regions.includes(id) ? s.regions.filter((r) => r !== id) : [...s.regions, id] });
  };

  const blocker = !verified ? "Upozornění začnou chodit, jakmile se ověří IČO firmy v ARES."
    : fields.length === 0 ? "Nejdřív výše nastavte specializace – podle nich vybíráme poptávky." : null;

  return (
    <section id="upozorneni" className="card scroll-mt-20 space-y-4 p-4 sm:p-5" aria-labelledby="upozorneni-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="upozorneni-title" className="font-display text-[17px] font-bold">Upozornění na nové poptávky</h2>
          <p className="text-[14px] text-muted">
            {s.enabled
              ? <>Pošleme e-mail s odkazem na poptávku, když zákazník {allCz ? "kdekoli v ČR" : "ve vybraných krajích"} zadá poptávku, která se hodí k vašim specializacím{fields.length ? <> (<strong className="text-ink">{fields.join(", ")}</strong>)</> : ""}.</>
              : "Upozornění jsou vypnutá – nové poptávky najdete jen v seznamu poptávek."}
          </p>
        </div>
        <label className="relative inline-flex shrink-0 cursor-pointer items-center">
          <input type="checkbox" className="peer sr-only" checked={s.enabled} disabled={!canEdit} onChange={(e) => change({ ...s, enabled: e.target.checked })} aria-label="Posílat upozornění na nové poptávky" />
          <span className="h-7 w-12 rounded-full bg-line transition-colors peer-checked:bg-ok peer-focus-visible:ring-2 peer-focus-visible:ring-accent" />
          <span className="absolute left-1 top-1 size-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
        </label>
      </div>

      {s.enabled && blocker && <p className="rounded-xl bg-accent-soft px-3 py-2 text-[14px]">{blocker}</p>}

      {s.enabled && (
        <>
          <p className="text-[14px]" data-testid="upozorneni-kdy">
            Posíláme ihned, jakmile zákazník poptávku zveřejní – každou poptávku zvlášť, s orientační cenou a odkazem, kde na ni můžete hned reagovat.
          </p>

          <fieldset>
            <legend className="label">Odkud</legend>
            <div className="mb-2">
              <RegionMap selected={s.regions} onToggle={toggleRegion} disabled={!canEdit} isBlocked={() => full}
                label="Kraje, ze kterých posíláme poptávky" testId="mapa-kraju-upozorneni" />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" disabled={!canEdit} onClick={() => change({ ...s, regions: [] })} aria-pressed={allCz}
                className={`inline-flex min-h-11 items-center rounded-full px-3 py-1.5 sm:min-h-0 text-[13px] font-semibold ring-1 ${allCz ? "bg-ink text-white ring-ink" : "bg-white ring-line hover:bg-paper"}`}>Celá ČR</button>
              {REGIONS.map(([id, label]) => {
                const on = s.regions.includes(id);
                const off = !on && full;
                return (
                  <button key={id} type="button" disabled={!canEdit} onClick={() => toggleRegion(id)} aria-pressed={on} aria-disabled={off || undefined}
                    className={`inline-flex min-h-11 items-center rounded-full px-3 py-1.5 sm:min-h-0 text-[13px] font-semibold ring-1 ${on ? "bg-accent-soft text-ink ring-accent" : off ? "bg-white text-ink/40 ring-line" : "bg-white text-ink/80 ring-line hover:bg-paper"}`}>{label}</button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[13px] text-muted" data-testid="kraje-limit">
              Vyberte až {MAX_REGIONS} krajů{s.regions.length > 0 ? <> (vybráno <span className="num">{s.regions.length}</span> z {MAX_REGIONS})</> : null}. Bez výběru posíláme z celé republiky.
            </p>
          </fieldset>
        </>
      )}

      <p className="flex flex-wrap items-center gap-x-3 text-[13px] text-muted" aria-live="polite">
        {received30d > 0 && <span>Za posledních 30 dní jsme vám poslali {received30d} {received30d === 1 ? "poptávku" : received30d < 5 ? "poptávky" : "poptávek"}.</span>}
        {pending && <span>Ukládám…</span>}
        {!pending && saved && <span className="font-semibold text-ok">✓ {saved}</span>}
        {error && <span className="font-semibold text-warn" role="alert">{error}</span>}
        {!canEdit && <span>Upozornění může měnit majitel firmy.</span>}
      </p>
    </section>
  );
}
