"use client";

import { useFormAction } from "@/lib/use-form-action";
import type { SvjState } from "./actions";

/**
 * Formulář iRemeslo SVJ: odešle serverovou akci, pole po chybě zůstanou vyplněná,
 * „Přidat…“ formuláře se po úspěchu vyprázdní (reset).
 */
export function SvjForm({ action, submit, reset = false, className = "space-y-3", danger, testid, children }: {
  action: (prev: SvjState, form: FormData) => Promise<SvjState>;
  submit: string; reset?: boolean; className?: string; danger?: string; testid?: string; children: React.ReactNode;
}) {
  const [state, form, pending] = useFormAction(action, {} as SvjState, {
    resetOnOk: reset, confirm: danger ? () => window.confirm(danger) : undefined,
  });
  return (
    <form {...form} className={className} data-testid={testid}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primary" disabled={pending}>{pending ? "Ukládám…" : submit}</button>
        {state.error && <p className="text-[14px] font-medium text-warn" role="alert">{state.error}</p>}
        {state.ok && state.message && <p className="text-[14px] font-medium text-[#1f7a4d]" role="status">{state.message}</p>}
      </div>
    </form>
  );
}

/** Popisek + pole v jednom (kratší zápis ve stránkách). */
export function Field({ label, name, hint, className = "", ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string; hint?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      <input name={name} className="field" {...rest} />
      {hint && <span className="mt-1 block text-[12px] text-muted">{hint}</span>}
    </label>
  );
}

/** Tlačítko mazání s potvrzením (uvnitř obyčejného formuláře se serverovou akcí). */
export function DangerButton({ label, confirm, className = "text-[13px] text-muted underline hover:text-warn" }: { label: string; confirm: string; className?: string }) {
  return <button className={className} onClick={(e) => { if (!window.confirm(confirm)) e.preventDefault(); }}>{label}</button>;
}
