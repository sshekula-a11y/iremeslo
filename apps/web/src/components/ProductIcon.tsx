import type { ProductId } from "@/lib/products";

/** Ikony tří řešení: nářadí (řemeslník), tým u zakázky (firma), bytový dům (SVJ). Barva z currentColor. */
export function ProductIcon({ id, className = "size-7" }: { id: ProductId; className?: string }) {
  const common = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, className, "aria-hidden": true };
  if (id === "remeslnici") {
    return (
      <svg {...common}>
        <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3.6 17.4a1.9 1.9 0 0 0 2.7 2.7l5.7-5.7a4 4 0 0 0 5.4-5.4l-2.4 2.4-2.3-.4-.4-2.3z" />
      </svg>
    );
  }
  if (id === "firmy") {
    return (
      <svg {...common}>
        <circle cx="8" cy="8" r="3" />
        <circle cx="17" cy="9.5" r="2.4" />
        <path d="M2.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
        <path d="M14.5 15.2c.8-.5 1.6-.7 2.5-.7 2.2 0 3.9 1.5 4.4 4.5" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M4 21V5.5L12 3l8 2.5V21" />
      <path d="M2.5 21h19" />
      <path d="M8 8h1.5M14.5 8H16M8 12h1.5M14.5 12H16M8 16h1.5M14.5 16H16" />
      <path d="M11 21v-3.5h2V21" />
    </svg>
  );
}
