"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setJobDone } from "../actions";

/** Ruční uzavření zakázky: „Hotovo“ → Dokončeno (vrácení obnoví předchozí stav). Vyfakturovaná / zaplacená zakázka se nemění. */
export function DoneButton({ jobId, status }: { jobId: string; status: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (status === "invoiced" || status === "paid") return null;
  const done = status === "done";
  const run = (v: boolean) => {
    // Bez souhlasu zákazníka jde o neobvyklý krok – ať se „Hotovo“ nezmáčkne omylem místo uložení.
    if (v && (status === "inquiry" || status === "quote_sent")
      && !window.confirm("Zákazník zatím nabídku neschválil. Opravdu označit zakázku jako hotovou (práce je dokončená)?")) return;
    setError(null);
    start(async () => {
      const r = await setJobDone(jobId, v);
      if (!r.ok) setError(r.error ?? "Stav se nepodařilo změnit.");
      router.refresh();
    });
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {done ? (
        <>
          <span className="inline-flex min-h-9 items-center rounded-full bg-ok-soft px-3 text-[14px] font-semibold text-ok" role="status">✓ Dokončeno</span>
          <button type="button" className="text-[14px] font-semibold text-muted hover:text-ink hover:underline" disabled={pending} onClick={() => run(false)}>
            {pending ? "Ukládám…" : "Vrátit mezi rozpracované"}
          </button>
        </>
      ) : (
        <button type="button" className="btn-dark min-h-10 px-4" disabled={pending} onClick={() => run(true)}>
          {pending ? "Ukládám…" : "✓ Hotovo"}
        </button>
      )}
      {error && <p role="alert" className="w-full text-[13px] font-medium text-warn">{error}</p>}
    </div>
  );
}
