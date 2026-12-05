"use client";

import { useActionState } from "react";
import { resendEet, retryEet, stornoEet, type EetState } from "./actions";

function Msg({ s }: { s: EetState }) {
  if (s.error) return <p className="text-[12px] font-medium text-warn" role="alert">{s.error}</p>;
  if (s.ok) return <p className="text-[12px] font-medium text-ok" role="status">{s.message}</p>;
  return null;
}

export function EetRetryAll() {
  const [state, run, pending] = useActionState<EetState>(retryEet, {});
  return (
    <form action={run} className="flex flex-wrap items-center gap-3">
      <button className="btn-dark min-h-10" disabled={pending}>{pending ? "Odesílám…" : "Odeslat čekající tržby"}</button>
      <Msg s={state} />
    </form>
  );
}

export function EetRowActions({ id, canResend, canStorno }: { id: string; canResend: boolean; canStorno: boolean }) {
  const [rs, resend, resending] = useActionState<EetState, FormData>(resendEet, {});
  const [ss, storno, stornoing] = useActionState<EetState, FormData>(stornoEet, {});
  if (!canResend && !canStorno && !rs.ok && !ss.ok) return null;
  return (
    <div className="text-right">
      {canResend && (
        <form action={resend}><input type="hidden" name="id" value={id} />
          <button className="text-[13px] font-semibold text-accent-ink underline" disabled={resending}>{resending ? "Odesílám…" : "Odeslat znovu"}</button>
        </form>
      )}
      {canStorno && (
        <form action={storno} onSubmit={(e) => { if (!confirm("Stornovat tržbu? Do EET se pošle stejná částka se záporným znaménkem (vrácení peněz nebo oprava).")) e.preventDefault(); }}>
          <input type="hidden" name="id" value={id} />
          <button className="text-[13px] text-muted underline hover:text-warn" disabled={stornoing}>{stornoing ? "Stornuji…" : "Stornovat"}</button>
        </form>
      )}
      <Msg s={rs} /><Msg s={ss} />
    </div>
  );
}
