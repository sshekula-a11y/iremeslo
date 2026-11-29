"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PLANS, kc } from "@/lib/pricing";
import { formatDate } from "@/lib/format";
import { cancelPendingOrder, orderPlan, setRenewal } from "./actions";
import type { BillingInfo } from "./types";

const money = (n: number) => `${kc(Number(n))} Kč`;

/** Výběr tarifu a období. Ukazuje cenu s DPH, zápočet nevyčerpaných dnů a od kdy tarif platí. */
export function PlanPicker({ info }: { info: BillingInfo }) {
  const router = useRouter();
  const sub = info.subscription;
  const [interval, setInterval] = useState<"month" | "year">(sub?.billing_interval ?? "month");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);

  const order = (plan: string) => {
    setError(null); setBusy(plan);
    start(async () => {
      const r = await orderPlan(plan, interval);
      setBusy(null);
      if (r.error) { setError(r.error); return; }
      if (r.orderId) router.push(`/app/predplatne/faktura/${r.orderId}`); else router.refresh();
    });
  };

  return (
    <section className="space-y-3" aria-labelledby="tarify">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="tarify" className="font-display text-[20px] font-extrabold">{sub?.paid ? "Změnit nebo prodloužit tarif" : "Vyberte tarif"}</h2>
          <p className="text-[14px] text-muted">Ceny jsou bez DPH; k platbě se připočte {info.vat_pct} % DPH. Platí se převodem nebo QR platbou.</p>
        </div>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-paper p-1 text-[14px] font-semibold ring-1 ring-line" role="radiogroup" aria-label="Období">
          {([["month", "Měsíčně"], ["year", "Ročně – 2 měsíce zdarma"]] as const).map(([k, l]) => (
            <label key={k} className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-3 text-center sm:min-h-9 ${interval === k ? "bg-white shadow-sm" : "text-muted"}`}>
              <input type="radio" name="interval" value={k} className="sr-only" checked={interval === k} onChange={() => setInterval(k)} />{l}
            </label>
          ))}
        </div>
      </div>
      {error && <p className="rounded-xl bg-warn-soft px-3 py-2.5 text-[14px] text-warn" role="alert">{error}</p>}
      <div className="grid gap-3 md:grid-cols-3">
        {info.options.map((o) => {
          const c = o[interval];
          const plan = PLANS.find((p) => p.id === o.plan_id);
          const current = sub?.paid && sub.plan_id === o.plan_id;
          const label = c.kind === "renewal" ? "Prodloužit" : c.kind === "upgrade" ? `Přejít na ${o.name}` : current ? "Změnit období" : `Objednat ${o.name}`;
          return (
            <article key={o.plan_id} className={`card flex flex-col p-4 ${plan?.recommended ? "ring-2 ring-accent" : ""}`}>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-[19px] font-extrabold">{o.name}</h3>
                {current && <span className="rounded-md bg-ok-soft px-2 py-0.5 text-[12px] font-semibold text-ok">Váš tarif</span>}
              </div>
              <p className="mt-1"><span className="num font-display text-[26px] font-extrabold">{money(c.price)}</span>
                <span className="text-[14px] text-muted"> / {interval === "year" ? "rok" : "měsíc"} bez DPH</span></p>
              <ul className="mt-3 flex-1 space-y-1 text-[14px] text-muted">
                {plan?.points.map((pt) => <li key={pt}>✓ {pt}</li>)}
              </ul>
              <div className="mt-4 space-y-1 border-t border-line pt-3 text-[14px]">
                {c.credit > 0 && <p className="text-ok">Odečteme {money(c.credit)} bez DPH za nevyčerpané dny dosavadního tarifu.</p>}
                <p>K platbě <strong className="num">{money(c.total)}</strong> <span className="text-muted">s DPH</span></p>
                <p className="text-[13px] text-muted">
                  {c.starts === "payment" ? "Platí hned po připsání platby." : `Platí od ${formatDate(c.start_date)}${sub?.status === "trialing" ? " – zbytek zkušební doby vám nepropadne." : "."}`}
                </p>
              </div>
              {info.is_owner ? (
                <button type="button" className={`${plan?.recommended ? "btn-primary" : "btn-dark"} mt-3 min-h-11 w-full`} disabled={pending} onClick={() => order(o.plan_id)}>
                  {busy === o.plan_id ? "Připravuji platbu…" : label}
                </button>
              ) : <p className="mt-3 text-[13px] text-muted">Tarif objednává majitel firmy.</p>}
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function CancelOrderButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" className="text-[14px] font-semibold text-muted underline hover:text-warn" disabled={pending}
      onClick={() => { if (confirm("Zrušit tuto výzvu k platbě?")) start(async () => { await cancelPendingOrder(); router.refresh(); }); }}>
      {pending ? "Ruším…" : "Zrušit objednávku"}
    </button>
  );
}

export function RenewalToggle({ cancel, end }: { cancel: boolean; end: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (v: boolean) => start(async () => { const r = await setRenewal(v); if (r.error) setError(r.error); else router.refresh(); });
  return (
    <div className="space-y-1">
      {cancel ? (
        <p className="text-[14px]">Předplatné jste zrušili – platí do {formatDate(end)} a dál se neprodlouží.{" "}
          <button type="button" className="font-semibold text-accent-ink underline" disabled={pending} onClick={() => run(false)}>Chci pokračovat</button></p>
      ) : (
        <button type="button" className="text-[14px] text-muted underline hover:text-warn" disabled={pending}
          onClick={() => { if (confirm(`Zrušit předplatné? Zaplacené období doběhne do ${formatDate(end)}, potom se aplikace přepne jen na čtení. Data zůstanou.`)) run(true); }}>
          Zrušit předplatné (neprodlužovat)
        </button>
      )}
      {error && <p className="text-[13px] text-warn" role="alert">{error}</p>}
    </div>
  );
}
