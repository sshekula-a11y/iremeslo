"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export interface HowStep { title: string; text: string; href?: string; link?: string }

/**
 * Krátké „Jak to funguje“ na přehledu pro nové uživatele. Po „Rozumím, skrýt“ se v tomto prohlížeči už neukáže
 * (pamatuje se jen v prohlížeči – je to pohodlí, ne data; bez úložiště se prostě ukáže znovu).
 */
export function HowItWorks({ id, title, steps }: { id: string; title: string; steps: HowStep[] }) {
  const key = `jak-to-funguje:${id}`;
  const [show, setShow] = useState(false);
  useEffect(() => {
    let hidden = false;
    try { hidden = window.localStorage.getItem(key) === "skryto"; } catch { /* bez úložiště ukážeme */ }
    setShow(!hidden);
  }, [key]);
  if (!show) return null;
  const hide = () => {
    try { window.localStorage.setItem(key, "skryto"); } catch { /* nevadí */ }
    setShow(false);
  };
  return (
    <section className="card p-4 sm:p-5" aria-labelledby={`${key}-nadpis`} data-testid="jak-to-funguje">
      <h2 id={`${key}-nadpis`} className="font-display text-[17px] font-bold">{title}</h2>
      <ol className="mt-3 grid gap-3 sm:grid-cols-2">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[14px] font-bold text-accent-ink">{i + 1}</span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold">{s.title}</span>
              <span className="block text-[14px] text-muted">
                {s.text}
                {s.href && <>{" "}<Link href={s.href} className="font-semibold text-accent-ink underline">{s.link ?? "Otevřít"}</Link></>}
              </span>
            </span>
          </li>
        ))}
      </ol>
      <button type="button" onClick={hide} className="btn-ghost mt-4" data-testid="jak-to-funguje-skryt">Rozumím, skrýt</button>
    </section>
  );
}
