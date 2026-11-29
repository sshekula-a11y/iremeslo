"use client";

import { startTransition, useActionState, useRef, type FormEvent } from "react";

/**
 * Jako useActionState, ale formulář se po odeslání sám nevyprázdní.
 *
 * React 19 u `<form action={…}>` po každém odeslání vrátí pole bez vlastního stavu na výchozí hodnotu –
 * i když server vrátí chybu, takže by uživatel přišel o všechno, co napsal. Tady se odesílá přes onSubmit,
 * pole zůstanou vyplněná; `resetOnOk` vyčistí formulář jen po úspěchu (formuláře typu „Přidat…“).
 *
 * Použití: `const [state, form, pending] = useFormAction(akce, {}); <form {...form}>…</form>`
 * Vlastní onSubmit (např. potvrzení) předejte v `opts.confirm` – vrátí false a nic se neodešle.
 */
export function useFormAction<S extends object>(
  fn: (prev: S, form: FormData) => Promise<S>,
  initial: S,
  opts: { resetOnOk?: boolean; confirm?: () => boolean } = {},
) {
  const ref = useRef<HTMLFormElement>(null);
  const run = async (prev: S, form: FormData): Promise<S> => {
    const r = await fn(prev, form);
    if (opts.resetOnOk && (r as { ok?: unknown }).ok) ref.current?.reset();
    return r;
  };
  // S je obyčejný objekt (ne Promise), takže Awaited<S> = S; TypeScript to u obecného S neodvodí sám.
  const [state, dispatch, pending] = useActionState<S, FormData>(run, initial as Awaited<S>);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (opts.confirm && !opts.confirm()) return;
    const form = new FormData(e.currentTarget);
    // Tlačítko s name/value (víc tlačítek v jednom formuláři) – FormData(form, submitter) neumí všechny prohlížeče.
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    if (submitter instanceof HTMLButtonElement && submitter.name) form.append(submitter.name, submitter.value);
    startTransition(() => dispatch(form));
  };
  return [state, { ref, onSubmit }, pending] as const;
}
