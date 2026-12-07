"use client";

import { startTransition, useActionState, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { completeSignUp, signIn, type AuthState } from "./actions";
import { EmailTypoHint } from "@/components/EmailTypoHint";

/** Chyba z databáze při registraci → česká hláška. */
function signupError(message: string): string {
  if (message.includes("už je registrovaný")) return "Tento e-mail už je registrovaný. Přihlaste se.";
  if (message.includes("jednoho místa")) return "Z vašeho připojení už přišlo několik registrací. Zkuste to prosím za hodinu.";
  if (message.includes("příliš mnoho")) return "Právě je o registraci velký zájem. Zkuste to prosím za několik minut.";
  if (message.includes("e-mail")) return "Zadejte platný e-mail.";
  if (message.includes("heslo")) return "Heslo musí mít 8 až 72 znaků.";
  return "Registrace se nezdařila. Zkuste to prosím znovu.";
}

export function AuthForm({ initialMode, next, linkFailed, confirmed, initialEmail = "", passwordChanged }: {
  initialMode: "login" | "register"; next: string; linkFailed?: boolean; confirmed?: boolean; initialEmail?: string; passwordChanged?: boolean;
}) {
  const [mode, setMode] = useState(initialMode);
  // E-mail zůstane vyplněný i po chybě a po přepnutí na registraci.
  const [email, setEmail] = useState(initialEmail);
  const [loginState, loginAction, loginPending] = useActionState<AuthState, FormData>(signIn, {});
  const [regState, regAction, regPending] = useActionState<AuthState, FormData>(completeSignUp, {});
  const [regError, setRegError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const state: AuthState = mode === "login" ? loginState : regError ? { error: regError } : regState;
  const pending = mode === "login" ? loginPending : regPending || creating;

  /** Registrace: účet založí databáze přímo z prohlížeče, pak server přihlásí a uloží souhlas. */
  const register = (form: HTMLFormElement) => {
    const data = new FormData(form);
    if (data.get("terms") !== "on") { setRegError("Pro registraci je potřeba souhlasit s podmínkami."); return; }
    const pw = String(data.get("password") ?? "");
    if (pw.length < 8 || new TextEncoder().encode(pw).length > 72) { setRegError("Heslo musí mít 8 až 72 znaků."); return; }
    setRegError(null);
    setCreating(true);
    createClient().rpc("signup_with_password", { p_email: String(data.get("email") ?? "").trim().toLowerCase(), p_password: pw }).then(({ error }) => {
      setCreating(false);
      if (error) { setRegError(signupError(error.message)); return; }
      startTransition(() => regAction(data));
    }, () => { setCreating(false); setRegError("Nepodařilo se spojit se serverem. Zkontrolujte připojení a zkuste to znovu."); });
  };

  return (
    <>
    <h1 className="mb-6 font-display text-[28px] font-extrabold text-ink">
      {mode === "register" ? "Vyzkoušejte iRemeslo.cz 3 měsíce zdarma" : "Vítejte zpět"}
    </h1>
    {confirmed && (
      <p className="mb-4 rounded-xl bg-ok-soft px-3 py-2.5 text-[14px] text-ok" role="status">
        E-mail je potvrzený. Přihlaste se a pokračujte zadáním IČO.
      </p>
    )}
    {passwordChanged && (
      <p className="mb-4 rounded-xl bg-ok-soft px-3 py-2.5 text-[14px] text-ok" role="status">Heslo je změněné. Přihlaste se novým heslem.</p>
    )}
    {linkFailed && (
      <p className="mb-4 rounded-xl bg-warn-soft px-3 py-2.5 text-[14px] text-warn">
        Odkaz z e-mailu už neplatí. Přihlaste se, nebo se zaregistrujte znovu.
      </p>
    )}
    <div className="card p-5 sm:p-6">
      <div className="mb-5 grid grid-cols-2 rounded-xl bg-paper p-1 text-[15px] font-semibold" role="tablist">
        {(["login", "register"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`min-h-10 rounded-lg transition ${mode === m ? "bg-white shadow-sm" : "text-muted"}`}
          >
            {m === "login" ? "Přihlásit se" : "Nový účet"}
          </button>
        ))}
      </div>

      <form action={mode === "login" ? loginAction : undefined} onSubmit={mode === "register" ? (e) => { e.preventDefault(); register(e.currentTarget); } : undefined} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <div>
          <label className="label" htmlFor="email">E-mail</label>
          <input className="field" id="email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <EmailTypoHint inputId="email" />
        </div>
        <div>
          <label className="label" htmlFor="password">Heslo</label>
          <div className="relative">
            <input
              className="field pr-12"
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              minLength={8}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? "Skrýt heslo" : "Zobrazit heslo"}
              aria-pressed={showPassword}
              aria-controls="password"
              title={showPassword ? "Skrýt heslo" : "Zobrazit heslo"}
              className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-muted hover:text-ink"
            >
              <EyeIcon crossed={showPassword} />
            </button>
          </div>
          {mode === "register" && <p className="mt-1 text-[13px] text-muted">Alespoň 8 znaků.</p>}
          {mode === "login" && (
            <Link href={`/prihlaseni/zapomenute-heslo${email ? `?email=${encodeURIComponent(email)}` : ""}`}
              className="mt-1 inline-flex min-h-11 items-center text-[14px] font-semibold text-accent-ink hover:underline sm:min-h-0">Zapomněli jste heslo?</Link>
          )}
        </div>
        {mode === "register" && (
          <label className="flex items-start gap-2.5 text-[14px] text-muted">
            <input type="checkbox" name="terms" className="mt-0.5 size-5 accent-accent" required />
            <span>Souhlasím s <a href="/obchodni-podminky" target="_blank" rel="noreferrer" className="font-semibold text-accent-ink underline">obchodními podmínkami</a> včetně omezení odpovědnosti (čl. 8) a beru na vědomí <a href="/ochrana-osobnich-udaju" target="_blank" rel="noreferrer" className="font-semibold text-accent-ink underline">zásady ochrany osobních údajů</a>.</span>
          </label>
        )}

        {state.error && (
          <div className="rounded-xl bg-warn-soft px-3 py-2.5 text-[14px] text-warn" role="alert">
            {state.error}
            {mode === "login" && loginState.noAccount && (
              <> Nemáte ještě účet?{" "}
                <button type="button" className="font-semibold underline" onClick={() => setMode("register")}>Vytvořit účet zdarma</button>
              </>
            )}
          </div>
        )}
        {state.info && <p className="rounded-xl bg-ok-soft px-3 py-2.5 text-[14px] text-ok" role="status">{state.info}</p>}

        <button className="btn-primary w-full" disabled={pending}>
          {pending ? "Moment…" : mode === "login" ? "Přihlásit se" : "Vytvořit účet zdarma"}
        </button>
      </form>
    </div>
    </>
  );
}

/** Oko (zobrazit heslo) / přeškrtnuté oko (skrýt heslo). */
function EyeIcon({ crossed }: { crossed: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {crossed && <path d="M3 3l18 18" />}
    </svg>
  );
}
