"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { issueDdpp, markPaid, unmarkPaid } from "../actions";

const METHODS = [["bank", "Převodem"], ["cash", "Hotově"], ["card", "Kartou"], ["other", "Jinak"]] as const;

export function MarkPaidForm({ documentId, today, amount, ddppHint, eetOn = false }: { documentId: string; today: string; amount: string; ddppHint: boolean; eetOn?: boolean }) {
  const router = useRouter();
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState("bank");
  // Hotově a kartou = typicky při osobním kontaktu → evidovaná tržba; převod jen když proběhl na místě (QR).
  const [eet, setEet] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label className="label" htmlFor="paid-on">Zaplaceno dne</label>
          <input id="paid-on" type="date" className="field w-44" max={today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="paid-how">Jak</label>
          <select id="paid-how" className="field w-36" value={method} onChange={(e) => { setMethod(e.target.value); setEet(e.target.value === "cash" || e.target.value === "card"); }}>
            {METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <button type="button" className="btn-dark" disabled={pending} onClick={() => {
          setError(null);
          start(async () => {
            const res = await markPaid(documentId, paidOn, method, eetOn && eet);
            if (!res.ok) setError(res.error);
            router.refresh();
          });
        }}>
          {pending ? "Ukládám…" : `Zaplaceno ${amount}`}
        </button>
      </div>
      {eetOn && (
        <label className="flex items-start gap-2 text-[14px]">
          <input type="checkbox" className="mt-0.5 h-5 w-5" name="eet" checked={eet} onChange={(e) => setEet(e.target.checked)} />
          <span>Platba při osobním kontaktu – zaevidovat v EET <span className="text-muted">(hotově, kartou nebo QR platbou na místě)</span></span>
        </label>
      )}
      {ddppHint && <p className="text-[13px] text-muted">Po označení se automaticky vystaví daňový doklad k přijaté platbě.</p>}
      {error && <p className="text-[13px] font-medium text-warn" role="alert">{error}</p>}
    </div>
  );
}

export function IssueDdppButton({ advanceId }: { advanceId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className="btn-dark" disabled={pending} onClick={() => {
        setError(null);
        start(async () => {
          const res = await issueDdpp(advanceId);
          if (!res.ok) return setError(res.error);
          router.push(`/app/doklady/${res.id}`);
        });
      }}>
        {pending ? "Vystavuji…" : "Vystavit daňový doklad k platbě"}
      </button>
      {error && <p className="text-[13px] font-medium text-warn" role="alert">{error}</p>}
    </div>
  );
}

/** Zaplaceno omylem → zpět na „čeká na platbu“. */
export function UnmarkPaidButton({ documentId, number }: { documentId: string; number: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3 pt-1">
      <button type="button" className="btn-ghost min-h-11 sm:min-h-9 px-3 text-[14px]" disabled={pending} onClick={() => {
        if (!window.confirm(`Zrušit zaplacení dokladu ${number}? Zapsaná platba se odebere a doklad bude znovu čekat na platbu.`)) return;
        setError(null);
        start(async () => {
          const res = await unmarkPaid(documentId);
          if (!res.ok) return setError(res.error);
          router.refresh();
        });
      }}>
        {pending ? "Ruším…" : "Zrušit zaplacení"}
      </button>
      {error && <p className="text-[13px] font-medium text-warn" role="alert">{error}</p>}
    </div>
  );
}
