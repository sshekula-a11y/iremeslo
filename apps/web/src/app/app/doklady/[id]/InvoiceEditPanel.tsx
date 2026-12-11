"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cancelInvoice, deleteInvoice } from "../actions";

/**
 * Správa nezaplacené faktury/zálohy:
 * - neplátce DPH (canEdit): upravit (vystaví se znovu se stejným číslem) nebo smazat,
 * - plátce DPH (lastOnly): smazat jen poslední fakturu v řadě (číslo se vrátí),
 * - kdokoli: stornovat – číslo zůstane v řadě, doklad se označí jako stornovaný.
 */
export function InvoiceEditPanel({ documentId, number, canEdit = false, canDelete = false, lastOnly = false, vatPayer = false, isAdvance = false }: {
  documentId: string; number: string; canEdit?: boolean; canDelete?: boolean; lastOnly?: boolean; vatPayer?: boolean; isAdvance?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const what = isAdvance ? "zálohu" : "fakturu";

  function run(kind: "edit" | "delete" | "cancel") {
    const msg = kind === "edit"
      ? `Faktura ${number} se otevře k úpravě: zmizí ze seznamu a v zakázce upravíte položky, odběratele či termín. Pak ji vystavte znovu – dostane stejné číslo ${number} a datum. Pokračovat?`
      : kind === "cancel"
        ? `Stornovat ${what} ${number}? Zůstane v seznamu dokladů jako stornovaná, číslo ${number} se už nepoužije a k zakázce můžete vystavit novou fakturu.`
        : lastOnly
          ? `Opravdu smazat fakturu ${number}? Číslo ${number} dostane další faktura. Mažte jen fakturu, kterou jste zákazníkovi neposlali a není v přiznání k DPH – jinak ji stornujte nebo vystavte opravný doklad. Zakázka zůstane.`
          : `Opravdu smazat fakturu ${number}? Zakázka zůstane a fakturu k ní můžete vystavit znovu.`;
    if (!window.confirm(msg)) return;
    setError(null);
    start(async () => {
      if (kind === "cancel") {
        const res = await cancelInvoice(documentId);
        if (!res.ok) return setError(res.error);
        return router.refresh();
      }
      const res = await deleteInvoice(documentId, kind === "edit");
      if (!res.ok) return setError(res.error);
      router.push(res.href);
    });
  }

  const hint = canEdit
    ? "Jako neplátce DPH můžete nezaplacenou fakturu upravit, smazat nebo stornovat. Pokud už ji zákazník dostal, pošlete mu pak opravenou."
    : lastOnly
      ? "Vystavili jste fakturu špatně? Poslední nezaplacenou fakturu v řadě můžete smazat – číslo se vrátí a dostane ho další faktura. Jinak ji stornujte: číslo zůstane v řadě jako stornované."
      : vatPayer && !isAdvance
        ? "Fakturu můžete stornovat – zůstane v řadě se svým číslem jako stornovaná. Pokud už je v přiznání k DPH, vystavte místo storna opravný doklad."
        : `Nezaplacenou ${what} můžete stornovat – zůstane v seznamu se svým číslem jako stornovaná.`;

  return (
    <section className="card space-y-2 p-4" aria-label="Úprava faktury" data-testid="sprava-faktury">
      <p className="text-[14px]">{hint}</p>
      <div className="flex flex-wrap items-center gap-2">
        {canEdit && <button type="button" className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px]" disabled={pending} onClick={() => run("edit")}>Upravit fakturu</button>}
        <button type="button" className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px]" disabled={pending} onClick={() => run("cancel")}>Stornovat {what}</button>
        {canDelete && <button type="button" className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px] text-warn" disabled={pending} onClick={() => run("delete")}>Smazat fakturu</button>}
        {pending && <span className="text-[13px] text-muted">Pracuji…</span>}
        {error && <p className="text-[13px] font-medium text-warn" role="alert">{error}</p>}
      </div>
    </section>
  );
}
