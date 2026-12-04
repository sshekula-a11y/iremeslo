"use client";

import { useState, useTransition } from "react";
import { REGIONS } from "@/lib/inquiries";
import { saveAlertSettings } from "./alert-actions";

export interface AlertState { enabled: boolean; frequency: "instant" | "daily"; regions: string[] }

/**
 * Upozornění na nové poptávky: zapnout/vypnout a z jakých krajů. Jak často, určuje tarif
 * (Profi a Firma ihned, Start ranní souhrn) – volba se nenabízí, ukládá se vždy „instant“.
 * Obory se berou z profesí firmy (sekce nad tím), aby se nic nezadávalo dvakrát.
 */
export function AlertSettings({ initial, professions, verified, canEdit, received30d, instantAllowed = true }: {
  initial: AlertState; professions: string[]; verified: boolean; canEdit: boolean; received30d: number;
  /** Tarif Start: upozornění jen denním souhrnem (okamžitá od tarifu Profi). */
  instantAllowed?: boolean;
}) {
  const [s, setS] = useState<AlertState>({ ...initial, frequency: "instant" });
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const allCz = s.regions.length === 0;

  const change = (next: AlertState) => {
    setS(next); setSaved(null); setError(null);
    if (!canEdit) return;
    start(async () => {
      const r = await saveAlertSettings(next);
      if (r.ok) setSaved("Uloženo"); else setError(r.error);
    });
  };
  const toggleRegion = (id: string) =>
    change({ ...s, regions: s.regions.includes(id) ? s.regions.filter((r) => r !== id) : [...s.regions, id] });

  const blocker = !verified ? "Upozornění začnou chodit, jakmile se ověří IČO firmy v ARES."
    : professions.length === 0 ? "Nejdřív vyberte profese firmy výše – podle nich vybíráme poptávky." : null;

  return (
    <section id="upozorneni" className="card scroll-mt-20 space-y-4 p-4 sm:p-5" aria-labelledby="upozorneni-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="upozorneni-title" className="font-display text-[17px] font-bold">Upozornění na nové poptávky</h2>
          <p className="text-[14px] text-muted">
            {s.enabled
              ? <>Pošleme e-mail, když zákazník {allCz ? "kdekoli v ČR" : "ve vybraných krajích"} zadá poptávku, která se hodí k vašim profesím{professions.length ? <> (<strong className="text-ink">{professions.join(", ")}</strong>)</> : ""}.</>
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
            {instantAllowed
              ? "Posíláme ihned – do 10 minut po zadání poptávky, ať se ozvete jako první."
              : "Ve vašem tarifu posíláme jednou denně ráno souhrn za předchozí den. Ihned chodí upozornění v tarifech Profi a Firma."}
          </p>

          <fieldset>
            <legend className="label">Odkud</legend>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" disabled={!canEdit} onClick={() => change({ ...s, regions: [] })} aria-pressed={allCz}
                className={`inline-flex min-h-11 items-center rounded-full px-3 py-1.5 sm:min-h-0 text-[13px] font-semibold ring-1 ${allCz ? "bg-ink text-white ring-ink" : "bg-white ring-line hover:bg-paper"}`}>Celá ČR</button>
              {REGIONS.map(([id, label]) => {
                const on = s.regions.includes(id);
                return (
                  <button key={id} type="button" disabled={!canEdit} onClick={() => toggleRegion(id)} aria-pressed={on}
                    className={`inline-flex min-h-11 items-center rounded-full px-3 py-1.5 sm:min-h-0 text-[13px] font-semibold ring-1 ${on ? "bg-accent-soft text-ink ring-accent" : "bg-white text-ink/80 ring-line hover:bg-paper"}`}>{label}</button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[13px] text-muted">Klepnutím vyberete jeden nebo víc krajů. Bez výběru posíláme z celé republiky.</p>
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
