"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cancelQuoteLink, sendQuoteLink } from "./quote-action";
import { pushEvent } from "@/lib/consent";
import { EmailTypoHint } from "@/components/EmailTypoHint";

export interface QuoteStatus {
  version: number;
  link: { state: "active" | "canceled" | "expired" | "superseded"; sentTo: string | null; sent: string; expires: string; opened: string | null; newer: string | null } | null;
  decision: { decision: "accepted" | "rejected"; name: string; note: string | null; at: string } | null;
}

/** Nabídka: poslat zákazníkovi ke schválení a sledovat, jestli ji otevřel a jak rozhodl. */
export function QuotePanel({ documentId, docTitle, customerEmail, status, canceled }: {
  documentId: string; docTitle: string; customerEmail: string; status: QuoteStatus; canceled: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const d = status.decision;
  const l = status.link;

  return (
    <section className="card space-y-3 p-4" aria-labelledby="quote-approval">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="quote-approval" className="font-display text-[17px] font-bold">Schválení zákazníkem</h2>
        {status.version > 1 && <span className="rounded-full bg-paper px-2.5 py-1 text-[12px] font-semibold text-muted ring-1 ring-line">{status.version}. verze nabídky</span>}
      </div>

      {d ? (
        <div className={`rounded-[10px] p-3 ${d.decision === "accepted" ? "bg-ok-soft" : "bg-warn-soft"}`} role="status">
          <p className={`font-semibold ${d.decision === "accepted" ? "text-ok" : "text-warn"}`}>
            {d.decision === "accepted" ? "✓ Zákazník nabídku přijal" : "Zákazník nabídku odmítl"}
          </p>
          <p className="text-[14px]">{d.name} · {d.at}</p>
          {d.note && <p className="mt-1 whitespace-pre-line text-[14px]">„{d.note}“</p>}
          {d.decision === "accepted" && <p className="mt-2 text-[13px] text-muted">Přijetí nabídky je souhlas s cenou a rozsahem prací, ne podpis smlouvy. Smlouvu o dílo vystavíte v zakázce.</p>}
        </div>
      ) : canceled ? (
        <p className="text-[14px] text-muted">Stornovanou nabídku nejde poslat ke schválení.</p>
      ) : (
        <>
          {l?.state === "active" && !open && (
            <p className="text-[14px] text-muted">
              Odesláno {l.sent}{l.sentTo ? <> na <strong className="text-ink">{l.sentTo}</strong></> : " (odkaz)"}, platí do {l.expires}.
              {l.opened ? ` Zákazník ji otevřel ${l.opened}.` : " Zákazník ji zatím neotevřel."}{" "}
              <CancelLink documentId={documentId} />
            </p>
          )}
          {l?.state === "superseded" && <p className="text-[14px] text-muted">Odkaz nahradila novější verze{l.newer ? ` ${l.newer}` : ""}.</p>}
          {l?.state === "expired" && <p className="text-[14px] text-muted">Platnost odkazu vypršela {l.expires}. Můžete poslat nový.</p>}
          {!open ? (
            <>
              {!l && <p className="text-[14px] text-muted">Pošlete nabídku zákazníkovi. Otevře ji bez registrace a jedním kliknutím přijme, nebo odmítne – vám přijde e-mail a zakázka se sama přepne na „odsouhlaseno“.</p>}
              <button type="button" className="btn-primary" onClick={() => setOpen(true)}>{l?.state === "active" ? "Poslat znovu" : "Poslat zákazníkovi"}</button>
            </>
          ) : (
            <SendForm documentId={documentId} docTitle={docTitle} defaultEmail={customerEmail} hadLink={l?.state === "active"} onClose={() => { setOpen(false); router.refresh(); }} />
          )}
        </>
      )}
    </section>
  );
}

function CancelLink({ documentId }: { documentId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" className="font-semibold text-accent-ink underline" disabled={pending}
      onClick={() => start(async () => { await cancelQuoteLink(documentId); router.refresh(); })}>
      {pending ? "Ruším…" : "Zrušit odkaz"}
    </button>
  );
}

function SendForm({ documentId, docTitle, defaultEmail, hadLink, onClose }: { documentId: string; docTitle: string; defaultEmail: string; hadLink: boolean; onClose: () => void }) {
  const [email, setEmail] = useState(defaultEmail);
  const [url, setUrl] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [canShare] = useState(() => typeof navigator !== "undefined" && "share" in navigator);
  const [pending, start] = useTransition();
  const message = (u: string) => `Dobrý den, posílám ${docTitle}. Prohlédněte si ji a jedním kliknutím přijměte, nebo odmítněte: ${u}`;

  const send = (withEmail: boolean) => {
    setError(null); setInfo(null);
    start(async () => {
      const res = await sendQuoteLink(documentId, withEmail ? email : "");
      if (!res.ok) { setError(res.error); return; }
      pushEvent("quote_send", { send_channel: withEmail ? "email" : "link" });
      setUrl(res.link);
      setInfo(withEmail ? (res.emailed ? `Nabídku jsme poslali na ${email.trim()}.` : "E-mail se nepodařilo odeslat – pošlete odkaz jinak (SMS, WhatsApp).") : null);
    });
  };
  const copy = async () => {
    if (!url) return;
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setError("Odkaz se nepodařilo zkopírovat – označte ho a zkopírujte ručně."); }
  };
  const share = async () => {
    if (!url) return;
    try { await navigator.share({ title: docTitle, text: message(url) }); } catch { /* zrušeno */ }
  };

  return (
    <div className="space-y-3 rounded-[10px] bg-paper p-3 ring-1 ring-line">
      <div className="flex items-start justify-between gap-2">
        <p className="font-semibold">Poslat nabídku ke schválení</p>
        <button type="button" className="text-[14px] text-muted hover:text-ink" onClick={onClose}>Zavřít</button>
      </div>
      {!url ? (
        <>
          <p className="text-[14px] text-muted">
            Odkaz platí do konce platnosti nabídky. Na e-mail vám zákazník může rovnou odpovědět.
            {hadLink && " Dřívější odkaz tím přestane platit."}
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1 basis-56">
              <label className="label" htmlFor="quote-email">E-mail zákazníka</label>
              <input id="quote-email" type="email" inputMode="email" autoComplete="off" className="field" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="zakaznik@email.cz" />
          <EmailTypoHint inputId="quote-email" />
            </div>
            <button type="button" className="btn-primary" disabled={pending || !email.trim()} onClick={() => send(true)}>{pending ? "Posílám…" : "Poslat e-mailem"}</button>
          </div>
          <button type="button" className="text-[14px] font-semibold text-accent-ink hover:underline" disabled={pending} onClick={() => send(false)}>
            Jen vytvořit odkaz (pošlu ho SMS nebo WhatsAppem)
          </button>
        </>
      ) : (
        <>
          {info && <p role="status" className="text-[14px] font-semibold text-ok">{info}</p>}
          <div>
            <label className="label" htmlFor="quote-url">Odkaz na nabídku</label>
            <input id="quote-url" readOnly className="field num text-[13px]" value={url} onFocus={(e) => e.target.select()} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-dark min-h-10 px-3 text-[14px]" onClick={copy}>{copied ? "Zkopírováno ✓" : "Kopírovat odkaz"}</button>
            <a className="btn-ghost min-h-10 px-3 text-[14px]" href={`sms:?&body=${encodeURIComponent(message(url))}`}>Poslat SMS</a>
            <a className="btn-ghost min-h-10 px-3 text-[14px]" href={`https://wa.me/?text=${encodeURIComponent(message(url))}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
            {canShare && <button type="button" className="btn-ghost min-h-10 px-3 text-[14px]" onClick={share}>Sdílet…</button>}
          </div>
          <p className="text-[13px] text-muted">Odkaz si uložte teď – z bezpečnostních důvodů ho později znovu nezobrazíme (můžete ale poslat nový).</p>
        </>
      )}
      {error && <p role="alert" className="rounded-[10px] bg-warn-soft px-3 py-2 text-[14px] text-warn">{error}</p>}
    </div>
  );
}
