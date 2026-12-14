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
  const [mode, setMode] = useState<"accepted" | "rejected" | "question" | null>(null);
  const [asked, setAsked] = useState(false);
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(""); // prázdné = potvrzení na e-mail, kam přišla nabídka
  const [note, setNote] = useState("");
  const [topic, setTopic] = useState<"realizace" | "cena" | "rozsah" | "jine">("realizace");
  const [question, setQuestion] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mode) return;
    setError(null);
    if (mode === "question") return void ask();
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

  const ask = () => {
    if (question.trim().length < 5) { setError("Napište prosím svůj dotaz."); return; }
    if (email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setError("Zkontrolujte e-mail, nebo ho nechte prázdný."); return; }
    start(async () => {
      const { error: err } = await createClient().rpc("ask_quote", {
        p_token: token, p_topic: topic, p_question: question.trim(), p_name: name.trim() || null,
        p_email: email.trim() || null, p_phone: phone.trim() || null,
      });
      if (err) {
        const m = err.message;
        setError(m.includes("vypršela") ? "Platnost nabídky vypršela." : m.includes("novější") ? "Firma mezitím poslala novější verzi nabídky." :
          m.includes("telefon") ? "Zkontrolujte telefon." : m.includes("hodně dotazů") ? "Dnes už jste poslali hodně dotazů – počkejte prosím na odpověď firmy." :
          "Dotaz se nepodařilo odeslat. Zkuste to prosím znovu.");
        return;
      }
      setAsked(true); setMode(null); setQuestion("");
    });
  };

  if (!mode) {
    return (
      <div className="space-y-3">
        {asked && (
          <p role="status" className="rounded-[10px] bg-ok-soft px-3 py-2 text-[14px] font-semibold text-ok" data-testid="dotaz-odeslan">
            Dotaz jsme poslali firmě. Odpoví vám e-mailem{phone.trim() ? " nebo zavolá" : ""}. Nabídku můžete přijmout nebo odmítnout i později.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary min-h-12 px-5" onClick={() => setMode("accepted")}>Přijmout nabídku</button>
          <button type="button" className="btn-ghost min-h-12 px-5" onClick={() => { setMode("question"); setError(null); }} data-testid="dotaz-otevrit">Mám dotaz</button>
          <button type="button" className="btn-ghost min-h-12 px-5" onClick={() => setMode("rejected")}>Odmítnout</button>
        </div>
      </div>
    );
  }

  if (mode === "question") {
    return (
      <form onSubmit={submit} className="space-y-3 rounded-[10px] bg-paper p-3 ring-1 ring-line sm:p-4" data-testid="dotaz-form">
        <p className="font-semibold">Dotaz k nabídce</p>
        <p className="text-[14px] text-muted">Zeptejte se firmy na cokoli k nabídce. Odpověď vám přijde e-mailem; když je potřeba něco změnit, firma vám pošle upravenou nabídku.</p>
        <div>
          <label className="label" htmlFor="q-topic">Čeho se dotaz týká</label>
          <select id="q-topic" className="field" value={topic} onChange={(e) => setTopic(e.target.value as typeof topic)}>
            <option value="realizace">Termín a průběh realizace</option>
            <option value="cena">Cena a platba</option>
            <option value="rozsah">Rozsah prací a materiál</option>
            <option value="jine">Jiný dotaz</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="q-question">Váš dotaz</label>
          <textarea id="q-question" className="field min-h-28" maxLength={2000} value={question} onChange={(e) => setQuestion(e.target.value)} required
            placeholder="Např. kdy můžete začít, jak dlouho práce potrvá, jestli jde použít jiný materiál, nebo zda je možná platba na splátky." />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="q-name">Jméno (nepovinné)</label>
            <input id="q-name" className="field" autoComplete="name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="q-email">Jiný e-mail pro odpověď (nepovinné)</label>
            <input id="q-email" type="email" inputMode="email" autoComplete="email" className="field" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
            <EmailTypoHint inputId="q-email" />
          </div>
          <div>
            <label className="label" htmlFor="q-phone">Telefon (nepovinné)</label>
            <input id="q-phone" type="tel" inputMode="tel" autoComplete="tel" className="field" maxLength={40} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>
        <p className="text-[12px] text-muted">Bez jiného e-mailu odpoví firma na adresu, kam vám přišla nabídka.</p>
        {error && <p role="alert" className="rounded-[10px] bg-warn-soft px-3 py-2 text-[14px] text-warn">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary min-h-12 px-5" disabled={pending} data-testid="dotaz-odeslat">{pending ? "Posílám…" : "Odeslat dotaz"}</button>
          <button type="button" className="btn-ghost min-h-12 px-4" disabled={pending} onClick={() => { setMode(null); setError(null); }}>Zpět</button>
        </div>
      </form>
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
