"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { markImportedInvoices, rereadImportedInvoices } from "./import/actions";

const BULK_FORM = "prevzate-stav"; // stejné id používá page.tsx u zaškrtávacích políček

/**
 * Hromadná změna stavu platby převzatých faktur. Zaškrtávací políčka jsou v řádcích seznamu
 * (atribut form="prevzate-stav"), tady je jen lišta s tlačítky.
 */
export function ImportedBulkBar({ count }: { count: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const boxes = () => Array.from(document.querySelectorAll<HTMLInputElement>(`input[form="${BULK_FORM}"][name="ids"]`));

  return (
    <form id={BULK_FORM} className="card flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3" data-testid="prevzate-hromadne"
      action={(fd) => start(async () => {
        setMsg(null);
        const r = await markImportedInvoices(fd);
        setMsg(r.ok ? { ok: true, text: `Změněno ${r.changed} faktur.` } : { ok: false, text: r.error });
        if (r.ok) { boxes().forEach((b) => { b.checked = false; }); router.refresh(); }
      })}>
      <label className="inline-flex min-h-11 items-center gap-2 text-[14px] font-medium sm:min-h-0">
        <input type="checkbox" className="size-4" onChange={(e) => boxes().forEach((b) => { b.checked = e.target.checked; })} />
        Vybrat všechny převzaté ({count})
      </label>
      <label className="inline-flex items-center gap-2 text-[14px] text-muted">
        Datum úhrady
        <select name="when" className="rounded-lg border border-line bg-white px-2 py-1.5 text-[14px] text-ink">
          <option value="due">k datu splatnosti</option>
          <option value="today">dnes</option>
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        <button name="status" value="paid" disabled={pending} className="btn-primary">Označit zaplacené</button>
        <button name="status" value="unpaid" disabled={pending} className="btn-ghost">Čeká na platbu</button>
        <button name="status" value="unknown" disabled={pending} className="btn-ghost">Neověřeno</button>
      </div>
      {msg && <p role="status" className={`w-full text-[13px] font-medium ${msg.ok ? "text-ok" : "text-warn"}`}>{msg.text}</p>}
    </form>
  );
}

/** Znovu přečte uložená PDF a doplní chybějící údaje (VS, DUZP, základ a DPH, uhrazeno). */
export function RereadButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn-ghost" disabled={pending} data-testid="prevzate-precist"
        onClick={() => start(async () => {
          setMsg(null);
          const r = await rereadImportedInvoices();
          setMsg(r.ok ? `Přečteno ${r.read} PDF, doplněno ${r.updated} faktur${r.paid ? `, ${r.paid} označeno jako uhrazené podle dokladu` : ""}.` : r.error);
          router.refresh();
        })}>
        {pending ? "Čtu PDF…" : "Doplnit údaje z PDF"}
      </button>
      {msg && <p role="status" className="text-[13px] text-muted">{msg}</p>}
    </div>
  );
}
