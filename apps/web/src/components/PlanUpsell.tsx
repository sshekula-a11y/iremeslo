import Link from "next/link";
import { FEATURE_LABELS, kc, PLANS, type PlanFeature } from "@/lib/pricing";

const PROFI = PLANS.find((p) => p.id === "profi")!;

/** Upozornění v aplikaci, že funkce patří k vyššímu tarifu. `compact` = pruh nad stávajícími daty. */
export function PlanUpsell({ feature, text, compact = false }: { feature: PlanFeature; text: string; compact?: boolean }) {
  const tariffs = feature === "priority" ? "tarifu Firma" : "tarifech Profi a Firma";
  const actions = (
    <div className="flex flex-wrap gap-2">
      <Link href="/kontakt?tema=predplatne" className={compact ? "btn-ghost min-h-10" : "btn-primary"}>Chci změnit tarif</Link>
      <Link href="/cenik" className="btn-ghost min-h-10">Porovnat tarify</Link>
    </div>
  );
  if (compact) {
    return (
      <div className="card flex flex-wrap items-center justify-between gap-3 border-accent bg-accent-soft p-4" role="status">
        <p className="min-w-0 text-[15px]"><strong>{FEATURE_LABELS[feature]}</strong> patří k {feature === "priority" ? "tarifu Firma" : "tarifům Profi a Firma"}. {text || "Stávající záznamy upravíte, nové přidáte po změně tarifu."}</p>
        {actions}
      </div>
    );
  }
  return (
    <section className="card mx-auto max-w-xl p-6 text-center sm:p-8" aria-labelledby="upsell">
      <p className="text-[13px] font-bold uppercase tracking-wide text-accent-ink">Dostupné v {tariffs}</p>
      <h1 id="upsell" className="mt-1 font-display text-[24px] font-extrabold">{FEATURE_LABELS[feature]}</h1>
      <p className="mt-2 text-[16px] text-muted">{text}</p>
      {feature !== "priority" && (
        <p className="mt-3 text-[15px]">Tarif Profi: <strong className="num">{kc(PROFI.month)} Kč</strong> měsíčně bez DPH, až 5 uživatelů.</p>
      )}
      <div className="mt-5 flex justify-center">{actions}</div>
    </section>
  );
}
