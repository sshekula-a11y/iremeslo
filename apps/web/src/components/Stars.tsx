/** Hvězdičky hodnocení (jen zobrazení). Číslo je vždy i v textu – hvězdičky nejsou jediný nosič informace. */
export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  const full = Math.round(value);
  return (
    <span className="inline-flex text-accent" style={{ fontSize: size, letterSpacing: 1 }} aria-hidden="true">
      {"★".repeat(full)}<span className="text-line">{"★".repeat(5 - full)}</span>
    </span>
  );
}

/** „4,8 z 5 (12 hodnocení)“ */
export function RatingLine({ avg, count }: { avg: number | string | null; count: number }) {
  if (!count) return <span className="text-[13px] text-muted">Zatím bez hodnocení</span>;
  const a = Number(avg);
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px]">
      <Stars value={a} />
      <span><strong>{a.toLocaleString("cs-CZ", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</strong> z 5 · {count} hodnocení</span>
    </span>
  );
}

export const REVIEW_VERIFIED_NOTE = "Ověřená hodnocení: napsat je může jen zákazník, který přes iRemeslo.cz vybral nabídku této firmy.";
