"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { randomFileName, shrinkPhoto } from "@/lib/inquiry-photos";
import { Icon } from "@/components/Icon";

export interface PhotoItem { id: string; kind: "photo_before" | "photo_after" | "photo_doc"; url: string; path: string; createdAt: string }

const MAX = 60;
const KIND = { photo_before: "Před", photo_after: "Po", photo_doc: "Dok." } as const;

/**
 * Fotky u zakázky přímo z fotoaparátu telefonu (stav před prací a po ní). Fotka se v telefonu zmenší
 * (a zmizí z ní poloha GPS) a uloží do soukromého úložiště firmy. Mazat smí majitel a kancelář.
 */
export function JobPhotos({ companyId, jobId, photos, canDelete }: { companyId: string; jobId: string; photos: PhotoItem[]; canDelete: boolean }) {
  const router = useRouter();
  const before = useRef<HTMLInputElement>(null);
  const after = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const upload = async (files: FileList | null, kind: PhotoItem["kind"]) => {
    if (!files || files.length === 0) return;
    setError(null);
    const list = Array.from(files).slice(0, Math.max(0, MAX - photos.length));
    if (list.length === 0) { setError(`U zakázky může být nejvýš ${MAX} fotek.`); return; }
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setError("Přihlaste se prosím znovu."); return; }
    let failed = 0;
    for (const [i, file] of list.entries()) {
      setBusy(`Nahrávám ${i + 1} z ${list.length}…`);
      try {
        const blob = await shrinkPhoto(file);
        const path = `${companyId}/jobs/${jobId}/${randomFileName()}`;
        const up = await supabase.storage.from("files").upload(path, blob, { contentType: "image/jpeg", upsert: false });
        if (up.error) throw up.error;
        const ins = await supabase.from("attachments").insert({ company_id: companyId, job_id: jobId, kind, path, mime: "image/jpeg", size_bytes: blob.size, created_by: user.id });
        if (ins.error) { await supabase.storage.from("files").remove([path]); throw ins.error; }
      } catch {
        failed++;
      }
    }
    setBusy(null);
    if (failed) setError(failed === list.length ? "Fotky se nepodařilo nahrát. Zkontrolujte připojení a zkuste to znovu." : `${failed} z ${list.length} fotek se nepodařilo nahrát.`);
    start(() => router.refresh());
  };

  const remove = (p: PhotoItem) => {
    if (!confirm("Smazat tuto fotku?")) return;
    start(async () => {
      const supabase = createClient();
      const { error: e } = await supabase.from("attachments").delete().eq("id", p.id);
      if (e) { setError("Fotku se nepodařilo smazat."); return; }
      await supabase.storage.from("files").remove([p.path]);
      router.refresh();
    });
  };

  const button = (kind: PhotoItem["kind"], ref: React.RefObject<HTMLInputElement | null>, label: string) => (
    <>
      <input ref={ref} type="file" accept="image/*" capture="environment" multiple className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={(e) => { void upload(e.target.files, kind); e.target.value = ""; }} />
      <button type="button" className="btn-ghost min-h-11 gap-2" disabled={!!busy || pending} onClick={() => ref.current?.click()}>
        <Icon name="camera" className="size-5" /> {label}
      </button>
    </>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {button("photo_before", before, "Fotka před")}
        {button("photo_after", after, "Fotka po")}
        {busy && <span className="text-[14px] text-muted" role="status">{busy}</span>}
      </div>
      {error && <p className="rounded-xl bg-warn-soft px-3 py-2 text-[14px] text-warn" role="alert">{error}</p>}
      {photos.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {photos.map((p) => (
            <li key={p.id} className="relative overflow-hidden rounded-xl border border-line bg-paper">
              <a href={p.url} target="_blank" rel="noopener" className="block aspect-square" aria-label={`Fotka ${KIND[p.kind].toLowerCase()} – otevřít ve velkém`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" loading="lazy" className="h-full w-full object-cover" />
              </a>
              <span className="pointer-events-none absolute left-1 top-1 rounded-md bg-ink/75 px-1.5 py-0.5 text-[11px] font-semibold text-white">{KIND[p.kind]}</span>
              {canDelete && (
                <button type="button" onClick={() => remove(p)} disabled={pending} aria-label="Smazat fotku"
                  className="absolute right-1 top-1 flex size-8 items-center justify-center rounded-full bg-white/90 text-[14px] text-warn shadow">✕</button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14px] text-muted">Zatím žádné fotky. Vyfoťte stav před prací a po ní – hodí se při předání i reklamaci.</p>
      )}
    </div>
  );
}
