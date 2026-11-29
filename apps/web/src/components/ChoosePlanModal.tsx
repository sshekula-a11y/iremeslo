"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PLANS, kc, withVat } from "@/lib/pricing";
import { orderPlan } from "@/app/app/predplatne/actions";

/**
 * Po skončení zkušební doby (nebo předplatného) se majiteli hned při otevření aplikace nabídne výběr balíčku.
 * Po výběru vznikne zálohová faktura s QR platbou (e-mailem jako PDF) a aplikace ji otevře.
 * Okno jde zavřít („Teď ne“) – data zůstávají k prohlížení; v této relaci prohlížeče se už neukáže.
 */
export function ChoosePlanModal({ ended }: { ended: "trial" | "paid" }) {
  const path = usePathname();
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  // Zavřené okno si pamatujeme v relaci prohlížeče; čte se až po vykreslení (server sessionStorage nezná).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { if (sessionStorage.getItem("iremeslo-plan-modal") === "0") setHidden(true); } catch { /* soukromé okno */ }
  }, []);
  const [interval, setInterval] = useState<"month" | "year">("month");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (hidden || path.startsWith("/app/predplatne")) return null;

  const close = () => { try { sessionStorage.setItem("iremeslo-plan-modal", "0"); } catch { /* nic */ } setHidden(true); };
  const choose = (plan: string) => {
    setError(null); setBusy(plan);
    start(async () => {
      const r = await orderPlan(plan, interval);
      setBusy(null);
      if (r.error) { setError(r.error); return; }
      close();
      router.push(r.orderId ? `/app/predplatne/faktura/${r.orderId}` : "/app/predplatne");
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 sm:items-center sm:p-4 print:hidden" role="dialog" aria-modal="true" aria-labelledby="vyber-balicku">
      <div className="max-h-[92dvh] w-full max-w-4xl overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="vyber-balicku" className="font-display text-[24px] font-extrabold">{ended === "trial" ? "Zkušební období skončilo" : "Předplatné skončilo"}</h2>
            <p className="text-[15px] text-muted">Vyberte balíček a pokračujte tam, kde jste skončili. Fakturu s QR platbou vám hned vystavíme a pošleme e-mailem.</p>
          </div>
          <button type="button" onClick={close} className="flex size-10 shrink-0 items-center justify-center rounded-full text-[20px] text-muted hover:bg-paper" aria-label="Zavřít">✕</button>
        </div>
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-paper p-1 text-[14px] font-semibold ring-1 ring-line sm:max-w-sm" role="radiogroup" aria-label="Období">
          {([["month", "Měsíčně"], ["year", "Ročně – 2 měsíce zdarma"]] as const).map(([k, l]) => (
            <label key={k} className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-2 text-center ${interval === k ? "bg-white shadow-sm" : "text-muted"}`}>
              <input type="radio" name="modal-interval" value={k} className="sr-only" checked={interval === k} onChange={() => setInterval(k)} />{l}
            </label>
          ))}
        </div>
        {error && <p className="mb-3 rounded-xl bg-warn-soft px-3 py-2.5 text-[14px] text-warn" role="alert">{error}</p>}
        <div className="grid gap-3 md:grid-cols-3">
          {PLANS.map((p) => {
            const price = interval === "year" ? p.year : p.month;
            return (
              <article key={p.id} className={`flex flex-col rounded-2xl p-4 ring-1 ${p.recommended ? "ring-2 ring-accent" : "ring-line"}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-display text-[19px] font-extrabold">{p.name}</h3>
                  {p.recommended && <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[12px] font-semibold text-accent-ink">Doporučujeme</span>}
                </div>
                <p><span className="num font-display text-[24px] font-extrabold">{kc(price)} Kč</span><span className="text-[13px] text-muted"> / {interval === "year" ? "rok" : "měsíc"} bez DPH</span></p>
                <p className="text-[13px] text-muted">{kc(withVat(price))} Kč s DPH · {p.users}</p>
                <ul className="mt-2 flex-1 space-y-0.5 text-[13px] text-muted">{p.points.slice(0, 4).map((x) => <li key={x}>✓ {x}</li>)}</ul>
                <button type="button" className={`${p.recommended ? "btn-primary" : "btn-dark"} mt-3 min-h-11 w-full`} disabled={pending} onClick={() => choose(p.id)}>
                  {busy === p.id ? "Vystavuji fakturu…" : `Vybrat ${p.name}`}
                </button>
              </article>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted">
          <span>Platba převodem nebo QR platbou, bez karty. Po připsání platby se aplikace hned odemkne.</span>
          <button type="button" onClick={close} className="font-semibold underline">Teď ne – jen si prohlédnu data</button>
        </div>
      </div>
    </div>
  );
}
