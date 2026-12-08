"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { markImportedInvoices, rereadImportedInvoices } from "./import/actions";
import { markPaid } from "../doklady/actions";
import { plural } from "@/lib/svj-labels";

const BULK_FORM = "prevzate-stav"; // stejné id používá page.tsx u zaškrtávacích políček

/**
 * Hromadná změna stavu platby převzatých faktur. Zaškrtávací políčka jsou v řádcích seznamu
 * (atribut form="prevzate-stav"). Nahoře je jen tenká lišta (vybrat vše, doplnit z PDF);
 * tlačítka se ukážou až po zaškrtnutí faktury, jako pevná lišta u spodního okraje obrazovky.
 */
export function ImportedBulkBar({ count }: { count: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [reading, startRead] = useTransition();
  const [selected, setSelected] = useState(0);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const boxes = () => Array.from(document.querySelectorAll<HTMLInputElement>(`input[form="${BULK_FORM}"][name="ids"]`));
  const recount = () => setSelected(boxes().filter((b) => b.checked).length);
  const setAll = (checked: boolean) => { boxes().forEach((b) => { b.checked = checked; }); recount(); };

  useEffect(() => {
    const onChange = (e: Event) => {
      const t = e.target as HTMLElement | null;
      if (t?.getAttribute?.("form") === BULK_FORM) setSelected(boxes().filter((b) => b.checked).length);
    };
    document.addEventListener("change", onChange);
    return () => document.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!msg?.ok) return;
    const t = setTimeout(() => setMsg(null), 8000);
    return () => clearTimeout(t);
  }, [msg]);

  return (
    <div data-testid="prevzate-hromadne">
      <div className="flex flex-wrap items-center justify-between gap-x-4 px-1">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-[14px] font-medium text-muted hover:text-ink sm:min-h-9">
          <input type="checkbox" className="size-5 accent-[#1c1917]" checked={selected > 0 && selected === count}
            onChange={(e) => setAll(e.target.checked)} />
          Vybrat vše převzaté <span className="num opacity-70">({count})</span>
        </label>
        <button type="button" data-testid="prevzate-precist" disabled={reading}
          title="Znovu přečte uložená PDF a doplní variabilní symbol, DUZP, základ a DPH"
          className="inline-flex min-h-11 items-center text-[14px] font-medium text-muted underline-offset-4 hover:text-ink hover:underline disabled:opacity-60 sm:min-h-9"
          onClick={() => startRead(async () => {
            setMsg(null);
            const r = await rereadImportedInvoices();
            setMsg(r.ok
              ? { ok: true, text: `Přečteno ${r.read} PDF, doplněno ${r.updated} faktur${r.paid ? `, ${r.paid} označeno jako uhrazené podle dokladu` : ""}.` }
              : { ok: false, text: r.error });
            router.refresh();
          })}>
          {reading ? "Čtu PDF…" : "Doplnit údaje z PDF"}
        </button>
      </div>

      {msg && <p role="status" className={`mx-1 text-[13px] font-medium ${msg.ok ? "text-ok" : "text-warn"}`}>{msg.text}</p>}

      {/* Pevná lišta akcí – jen když je něco vybráno. Formulář existuje vždy, políčka v řádcích na něj odkazují. */}
      <form id={BULK_FORM} hidden={selected === 0} aria-label="Hromadná změna stavu platby"
        className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-3xl rounded-2xl bg-ink px-4 py-3 text-white shadow-[0_12px_32px_rgba(0,0,0,0.28)] sm:bottom-5"
        action={(fd) => start(async () => {
          setMsg(null);
          const r = await markImportedInvoices(fd);
          setMsg(r.ok ? { ok: true, text: `Změněno ${r.changed} ${plural(r.changed, "faktura", "faktury", "faktur")}.` } : { ok: false, text: r.error });
          if (r.ok) { setAll(false); router.refresh(); }
        })}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-3 whitespace-nowrap">
            <p className="text-[14px] font-semibold"><span className="num">{selected}</span> {plural(selected, "vybraná", "vybrané", "vybraných")}</p>
            <button type="button" className="min-h-9 text-[13px] text-white/70 underline-offset-4 hover:text-white hover:underline" onClick={() => setAll(false)}>Zrušit</button>
            <select name="when" aria-label="Datum úhrady" className="ml-auto min-w-0 rounded-lg border border-white/20 bg-white/10 px-2 py-1.5 text-[13px] text-white [&>option]:text-ink">
              <option value="due">uhrazeno k splatnosti</option>
              <option value="today">uhrazeno dnes</option>
            </select>
          </div>
          <div className="grid w-full grid-cols-3 gap-2 whitespace-nowrap sm:flex sm:w-auto">
            <button name="status" value="paid" disabled={pending} className="min-h-11 rounded-xl bg-accent px-3 text-[14px] font-bold text-ink hover:brightness-105 disabled:opacity-60 sm:min-h-10">Zaplaceno</button>
            <button name="status" value="unpaid" disabled={pending} className="min-h-11 rounded-xl bg-white/10 px-2 text-[13px] font-semibold hover:bg-white/20 disabled:opacity-60 sm:min-h-10 sm:px-3">Čeká na platbu</button>
            <button name="status" value="unknown" disabled={pending} className="min-h-11 rounded-xl bg-white/10 px-2 text-[13px] font-semibold hover:bg-white/20 disabled:opacity-60 sm:min-h-10 sm:px-3">Neověřeno</button>
          </div>
        </div>
      </form>
      {selected > 0 && <div aria-hidden className="h-36 sm:h-24" />}
    </div>
  );
}

/**
 * Rychlé „Zaplaceno“ v řádku faktury: rozbalí datum úhrady (předvyplněno dnes) a potvrdí.
 * Vlastní faktura → platba převodem (jako na detailu dokladu), převzatá → stav zaplaceno.
 */
export function QuickPaid({ id, number, imported, today }: { id: string; number: string; imported: boolean; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!open) {
    return (
      <button type="button" className="rounded-full border border-line bg-white px-3 py-1 text-[13px] font-semibold hover:bg-paper min-h-11 sm:min-h-0"
        onClick={() => setOpen(true)} aria-label={`Označit fakturu ${number} jako zaplacenou`}>Zaplaceno</button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2" data-testid="rychle-zaplaceno">
      <input type="date" className="rounded-lg border border-line bg-white px-2 py-1 text-[14px]" value={date} max={today}
        onChange={(e) => setDate(e.target.value)} aria-label="Datum úhrady" />
      <button type="button" className="btn-dark min-h-11 px-3 py-1 sm:min-h-0" disabled={pending || !date}
        onClick={() => start(async () => {
          setError(null);
          let res: { ok: boolean; error?: string };
          if (imported) {
            const fd = new FormData();
            fd.append("ids", id); fd.append("status", "paid"); fd.append("date", date);
            res = await markImportedInvoices(fd);
          } else {
            res = await markPaid(id, date, "bank");
          }
          if (!res.ok) { setError(res.error ?? "Nepodařilo se uložit."); return; }
          setOpen(false);
          router.refresh();
        })}>{pending ? "Ukládám…" : "Potvrdit"}</button>
      <button type="button" className="text-[13px] text-muted underline" onClick={() => setOpen(false)}>Zrušit</button>
      {error && <span role="alert" className="w-full text-[13px] text-warn">{error}</span>}
    </span>
  );
}
