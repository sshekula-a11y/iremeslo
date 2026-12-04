"use client";

import { useState, useTransition } from "react";
import { saveIndustries, saveProfessions } from "./actions";

export const MAX_PROFESSIONS = 5;

const KINDS = {
  profese: {
    title: "Profese – pro řemeslníky",
    hint: `Řemeslník vybere až ${MAX_PROFESSIONS} profesí. V poptávkách pak jedním klepnutím uvidí jen ty ze svých oborů a dostane upozornění na nové.`,
    noun: "profesí", save: "Uložit profese", editor: "Profese může měnit majitel firmy.", action: saveProfessions,
  },
  prumysly: {
    title: "Průmysl – pro firmy",
    hint: `Firma, která není řemeslník, vybere až ${MAX_PROFESSIONS} průmyslů, ve kterých podniká.`,
    noun: "průmyslů", save: "Uložit průmysly", editor: "Průmysl může měnit majitel firmy.", action: saveIndustries,
  },
} as const;

/** Výběr až 5 profesí (řemeslníci) nebo průmyslů (firmy); ostatní volby se po dosažení limitu zamknou. Nepovinné. */
export function ProfessionPicker({ kind = "profese", options, initial, canEdit }: {
  kind?: keyof typeof KINDS; options: { slug: string; name: string }[]; initial: string[]; canEdit: boolean;
}) {
  const k = KINDS[kind];
  const [sel, setSel] = useState<string[]>(initial);
  const [saved, setSaved] = useState<string[]>(initial);
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string } | null>(null);
  const [pending, start] = useTransition();
  const full = sel.length >= MAX_PROFESSIONS;
  const dirty = sel.length !== saved.length || sel.some((s) => !saved.includes(s));

  const toggle = (slug: string) => {
    setMsg(null);
    setSel((v) => (v.includes(slug) ? v.filter((s) => s !== slug) : v.length >= MAX_PROFESSIONS ? v : [...v, slug]));
  };

  return (
    <section id={kind} className="scroll-mt-4 space-y-3" aria-labelledby={`${kind}-title`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={`${kind}-title`} className="font-display text-[17px] font-bold">{k.title}</h3>
        <p className={`num text-[14px] font-semibold ${full ? "text-accent-ink" : "text-muted"}`} aria-live="polite">{sel.length} z {MAX_PROFESSIONS}</p>
      </div>
      <p className="text-[14px] text-muted">{k.hint}</p>
      <fieldset disabled={!canEdit || pending} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="sr-only">{k.title}</legend>
        {options.map((o) => {
          const on = sel.includes(o.slug);
          const locked = !on && full;
          return (
            <label key={o.slug} className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-3 text-[15px] transition ${on ? "border-ink bg-ink text-white" : "border-line bg-white"} ${locked ? "cursor-not-allowed opacity-45" : ""}`}>
              <input type="checkbox" className="size-4 accent-accent" checked={on} disabled={locked} onChange={() => toggle(o.slug)} />
              {o.name}
            </label>
          );
        })}
      </fieldset>
      {full && canEdit && <p className="text-[13px] text-muted">Máte vybraných {MAX_PROFESSIONS} {k.noun}. Pro jinou nejdřív některou odeberte.</p>}
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-dark min-h-10" disabled={pending || !dirty} onClick={() => start(async () => {
            const res = await k.action(sel);
            setMsg(res);
            if (res.ok) setSaved(sel);
          })}>{pending ? "Ukládám…" : k.save}</button>
          {msg?.error && <p className="text-[13px] font-medium text-warn" role="alert">{msg.error}</p>}
          {msg?.ok && !dirty && <p className="text-[13px] font-medium text-ok" role="status">Uloženo</p>}
        </div>
      ) : <p className="text-[13px] text-muted">{k.editor}</p>}
    </section>
  );
}
