"use client";

import { useCallback, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { DefectPhotoPicker } from "@/app/dum/DefectPhotos";

/** Hlášení závady bez registrace – odesílá se přímo z prohlížeče (limity proti spamu platí pro adresu odesílatele). */
export function ReportForm({ token }: { token: string }) {
  const [folder, setFolder] = useState("");
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const onBusy = useCallback((b: boolean) => setBusy(b), []);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    const p = Object.fromEntries(["title", "description", "location", "name", "email", "phone", "website"].map((k) => [k, String(f.get(k) ?? "").trim()]));
    setSending(true);
    const { data, error: err } = await createClient().rpc("svj_report_defect", {
      p_token: token, p: { ...p, priority: f.get("havarie") ? "havarie" : "bezna", photos_folder: folder || null },
    });
    setSending(false);
    if (err) { setError(/[ěščřžýáíéůú]/i.test(err.message) ? err.message.charAt(0).toUpperCase() + err.message.slice(1) + "." : "Hlášení se nepodařilo odeslat. Zkuste to prosím znovu."); return; }
    setDone((data as { number: number }).number);
  };

  if (done !== null) {
    return (
      <div role="status" data-testid="zavada-odeslano">
        <h2 className="font-display text-[22px] font-extrabold">Děkujeme, závada č. {done} je nahlášená</h2>
        <p className="mt-2 text-muted">Výbor ji dostal e-mailem. Pokud jste zadali e-mail, dáme vám vědět, až bude vyřízená.</p>
        <button type="button" className="btn-dark mt-4" onClick={() => { setDone(null); setFolder(""); }}>Nahlásit další</button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-3" data-testid="zavada-form">
      <label className="block"><span className="label">Co se stalo?</span>
        <input name="title" required minLength={3} maxLength={120} className="field" placeholder="např. Nesvítí světlo ve 3. patře" /></label>
      <label className="block"><span className="label">Kde přesně? (nepovinné)</span>
        <input name="location" maxLength={120} className="field" placeholder="např. schodiště u výtahu, sklep" /></label>
      <label className="block"><span className="label">Popis (nepovinné)</span>
        <textarea name="description" maxLength={4000} rows={3} className="field min-h-24 py-2" placeholder="Od kdy, jak se projevuje…" /></label>
      <DefectPhotoPicker folder={folder} onFolder={setFolder} onBusy={onBusy} />
      <label className="flex items-start gap-2 rounded-xl bg-[#fdecea] p-3 text-[14px]">
        <input type="checkbox" name="havarie" className="mt-0.5 size-5" />
        <span><strong>Havárie</strong> – teče voda, uniká plyn, jiskří elektřina, nejde zamknout vchod. <span className="text-muted">Volejte i pohotovost.</span></span>
      </label>
      <fieldset className="grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
        <label className="block sm:col-span-2"><span className="label">Vaše jméno (a číslo bytu)</span>
          <input name="name" required minLength={2} maxLength={120} className="field" autoComplete="name" placeholder="Jana Nováková, byt 12" /></label>
        <label className="block"><span className="label">E-mail</span>
          <input name="email" type="email" maxLength={254} className="field" autoComplete="email" /></label>
        <label className="block"><span className="label">Telefon</span>
          <input name="phone" type="tel" maxLength={30} className="field" autoComplete="tel" /></label>
        <p className="text-[12px] text-muted sm:col-span-2">Vyplňte e-mail nebo telefon, ať se vám výbor může ozvat.</p>
      </fieldset>
      <label className="sr-only" aria-hidden="true">Web<input name="website" tabIndex={-1} autoComplete="off" /></label>
      <button className="btn-primary w-full" disabled={sending || busy}>{busy ? "Nahrávám fotky…" : sending ? "Odesílám…" : "Nahlásit závadu"}</button>
      {error && <p className="text-[14px] font-medium text-warn" role="alert">{error}</p>}
    </form>
  );
}
