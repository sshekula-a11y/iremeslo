import Link from "next/link";
import { addDays } from "@/lib/calendar";
import { formatDate } from "@/lib/format";

export interface SubscriptionInfo {
  plan_id: string;
  status: string;
  period_end: string | null;
  ok: boolean;
  grace_days: number;
  pending_plan_name?: string | null;
  pending_from?: string | null;
  order_pending?: boolean;
}

const CONTACT = "info@iremeslo.cz";

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Pruh nahoře v aplikaci: kolik zbývá ze zkušebního období, nebo že skončilo a aplikace je jen pro čtení. */
export function SubscriptionBar({ sub, today }: { sub: SubscriptionInfo | null; today: string }) {
  if (!sub) return null;
  const mail = (
    <a className="font-semibold underline" href={`mailto:${CONTACT}?subject=${encodeURIComponent("Předplatné iRemeslo.cz")}`}>{CONTACT}</a>
  );
  const pay = (text: string) => <Link className="font-semibold underline" href="/app/predplatne">{text}</Link>;

  if (!sub.ok) {
    return (
      <div className="bg-warn text-white" role="alert">
        <p className="mx-auto max-w-6xl px-4 py-2.5 text-[14px]">
          <strong>{sub.status === "trialing" ? "Zkušební období skončilo." : "Předplatné skončilo."}</strong>{" "}
          Svá data vidíte, ale nové zakázky a doklady vytvoříte až s předplatným. {sub.order_pending ? pay("Zaplatit QR platbou") : pay("Vybrat tarif a zaplatit")}.
        </p>
      </div>
    );
  }
  if (!sub.period_end) return null;

  if (sub.status === "trialing") {
    if (sub.pending_plan_name && sub.pending_from) {
      return (
        <div className="bg-paper"><p className="mx-auto max-w-6xl px-4 py-2 text-[13px]">
          Děkujeme za platbu – tarif <strong>{sub.pending_plan_name}</strong> začne {formatDate(sub.pending_from)}, po skončení zkušebního období.
        </p></div>
      );
    }
    const left = daysBetween(today, sub.period_end); // v den registrace 30, v poslední den 0
    const soon = left <= 7;
    return (
      <div className={soon ? "bg-accent-soft" : "bg-paper"}>
        <p className="mx-auto max-w-6xl px-4 py-2 text-[13px]">
          Zkušební období do <strong>{formatDate(sub.period_end)}</strong>
          {" "}({left <= 0 ? "dnes je poslední den" : left === 1 ? "zbývá 1 den" : left < 5 ? `zbývají ${left} dny` : `zbývá ${left} dní`}).
          {sub.order_pending ? <> Čekáme na vaši platbu – {pay("zobrazit QR platbu")}.</> : soon ? <> Pro pokračování si {pay("vyberte tarif")}.</> : <> {pay("Tarify a platba")}</>}
        </p>
      </div>
    );
  }
  if (sub.period_end < today) {
    const deadline = addDays(sub.period_end, sub.grace_days);
    return (
      <div className="bg-accent-soft" role="status">
        <p className="mx-auto max-w-6xl px-4 py-2 text-[13px]">
          Předplatné skončilo {formatDate(sub.period_end)}. Zaplaťte prosím do <strong>{formatDate(deadline)}</strong>, jinak se aplikace přepne jen na čtení. {pay(sub.order_pending ? "Zaplatit QR platbou" : "Prodloužit předplatné")} · dotazy: {mail}.
        </p>
      </div>
    );
  }
  return null;
}
