"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { INQUIRY_CATEGORIES } from "@/lib/inquiries";

/**
 * Poptávka dodavatelům z opravy: běžná poptávka iRemeslo (potvrzení e-mailem, upozornění řemeslníkům z oboru a kraje).
 * Odesílá se z prohlížeče, aby limity proti spamu platily pro adresu člena výboru.
 */
export function RepairInquiry({ repair, title, description, street, city, zip, email, name }: {
  repair: string; title: string; description: string; street: string; city: string; zip: string; email: string; name: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? "").trim();
    setSending(true);
    const { error: err } = await createClient().rpc("svj_repair_inquiry", {
      p_repair: repair,
      p: {
        category: v("category"), title: v("title"), description: v("description"), street: v("street"), city: v("city"), zip: v("zip"),
        term: "flexible", budget_kind: "range", budget_min: v("budget_min"), budget_max: v("budget_max"),
        contact_name: v("contact_name"), contact_phone: v("contact_phone"), contact_email: v("contact_email"),
      },
    });
    setSending(false);
    if (err) {
      setError(/[ěščřžýáíéůú]/i.test(err.message) && !/violates/.test(err.message) ? err.message.charAt(0).toUpperCase() + err.message.slice(1) + "."
        : "Poptávku se nepodařilo odeslat – zkontrolujte, že popis má aspoň 20 znaků a telefon 9 číslic.");
      return;
    }
    router.refresh();
  };
  return (
    <form onSubmit={submit} className="space-y-3" data-testid="oprava-poptavka">
      <p className="text-[14px] text-muted">Poptávku pošleme řemeslníkům a firmám z oboru a kraje (jen s IČO ověřeným v ARES). Nabídky uvidíte tady u opravy. Zdarma.</p>
      <label className="block"><span className="label">Obor</span>
        <select name="category" className="field" defaultValue="zednicke" required>
          {INQUIRY_CATEGORIES.filter(([k]) => k !== "prumysl").map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></label>
      <label className="block"><span className="label">Název poptávky</span><input name="title" defaultValue={title.slice(0, 120)} required minLength={5} maxLength={120} className="field" /></label>
      <label className="block"><span className="label">Popis práce (aspoň 20 znaků)</span>
        <textarea name="description" defaultValue={description} required minLength={20} maxLength={3000} rows={4} className="field min-h-24 py-2" /></label>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_7rem]">
        <label className="block"><span className="label">Ulice</span><input name="street" defaultValue={street} maxLength={200} className="field" /></label>
        <label className="block"><span className="label">Obec</span><input name="city" defaultValue={city} required className="field" /></label>
        <label className="block"><span className="label">PSČ</span><input name="zip" defaultValue={zip} required pattern="\d{3} ?\d{2}" className="field" /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="label">Rozpočet od (Kč)</span><input name="budget_min" required inputMode="numeric" className="field" placeholder="10 000" /></label>
        <label className="block"><span className="label">Rozpočet do (Kč)</span><input name="budget_max" required inputMode="numeric" className="field" placeholder="30 000" /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block"><span className="label">Kontaktní osoba</span><input name="contact_name" defaultValue={name} required minLength={2} className="field" /></label>
        <label className="block"><span className="label">Telefon</span><input name="contact_phone" type="tel" required className="field" /></label>
        <label className="block"><span className="label">E-mail</span><input name="contact_email" type="email" defaultValue={email} required className="field" /></label>
      </div>
      <button className="btn-primary" disabled={sending}>{sending ? "Odesílám…" : "Poptat dodavatele"}</button>
      {error && <p className="text-[14px] font-medium text-warn" role="alert">{error}</p>}
    </form>
  );
}
