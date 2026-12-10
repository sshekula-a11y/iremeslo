"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { randomFileName, shrinkPhoto } from "@/lib/inquiry-photos";
import { Icon } from "@/components/Icon";

export type ChatPhotoKind = "photo_before" | "photo_after" | "photo_doc";
export interface ChatItem {
  id: string;
  kind: "text" | "work" | "photo";
  body: string | null;
  createdAt: string;
  mine: boolean;
  author: string;
  photo: { url: string; kind: ChatPhotoKind } | null;
}

const PHOTO_LABEL: Record<ChatPhotoKind, string> = { photo_before: "Fotka před", photo_after: "Fotka po", photo_doc: "Dokumentace" };
const MAX_LEN = 4000;

function when(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("cs-CZ", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Prague" });
}

/**
 * Komunikátor u zakázky: správce firmy ↔ přiřazení pracovníci. Zpráva (kdy, kde, co), popis odvedené práce
 * a fotky před / po / dokumentace přímo z fotoaparátu. Nové zprávy se načítají samy každých 20 sekund.
 */
export function JobChat({ companyId, jobId, messages, placeholder }: {
  companyId: string; jobId: string; messages: ChatItem[]; placeholder: string;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [work, setWork] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const inputs = { photo_before: useRef<HTMLInputElement>(null), photo_after: useRef<HTMLInputElement>(null), photo_doc: useRef<HTMLInputElement>(null) };
  const end = useRef<HTMLDivElement>(null);

  // Nové zprávy: obnovit, když je stránka vidět
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 20000);
    const onVis = () => { if (document.visibilityState === "visible") router.refresh(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [router]);

  const count = messages.length;
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [count]);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setError(null);
    setBusy("Odesílám…");
    const supabase = createClient();
    const { error: e } = await supabase.from("job_messages").insert({ company_id: companyId, job_id: jobId, kind: work ? "work" : "text", body: body.slice(0, MAX_LEN) });
    setBusy(null);
    if (e) { setError("Zprávu se nepodařilo odeslat. Zkontrolujte připojení a zkuste to znovu."); return; }
    setText("");
    setWork(false);
    start(() => router.refresh());
  };

  const upload = async (files: FileList | null, kind: ChatPhotoKind) => {
    if (!files || files.length === 0) return;
    // Seznam souborů zkopírovat hned: vstup se po výběru vyprázdní (FileList je živý) a čekání na přihlášení by ho ztratilo.
    const list = Array.from(files).slice(0, 10);
    setError(null);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setError("Přihlaste se prosím znovu."); return; }
    let failed = 0;
    for (const [i, file] of list.entries()) {
      setBusy(`Nahrávám fotku ${i + 1} z ${list.length}…`);
      try {
        const blob = await shrinkPhoto(file);
        const path = `${companyId}/jobs/${jobId}/${randomFileName()}`;
        const up = await supabase.storage.from("files").upload(path, blob, { contentType: "image/jpeg", upsert: false });
        if (up.error) throw up.error;
        const att = await supabase.from("attachments").insert({ company_id: companyId, job_id: jobId, kind, path, mime: "image/jpeg", size_bytes: blob.size, created_by: user.id })
          .select("id").single();
        if (att.error) { await supabase.storage.from("files").remove([path]); throw att.error; }
        const caption = i === 0 && text.trim() ? text.trim().slice(0, MAX_LEN) : null;
        const msg = await supabase.from("job_messages").insert({ company_id: companyId, job_id: jobId, kind: "photo", attachment_id: att.data.id, body: caption });
        if (msg.error) throw msg.error;
        if (caption) setText("");
      } catch {
        failed++;
      }
    }
    setBusy(null);
    if (failed) setError(failed === list.length ? "Fotky se nepodařilo poslat. Zkontrolujte připojení a zkuste to znovu." : `${failed} z ${list.length} fotek se nepodařilo poslat.`);
    start(() => router.refresh());
  };

  return (
    <div className="space-y-3" data-testid="komunikator">
      {messages.length === 0 ? (
        <p className="text-[14px] text-muted">{placeholder}</p>
      ) : (
        <ol className="max-h-[60vh] space-y-2 overflow-y-auto pr-1" aria-label="Zprávy" data-testid="zpravy">
          {messages.map((m) => (
            <li key={m.id} className={`flex ${m.mine ? "justify-end" : "justify-start"}`} data-testid="zprava">
              <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-[15px] ${m.mine ? "bg-ink text-white" : "bg-paper ring-1 ring-line"}`}>
                <p className={`mb-0.5 text-[12px] ${m.mine ? "text-white/70" : "text-muted"}`}>
                  {m.mine ? "Vy" : m.author} · {when(m.createdAt)}
                  {m.kind === "work" && <span className="ml-1.5 rounded-md bg-accent px-1.5 py-0.5 text-[11px] font-semibold text-ink">Popis práce</span>}
                  {m.photo && <span className="ml-1.5 rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-ink">{PHOTO_LABEL[m.photo.kind]}</span>}
                </p>
                {m.photo && (
                  <a href={m.photo.url} target="_blank" rel="noopener" className="mt-1 block" aria-label={`${PHOTO_LABEL[m.photo.kind]} – otevřít ve velkém`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.photo.url} alt="" loading="lazy" className="max-h-64 rounded-xl object-cover" />
                  </a>
                )}
                {m.body && <p className="whitespace-pre-line break-words">{m.body}</p>}
              </div>
            </li>
          ))}
          <div ref={end} />
        </ol>
      )}

      {error && <p className="rounded-xl bg-warn-soft px-3 py-2 text-[14px] text-warn" role="alert">{error}</p>}

      <div className="space-y-2 rounded-2xl border border-line bg-white p-2">
        <label htmlFor={`chat-${jobId}`} className="sr-only">Zpráva</label>
        <textarea id={`chat-${jobId}`} className="field min-h-20 w-full resize-y text-[15px]" maxLength={MAX_LEN} value={text}
          placeholder={work ? "Co jste dnes udělali, co zbývá, co chybí…" : "Napište zprávu – kdy, kde, co je potřeba…"}
          onChange={(e) => setText(e.target.value)} data-testid="zprava-text" />
        <div className="flex flex-wrap items-center gap-2">
          <label className="mr-auto inline-flex min-h-11 items-center gap-2 text-[14px]">
            <input type="checkbox" className="size-5" checked={work} onChange={(e) => setWork(e.target.checked)} data-testid="zprava-popis-prace" />
            Popis práce
          </label>
          <button type="button" className="btn-primary min-h-11 gap-2" disabled={!!busy || pending || !text.trim()} onClick={() => void send()} data-testid="zprava-odeslat">
            <Icon name="send" className="size-5" /> Odeslat
          </button>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-line pt-2">
          {(Object.keys(PHOTO_LABEL) as ChatPhotoKind[]).map((k) => (
            <span key={k}>
              <input ref={inputs[k]} type="file" accept="image/*" capture="environment" multiple className="sr-only" tabIndex={-1} aria-hidden="true"
                data-testid={`zprava-foto-${k}`} onChange={(e) => { void upload(e.target.files, k); e.target.value = ""; }} />
              <button type="button" className="btn-ghost min-h-11 gap-2 px-3 text-[14px]" disabled={!!busy || pending} onClick={() => inputs[k].current?.click()}>
                <Icon name="camera" className="size-5" /> {PHOTO_LABEL[k]}
              </button>
            </span>
          ))}
        </div>
        {busy && <p className="text-[14px] text-muted" role="status">{busy}</p>}
      </div>
    </div>
  );
}
