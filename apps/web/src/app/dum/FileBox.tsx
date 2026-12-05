"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { addFile } from "./actions";

const EXT: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Nahrání přílohy (PDF nebo fotka, do 10 MB) k opravě nebo revizi. */
export function FileUpload({ svj, repair, revision, entry, label = "Přidat přílohu" }: { svj: string; repair?: string; revision?: string; entry?: string; label?: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const upload = async (files: FileList | null) => {
    setError(null);
    const file = files?.[0];
    if (!file) return;
    const ext = EXT[file.type];
    if (!ext) { setError("Nahrát jde PDF nebo fotku (JPG, PNG, WebP)."); return; }
    if (file.size > 10 * 1024 * 1024) { setError("Soubor je větší než 10 MB."); return; }
    setBusy(true);
    const rnd = Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => x.toString(16).padStart(2, "0")).join("");
    const path = `${svj}/${rnd}.${ext}`;
    const { error: e } = await createClient().storage.from("svj-files").upload(path, file, { contentType: file.type, upsert: false });
    if (e) { setBusy(false); setError("Soubor se nepodařilo nahrát."); return; }
    const r = await addFile({ path, name: file.name, size: file.size, repair, revision, entry });
    setBusy(false);
    if (r.error) setError(r.error); else router.refresh();
    if (input.current) input.current.value = "";
  };
  return (
    <div>
      <button type="button" className="btn-ghost h-10 text-[14px]" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Nahrávám…" : label}</button>
      <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label={label}
        data-testid={repair ? "oprava-priloha" : entry ? "naklad-priloha" : "revize-priloha"} onChange={(e) => upload(e.target.files)} />
      {error && <p className="mt-1 text-[13px] font-medium text-warn" role="alert">{error}</p>}
    </div>
  );
}
