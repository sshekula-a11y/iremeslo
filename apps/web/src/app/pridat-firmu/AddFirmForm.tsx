"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { EmailTypoHint } from "@/components/EmailTypoHint";
import { addFirm, previewFirm, type AddFirmState, type FirmPreview } from "./actions";

/** Chyba z databáze při založení účtu → česká hláška. */
function signupError(message: string): string {
  if (message.includes("už je registrovaný")) return "already";
  if (message.includes("jednoho místa")) return "Z vašeho připojení už přišlo několik registrací. Zkuste to prosím za hodinu.";
  if (message.includes("příliš mnoho")) return "Právě je o registraci velký zájem. Zkuste to prosím za několik minut.";
  if (message.includes("e-mail")) return "Zadejte platný e-mail.";
  return "Firmu se nepodařilo přidat. Zkuste to prosím znovu.";
}

/** Náhodné heslo jen pro první přihlášení – člověk ho nezná, vlastní si nastaví odkazem z e-mailu. */
function randomPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/[+/=]/g, "x");
}

/**
 * „Přidat firmu zdarma“ bez registrace: IČO (název a sídlo z ARES) + e-mail. Účet se založí automaticky,
 * na e-mail přijde přihlašovací e-mail a odkaz „Nastavit heslo“; pak rovnou formulář profilu (logo, popis, fotky).
 */
export function AddFirmForm({ initialIco = "", initialPreview = null }: { initialIco?: string; initialPreview?: FirmPreview | null }) {
  const [state, action, pending] = useActionState<AddFirmState, FormData>(addFirm, {});
  const [ico, setIco] = useState(initialIco);
  const [email, setEmail] = useState("");
  const [preview, setPreview] = useState<FirmPreview | null>(initialPreview);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [already, setAlready] = useState(false);
  const [creating, setCreating] = useState(false);
  const lastChecked = useRef(initialPreview ? initialIco : "");

  async function check(value: string) {
    if (value.length !== 8 || value === lastChecked.current) return;
    lastChecked.current = value;
    setChecking(true);
    try {
      setPreview(await previewFirm(value));
    } catch {
      setPreview({ ok: false, error: "Nepodařilo se spojit se serverem. Zkuste to znovu." });
    } finally {
      setChecking(false);
    }
  }

  const found = preview?.ok && preview.ico === ico ? preview : null;

  const submit = (formEl: HTMLFormElement) => {
    const data = new FormData(formEl);
    setAlready(false);
    if (!found) { setError("Nejdřív zadejte IČO firmy – načteme ji z ARES."); return; }
    if (data.get("terms") !== "on") { setError("Pro přidání firmy je potřeba souhlasit s podmínkami."); return; }
    const pw = randomPassword();
    data.set("password", pw);
    data.set("ico", found.ico);
    setError(null);
    setCreating(true);
    createClient().rpc("signup_add_firm", { p_email: String(data.get("email") ?? "").trim().toLowerCase(), p_password: pw }).then(({ error: e }) => {
      setCreating(false);
      if (e) {
        const msg = signupError(e.message);
        if (msg === "already") setAlready(true); else setError(msg);
        return;
      }
      startTransition(() => action(data));
    }, () => { setCreating(false); setError("Nepodařilo se spojit se serverem. Zkontrolujte připojení a zkuste to znovu."); });
  };

  const busy = pending || creating;
  const shown = error ?? state.error;

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget); }} className="card space-y-4 p-5 sm:p-6" data-testid="pridat-firmu-formular">
      <div>
        <label className="label" htmlFor="af-ico">IČO firmy</label>
        <input
          className="field num"
          id="af-ico"
          name="ico"
          inputMode="numeric"
          autoComplete="off"
          maxLength={8}
          required
          placeholder="např. 25020137"
          value={ico}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "");
            setIco(v);
            if (v.length === 8) void check(v);
          }}
          onBlur={() => { if (ico.length >= 6 && ico.length < 8) { const v = ico.padStart(8, "0"); setIco(v); void check(v); } }}
          aria-describedby="af-ico-stav"
        />
        <div id="af-ico-stav" aria-live="polite">
          {checking && <p className="mt-1.5 text-[13px] text-muted">Hledám firmu v ARES…</p>}
          {!checking && found && (
            <p className="mt-2 rounded-xl bg-ok-soft px-3 py-2.5 text-[14px] text-ok" data-testid="pridat-firmu-nalezeno">
              <strong>{found.name}</strong>{found.address ? <>, {found.address}</> : null}
            </p>
          )}
          {!checking && preview && !preview.ok && ico.length === 8 && (
            <p className="mt-1.5 text-[13px] text-warn" role="alert" data-testid="pridat-firmu-chyba-ico">{preview.error}</p>
          )}
        </div>
      </div>

      <div>
        <label className="label" htmlFor="af-email">E-mail</label>
        <input className="field" id="af-email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <EmailTypoHint inputId="af-email" />
        <p className="mt-1 text-[13px] text-muted">Bude to váš přihlašovací e-mail. Pošleme na něj odkaz pro nastavení hesla.</p>
      </div>

      <label className="flex items-start gap-2.5 text-[14px] text-muted">
        <input type="checkbox" name="terms" className="mt-0.5 size-5 accent-accent" required />
        <span>Souhlasím s <a href="/obchodni-podminky" target="_blank" rel="noreferrer" className="font-semibold text-accent-ink underline">obchodními podmínkami</a> a beru na vědomí <a href="/ochrana-osobnich-udaju" target="_blank" rel="noreferrer" className="font-semibold text-accent-ink underline">zásady ochrany osobních údajů</a>.</span>
      </label>

      {already && (
        <div className="rounded-xl bg-warn-soft px-3 py-2.5 text-[14px] text-warn" role="alert">
          K tomuto e-mailu už účet máte.{" "}
          <Link href={`/prihlaseni?next=${encodeURIComponent("/registrace-firmy")}`} className="font-semibold underline">Přihlaste se</Link> a firmu přidejte v aplikaci.
        </div>
      )}
      {shown && <div className="rounded-xl bg-warn-soft px-3 py-2.5 text-[14px] text-warn" role="alert">{shown}</div>}

      <button className="btn-primary w-full" disabled={busy || checking}>
        {busy ? "Přidávám firmu…" : "Přidat firmu zdarma"}
      </button>
      <p className="text-center text-[13px] text-muted">Bez hesla a bez platební karty. Účet vám založíme automaticky.</p>
    </form>
  );
}
