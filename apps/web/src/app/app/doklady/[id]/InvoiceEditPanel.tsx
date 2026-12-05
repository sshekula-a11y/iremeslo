"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteInvoice } from "../actions";

/** Neplátce DPH: nezaplacenou fakturu jde upravit (vystaví se znovu se stejným číslem) nebo smazat. */
export function InvoiceEditPanel({ documentId, number }: { documentId: string; number: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function run(reopen: boolean) {
    const msg = reopen
      ? `Faktura ${number} se otevře k úpravě: zmizí ze seznamu a v zakázce upravíte položky, odběratele či termín. Pak ji vystavte znovu – dostane stejné číslo ${number} a datum. Pokračovat?`
      : `Opravdu smazat fakturu ${number}? Zakázka zůstane a fakturu k ní můžete vystavit znovu.`;
    if (!window.confirm(msg)) return;
    setError(null);
    start(async () => {
      const res = await deleteInvoice(documentId, reopen);
      if (!res.ok) return setError(res.error);
      router.push(res.href);
    });
  }

  return (
    <section className="card space-y-2 p-4" aria-label="Úprava faktury">
      <p className="text-[14px]">Jako neplátce DPH můžete nezaplacenou fakturu ještě upravit nebo smazat. Pokud už ji zákazník dostal, pošlete mu pak opravenou.</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px]" disabled={pending} onClick={() => run(true)}>Upravit fakturu</button>
        <button type="button" className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px] text-warn" disabled={pending} onClick={() => run(false)}>Smazat fakturu</button>
        {pending && <span className="text-[13px] text-muted">Pracuji…</span>}
        {error && <p className="text-[13px] font-medium text-warn" role="alert">{error}</p>}
      </div>
    </section>
  );
}
