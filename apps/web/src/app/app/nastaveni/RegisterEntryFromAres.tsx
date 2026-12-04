"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { fillRegisterEntryFromAres } from "./register-action";

/** Tlačítko u upozornění „chybí zápis v rejstříku“: doplní ho z ARES a obnoví stránku. */
export function RegisterEntryFromAres({ canEdit }: { canEdit: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (!canEdit) return <span className="text-muted"> Doplnit ho může majitel firmy.</span>;
  return (
    <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
      <button type="button" className="btn-dark min-h-10" disabled={pending} onClick={() => start(async () => {
        const res = await fillRegisterEntryFromAres();
        setMsg(res.ok ? { ok: true, text: `Doplněno: ${res.value}` } : { ok: false, text: res.error });
        if (res.ok) router.refresh();
      })}>
        {pending ? "Hledám v ARES…" : "Doplnit z ARES"}
      </button>
      {msg && <span className={`text-[13px] ${msg.ok ? "text-ok" : "text-warn"}`} role="status">{msg.text}</span>}
    </span>
  );
}
