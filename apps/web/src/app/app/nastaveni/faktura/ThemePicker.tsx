"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { InvoiceSnapshot } from "@iremeslo/core";
import { SHADES, THEMES, parseTheme, themeColors, themeValue, type ThemeKey } from "@/lib/documents/themes";
import { invoiceView, type DocumentMeta } from "@/lib/documents/view";
import { DocumentPaper } from "@/components/DocumentPaper";
import { saveInvoiceTheme } from "../actions";

/** Výběr barvy a odstínu s okamžitým náhledem; uloží se hned po kliknutí. */
export function ThemePicker({ snapshot, meta, initialTheme, canEdit, children }: {
  snapshot: InvoiceSnapshot; meta: Omit<DocumentMeta, "theme">; initialTheme: string; canEdit: boolean; children: React.ReactNode;
}) {
  const router = useRouter();
  const [theme, setTheme] = useState(initialTheme);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const current = parseTheme(theme);

  function choose(key: string) {
    if (!canEdit || key === theme) return;
    const previous = theme;
    setTheme(key);
    setStatus(null);
    start(async () => {
      const res = await saveInvoiceTheme(key);
      if (res.error) {
        setTheme(previous);
        setStatus({ ok: false, text: res.error });
      } else {
        setStatus({ ok: true, text: "Uloženo" });
        router.refresh();
      }
    });
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[22rem_1fr] lg:items-start">
      <div className="space-y-5">
        <section className="card p-4" aria-labelledby="barva">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="barva" className="font-display text-[17px] font-bold">Barva</h2>
            {pending ? <span className="text-[13px] text-muted">Ukládám…</span>
              : status && <span className={`text-[13px] font-medium ${status.ok ? "text-ok" : "text-warn"}`} role="status">{status.text}</span>}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="contents" role="radiogroup" aria-labelledby="barva">
            {Object.entries(THEMES).map(([key, t]) => (
              <button key={key} type="button" role="radio" aria-checked={current.key === key} disabled={!canEdit}
                onClick={() => choose(themeValue(key as ThemeKey, current.shade))}
                className={`flex items-center gap-2 rounded-xl border p-3 text-left disabled:cursor-not-allowed ${current.key === key ? "border-ink ring-2 ring-ink/15" : "border-line hover:border-ink/30"}`}>
                <span className="size-6 shrink-0 rounded-full" style={{ background: themeColors(themeValue(key as ThemeKey, current.shade)).accent }} aria-hidden="true" />
                <span className="text-[14px] font-medium">{t.label}</span>
              </button>
            ))}
            </div>
            <div className="rounded-xl border border-line p-2" data-testid="odstin">
              <p id="odstin" className="px-1 text-[12px] font-medium text-muted">
                Odstín: <span className="text-ink">{SHADES.find((x) => x.value === current.shade)?.label}</span>
              </p>
              <div className="mt-1 flex justify-between gap-0.5" role="radiogroup" aria-labelledby="odstin">
                {SHADES.map((sh) => {
                  const value = themeValue(current.key, sh.value);
                  const on = current.shade === sh.value;
                  return (
                    <button key={sh.value} type="button" role="radio" aria-checked={on} aria-label={sh.label} title={sh.label}
                      disabled={!canEdit} onClick={() => choose(value)}
                      className={`grid size-7 place-items-center rounded-full disabled:cursor-not-allowed ${on ? "ring-2 ring-ink ring-offset-1" : "hover:ring-2 hover:ring-ink/30"}`}>
                      <span className="size-5 rounded-full" style={{ background: themeColors(value).accent }} aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
        {children}
      </div>

      <section aria-label="Náhled faktury" className="lg:sticky lg:top-4">
        <p className="mb-2 text-[13px] text-muted">Náhled s vymyšleným odběratelem a položkou. Takhle bude vypadat vaše faktura.</p>
        <DocumentPaper v={invoiceView(snapshot, { ...meta, theme })} />
      </section>
    </div>
  );
}
