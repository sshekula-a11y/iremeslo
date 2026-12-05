import Link from "next/link";
import { PRODUCTS, type ProductId } from "@/lib/products";
import { ProductIcon } from "@/components/ProductIcon";

/**
 * Tři řešení platformy jako rovnocenné karty (vedle sebe od md, na telefonu pod sebou).
 * `headingLevel` podle místa na stránce; `except` vynechá kartu stránky, na které jsme.
 */
export function ProductCards({ headingLevel = 2, except }: { headingLevel?: 2 | 3; except?: ProductId }) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const items = PRODUCTS.filter((p) => p.id !== except);
  return (
    <ul className={`grid gap-4 ${items.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
      {items.map((p) => (
        <li key={p.id} className="flex flex-col rounded-2xl border border-line bg-white p-5 text-ink shadow-[0_10px_30px_rgba(5,38,76,0.10)] sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <span className="flex size-12 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
              <ProductIcon id={p.id} />
            </span>
            {p.status === "planned" && (
              <span className="rounded-full bg-paper px-2.5 py-1 text-[12px] font-bold text-muted ring-1 ring-line">Připravujeme</span>
            )}
            {p.badge && <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[12px] font-bold text-accent-ink">{p.badge}</span>}
          </div>
          <H className="mt-4 font-display text-[21px] font-extrabold leading-tight">{p.name}</H>
          <p className="mt-2 text-[15px] leading-relaxed text-muted">{p.description}</p>
          {p.status === "planned" && <p className="mt-3 text-[13px] font-bold uppercase tracking-wide text-muted">Co bude umět</p>}
          <ul className={`${p.status === "planned" ? "mt-1.5" : "mt-4"} space-y-1.5 text-[15px]`}>
            {p.points.map((x) => (
              <li key={x} className="flex gap-2">
                <span className={p.status === "planned" ? "text-muted" : "text-ok"} aria-hidden="true">{p.status === "planned" ? "○" : "✓"}</span>
                <span>{x}</span>
              </li>
            ))}
          </ul>
          <div className="mt-auto pt-5">
            <Link href={p.href} className={`${p.status === "planned" ? "btn-dark" : "btn-primary"} w-full`}>{p.cta}</Link>
          </div>
        </li>
      ))}
    </ul>
  );
}
