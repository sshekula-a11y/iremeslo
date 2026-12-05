"use client";

import { useState } from "react";
import { answerName, fieldVisible, type FormField } from "@/lib/catalog";

/**
 * Pole poptávkového formuláře podle vybrané služby (konfigurace v katalogu, bez úprav kódu).
 * Podmíněná pole se ukazují podle odpovědí, opakovatelná jde přidávat. Pole typu „soubor“ odkazuje na fotky poptávky.
 */
export function DynamicFields({ fields, initial = {}, errors = {}, hasFiles, onChange }: {
  fields: FormField[]; initial?: Record<string, unknown>; errors?: Record<string, string>; hasFiles: boolean;
  onChange?: (answers: Record<string, unknown>) => void;
}) {
  const [answers, setAnswers] = useState<Record<string, unknown>>(initial);
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(fields.filter((f) => f.repeatable).map((f) => [f.key, Math.max(1, Array.isArray(initial[f.key]) ? (initial[f.key] as unknown[]).length : 1)])));
  const set = (key: string, v: unknown) => setAnswers((a) => { const n = { ...a, [key]: v }; onChange?.(n); return n; });
  if (fields.length === 0) return null;

  return (
    <div className="space-y-4 rounded-xl bg-paper p-4" data-testid="pole-sluzby">
      <p className="text-[14px] font-semibold">Upřesnění pro tuto službu</p>
      {fields.filter((f) => fieldVisible(f, answers)).map((f) => {
        const name = answerName(f.key);
        const id = `f-${f.key}`;
        const req = f.required ? <span className="text-warn" aria-hidden="true"> *</span> : null;
        const err = errors[f.key] ? <p id={`${id}-chyba`} className="mt-1 text-[13px] font-medium text-warn" role="alert">{errors[f.key]}</p> : null;
        const help = f.help ? <p className="mt-1 text-[13px] text-muted">{f.help}</p> : null;
        const common = { "aria-invalid": errors[f.key] ? "true" as const : undefined, "aria-describedby": errors[f.key] ? `${id}-chyba` : undefined };
        const val = answers[f.key];

        if (f.type === "file") {
          return (
            <div key={f.key} className={`rounded-lg border px-3 py-2.5 text-[14px] ${f.required && !hasFiles ? "border-warn/40 bg-warn-soft" : "border-line bg-white"}`}>
              <span className="font-semibold">{f.label}{req}</span>
              <p className="text-muted">{hasFiles ? "Fotky máte přiložené níže." : "Přiložte je níže v části Fotky."} {f.help ?? ""}</p>
              {err}
            </div>
          );
        }
        if (f.type === "select") {
          return (
            <div key={f.key}>
              <label className="label" htmlFor={id}>{f.label}{req}</label>
              <select id={id} name={name} className="field" value={typeof val === "string" ? val : ""} onChange={(e) => set(f.key, e.target.value)} {...common}>
                <option value="">Vyberte</option>
                {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
              {help}{err}
            </div>
          );
        }
        if (f.type === "multiselect") {
          const sel = Array.isArray(val) ? (val as string[]) : [];
          return (
            <fieldset key={f.key}>
              <legend className="label">{f.label}{req}</legend>
              <div className="flex flex-wrap gap-2">
                {f.options.map((o) => (
                  <label key={o} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-line bg-white px-3 text-[14px] has-checked:border-ink">
                    <input type="checkbox" name={name} value={o} className="size-4 accent-accent" checked={sel.includes(o)}
                      onChange={(e) => set(f.key, e.target.checked ? [...sel, o] : sel.filter((x) => x !== o))} />
                    {o}
                  </label>
                ))}
              </div>
              {help}{err}
            </fieldset>
          );
        }
        const n = f.repeatable ? counts[f.key] ?? 1 : 1;
        const list = f.repeatable ? (Array.isArray(val) ? (val as string[]) : []) : [];
        const input = (i: number) => {
          const v = f.repeatable ? list[i] ?? "" : typeof val === "string" ? val : "";
          const onCh = (x: string) => f.repeatable ? set(f.key, Object.assign([...list], { [i]: x })) : set(f.key, x);
          const props = { id: i === 0 ? id : `${id}-${i}`, name, value: v, placeholder: f.placeholder ?? undefined, ...common };
          if (f.type === "textarea") return <textarea {...props} className="field min-h-24" maxLength={f.validation.maxLength ?? 2000} onChange={(e) => onCh(e.target.value)} />;
          if (f.type === "number") return <input {...props} className="field num" inputMode="decimal" onChange={(e) => onCh(e.target.value)} />;
          if (f.type === "date") return <input {...props} type="date" className="field num" onChange={(e) => onCh(e.target.value)} />;
          return <input {...props} className="field" maxLength={f.validation.maxLength ?? 200} onChange={(e) => onCh(e.target.value)} />;
        };
        return (
          <div key={f.key}>
            <label className="label" htmlFor={id}>{f.label}{req}</label>
            <div className="space-y-2">{Array.from({ length: n }, (_, i) => <div key={i}>{input(i)}</div>)}</div>
            {f.repeatable && n < 20 && (
              <button type="button" className="mt-1 text-[14px] font-semibold text-accent-ink underline" onClick={() => setCounts((c) => ({ ...c, [f.key]: n + 1 }))}>+ Přidat další</button>
            )}
            {help}{err}
          </div>
        );
      })}
    </div>
  );
}
