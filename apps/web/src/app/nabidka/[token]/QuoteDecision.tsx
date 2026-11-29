"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { EmailTypoHint } from "@/components/EmailTypoHint";

/**
 * Rozhodnutí zákazníka o nabídce. Odesílá prohlížeč přímo do databáze (otisk skutečné IP pro záznam o rozhodnutí);
 * databáze pustí jen jedno rozhodnutí a pošle e-mail firmě i zákazníkovi.
 */
export function QuoteDecision({ token, defaultName }: { token: string; defaultName: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"accepted" | "rejected" | null>(null);
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(""); // prázdné = potvrzení na e-mail, kam přišla nabídka
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mode) return;
    setError(null);
    if (mode === "accepted" && name.trim().length < 3) { setError("Napište prosím své jméno a příjmení."); return; }
    if (email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setError("Zkontrolujte e-mail, nebo ho nechte prázdný."); return; }
    start(async () => {
      const { error: err } = await createClient().rpc("decide_quote", {
        p_token: token, p_decision: mode, p_name: name.trim(), p_note: note.trim() || null, p_email: email.trim() || null,
        p_user_agent: navigator.userAgent.slice(0, 300),
      });
      if (err) {
        const m = err.message;
        setError(m.includes("už bylo") ? "O nabídce už bylo rozhodnuto." : m.includes("vypršela") ? "Platnost nabídky vypršela." :
          m.includes("novější") ? "Firma mezitím poslala novější verzi nabídky." : m.includes("jméno") ? "Napište prosím své jméno a příjmení." :
          "Nepodařilo se to uložit. Zkuste to prosím znovu.");
        return;
      }
      router.refresh();
    });
  };

  if (!mode) {
    return (
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary min-h-12 px-5" onClick={() => setMode("accepted")}>Přijmout nabídku</button>
        <button type="button" className="btn-ghost min-h-12 px-5" onClick={() => setMode("rejected")}>Odmítnout</button>
      </div>
    );
  }

  const accept = mode === "accepted";
  return (
    <form onSubmit={submit} className="space-y-3 rounded-[10px] bg-paper p-3 ring-1 ring-line sm:p-4">
      <p className="font-semibold">{accept ? "Přijmout nabídku" : "Odmítnout nabídku"}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="q-name">Jméno a příjmení{accept ? "" : " (nepovinné)"}</label>
          <input id="q-name" className="field" autoComplete="name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} required={accept} />
        </div>
        <div>
          <label className="label" htmlFor="q-email">Jiný e-mail pro potvrzení (nepovinné)</label>
          <input id="q-email" type="email" inputMode="email" autoComplete="email" className="field" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} aria-describedby="q-email-hint" />
          <EmailTypoHint inputId="q-email" />
          <p id="q-email-hint" className="mt-1 text-[12px] text-muted">Jinak pošleme potvrzení na e-mail, kam přišla nabídka.</p>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="q-note">{accept ? "Zpráva pro firmu (nepovinné)" : "Proč nabídku odmítáte? (nepovinné)"}</label>
        <textarea id="q-note" className="field min-h-20" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)}
          placeholder={accept ? "Třeba kdy se vám hodí začít." : "Třeba cena, termín, nebo jste vybrali jinou firmu."} />
      </div>
      {accept && (
        <p className="text-[13px] text-muted">
          Přijetím souhlasíte s cenou a rozsahem prací v nabídce. Nejde o podpis smlouvy o dílo. Uložíme vaše jméno a čas rozhodnutí; firmě i vám přijde potvrzení.
        </p>
      )}
      {error && <p role="alert" className="rounded-[10px] bg-warn-soft px-3 py-2 text-[14px] text-warn">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={accept ? "btn-primary min-h-12 px-5" : "btn-dark min-h-12 px-5"} disabled={pending}>
          {pending ? "Ukládám…" : accept ? "Potvrdit přijetí" : "Potvrdit odmítnutí"}
        </button>
        <button type="button" className="btn-ghost min-h-12 px-4" disabled={pending} onClick={() => { setMode(null); setError(null); }}>Zpět</button>
      </div>
    </form>
  );
}
