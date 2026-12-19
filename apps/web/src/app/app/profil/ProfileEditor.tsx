"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { prepareImage } from "../nastaveni/prepareImage";
import { PROFILE_BUCKET, profileImageUrl } from "@/lib/profile";
import { galleryChanged, saveProfile, setProfileLogo, setProfileCover, copyInvoiceLogo } from "./actions";

const MAX_GALLERY = 12;
const rand = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function ProfileEditor({ companyId, canEdit, initial, logo, cover = null, gallery, hasInvoiceLogo }: {
  companyId: string;
  canEdit: boolean;
  initial: { published: boolean; about: string; showPhone: boolean; showEmail: boolean };
  logo: string | null;
  cover?: string | null;
  gallery: string[];
  hasInvoiceLogo: boolean;
}) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const logoInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);

  const run = (fn: () => Promise<{ ok?: boolean; error?: string } | void>, done?: string) => {
    setError(null);
    setSaved(null);
    start(async () => {
      const res = await fn();
      if (res && res.error) return setError(res.error);
      if (done) setSaved(done);
      router.refresh();
    });
  };

  async function upload(file: File, prefix: "logo" | "g" | "cover"): Promise<string> {
    if (!file.type.startsWith("image/")) throw new Error("Vyberte obrázek nebo fotku.");
    const prepared = await prepareImage(file, { removeBackground: false });
    const name = `${companyId}/${prefix}-${rand()}.${prepared.ext}`;
    const { error: upErr } = await createClient().storage.from(PROFILE_BUCKET)
      .upload(name, prepared.blob, { contentType: prepared.ext === "png" ? "image/png" : "image/jpeg", upsert: false });
    if (upErr) throw new Error(prefix === "g" ? `Fotku se nepodařilo nahrát (nejvýš ${MAX_GALLERY} fotek).` : prefix === "cover" ? "Titulní fotku se nepodařilo nahrát." : "Logo se nepodařilo nahrát.");
    return name;
  }

  const onLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    run(async () => {
      try { return await setProfileLogo(await upload(f, "logo")); } catch (err) { return { error: (err as Error).message }; }
    }, "Logo je uložené.");
  };

  const onCover = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    run(async () => {
      try { return await setProfileCover(await upload(f, "cover")); } catch (err) { return { error: (err as Error).message }; }
    }, "Titulní fotka je uložená.");
  };

  const onGallery = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, Math.max(0, MAX_GALLERY - gallery.length));
    e.target.value = "";
    if (!files.length) return setError(`Galerie má nejvýš ${MAX_GALLERY} fotek.`);
    run(async () => {
      try {
        for (const f of files) await upload(f, "g");
      } catch (err) {
        await galleryChanged();
        return { error: (err as Error).message };
      }
      return galleryChanged();
    }, files.length === 1 ? "Fotka je v galerii." : `Fotky jsou v galerii (${files.length}).`);
  };

  const removePhoto = (name: string) => run(async () => {
    const { error: rmErr } = await createClient().storage.from(PROFILE_BUCKET).remove([name]);
    if (rmErr) return { error: "Fotku se nepodařilo smazat." };
    return galleryChanged();
  }, "Fotka je smazaná.");

  return (
    <div className="space-y-5">
      <section className="card space-y-4 p-4 sm:p-5" aria-labelledby="profil-zakladni">
        <h2 id="profil-zakladni" className="font-display text-[19px] font-bold">Profil a zveřejnění</h2>
        <label className="flex items-start gap-3 rounded-xl border border-line p-3">
          <input type="checkbox" className="mt-1 size-5 accent-accent" checked={form.published} disabled={!canEdit}
            onChange={(e) => setForm({ ...form, published: e.target.checked })} data-testid="profil-zverejnit" />
          <span>
            <span className="block font-semibold">Zveřejnit profil firmy na iRemeslo</span>
            <span className="block text-[14px] text-muted">Profil uvidí zákazníci a vyhledávače na adrese iremeslo.cz/firma/vaše-IČO. Kdykoli ho zase skryjete.</span>
          </span>
        </label>
        <div>
          <label className="label" htmlFor="profil-popis">O firmě</label>
          <textarea id="profil-popis" className="field min-h-32" maxLength={1500} disabled={!canEdit} value={form.about}
            placeholder="Co děláte, jak dlouho, kde působíte, čím se lišíte…"
            onChange={(e) => setForm({ ...form, about: e.target.value })} />
          <p className="mt-1 text-[13px] text-muted">{form.about.length} / 1500 znaků</p>
        </div>
        <fieldset className="space-y-2">
          <legend className="label">Kontakt na profilu</legend>
          <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-accent" checked={form.showPhone} disabled={!canEdit}
            onChange={(e) => setForm({ ...form, showPhone: e.target.checked })} />Ukázat telefon</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-accent" checked={form.showEmail} disabled={!canEdit}
            onChange={(e) => setForm({ ...form, showEmail: e.target.checked })} />Ukázat e-mail</label>
          <p className="text-[13px] text-muted">Telefon, e-mail a web se berou z <Link href="/app/nastaveni" className="underline">údajů firmy</Link>.</p>
        </fieldset>
        {canEdit && (
          <button type="button" className="btn-primary" disabled={busy} data-testid="profil-ulozit"
            onClick={() => run(() => saveProfile(form), form.published ? "Profil je uložený a zveřejněný." : "Profil je uložený (nezveřejněný).")}>
            {busy ? "Ukládám…" : "Uložit profil"}
          </button>
        )}
      </section>

      <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="profil-logo-nadpis">
        <h2 id="profil-logo-nadpis" className="font-display text-[19px] font-bold">Logo</h2>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex size-24 items-center justify-center rounded-xl bg-white ring-1 ring-line">
            {logo
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={profileImageUrl(logo)} alt="Logo firmy" className="max-h-20 max-w-20 object-contain" data-testid="profil-logo-nahled" />
              : <span className="text-[13px] text-muted">bez loga</span>}
          </div>
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp,image/heic" className="sr-only" aria-label="Logo – soubor" onChange={onLogo} data-testid="profil-logo-soubor" />
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => logoInput.current?.click()}>{logo ? "Změnit logo" : "Nahrát logo"}</button>
              {hasInvoiceLogo && <button type="button" className="btn-ghost" disabled={busy} onClick={() => run(() => copyInvoiceLogo(), "Logo z faktur je v profilu.")}>Převzít logo z faktur</button>}
              {logo && <button type="button" className="btn-ghost" disabled={busy} onClick={() => run(() => setProfileLogo(null), "Logo je odebrané.")}>Odebrat</button>}
            </div>
          )}
        </div>
      </section>

      <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="profil-titulni-nadpis">
        <h2 id="profil-titulni-nadpis" className="font-display text-[19px] font-bold">Titulní fotka <span className="text-[14px] font-normal text-muted">(nepovinná)</span></h2>
        <p className="text-[14px] text-muted">Široká fotka nahoře na profilu – třeba tým, auto s logem nebo povedená zakázka. Bez ní se profil ukáže jen s logem.</p>
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={profileImageUrl(cover)} alt="Titulní fotka" className="aspect-[4/1] w-full rounded-xl object-cover ring-1 ring-line" data-testid="profil-titulni-nahled" />
        )}
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <input ref={coverInput} type="file" accept="image/png,image/jpeg,image/webp,image/heic" className="sr-only" aria-label="Titulní fotka – soubor" onChange={onCover} data-testid="profil-titulni-soubor" />
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => coverInput.current?.click()}>{cover ? "Změnit titulní fotku" : "Nahrát titulní fotku"}</button>
            {cover && <button type="button" className="btn-ghost" disabled={busy} onClick={() => run(() => setProfileCover(null), "Titulní fotka je odebraná.")} data-testid="profil-titulni-odebrat">Odebrat</button>}
          </div>
        )}
      </section>

      <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="profil-galerie-nadpis">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="profil-galerie-nadpis" className="font-display text-[19px] font-bold">Fotogalerie prací</h2>
          <span className="text-[14px] text-muted" data-testid="profil-galerie-pocet">{gallery.length} / {MAX_GALLERY} fotek</span>
        </div>
        {gallery.length > 0 && (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {gallery.map((g, i) => (
              <li key={g} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={profileImageUrl(g)} alt={`Fotka ${i + 1}`} className="aspect-square w-full rounded-lg object-cover ring-1 ring-line" />
                {canEdit && (
                  <button type="button" disabled={busy} onClick={() => removePhoto(g)} aria-label={`Smazat fotku ${i + 1}`} data-testid="profil-foto-smazat"
                    className="absolute right-1 top-1 rounded-full bg-ink/80 px-2 py-0.5 text-[13px] font-bold text-white">✕</button>
                )}
              </li>
            ))}
          </ul>
        )}
        {canEdit && gallery.length < MAX_GALLERY && (
          <>
            <input ref={galleryInput} type="file" multiple accept="image/png,image/jpeg,image/webp,image/heic" className="sr-only" aria-label="Fotky do galerie" onChange={onGallery} data-testid="profil-galerie-soubor" />
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => galleryInput.current?.click()}>
              {busy ? "Nahrávám…" : "Přidat fotky"}
            </button>
            <p className="text-[13px] text-muted">Hotové práce, před a po, tým, technika. Fotky se před nahráním zmenší.</p>
          </>
        )}
      </section>

      <div aria-live="polite" className="sticky bottom-24 z-10 md:bottom-4">
        {saved && <p className="card px-4 py-3 font-semibold text-ok" data-testid="profil-ulozeno">{saved}</p>}
        {error && <p className="card px-4 py-3 font-semibold text-warn" role="alert">{error}</p>}
      </div>
    </div>
  );
}
