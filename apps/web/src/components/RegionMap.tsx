"use client";

import { REGION_LABEL } from "@/lib/inquiries";
import { REGION_MAP_VIEWBOX, REGION_SHAPES } from "@/lib/region-map";

/** Kratší popisky do mapy, ať se vejdou do obrysu kraje (plný název je v nápovědě a pro čtečky). */
const LINES: Record<string, string[]> = {
  kralovehradecky: ["Králové-", "hradecký"],
  moravskoslezsky: ["Moravsko-", "slezský"],
  karlovarsky: ["Karlo-", "varský"],
};

/** Praha je na mapě malá – kolem ní je neviditelná větší plocha pro klepnutí prstem. */
export const PRAHA_HIT_R = 44;

/**
 * Klikací mapa krajů. Klik (nebo Enter/mezerník) kraj vybere či odebere – stav drží rodič.
 * `single` = výběr jednoho kraje (radio), jinak víc krajů (checkbox).
 */
export function RegionMap({
  selected, onToggle, single = false, disabled = false, isBlocked, label = "Mapa krajů", testId,
}: {
  selected: readonly string[];
  onToggle: (id: string) => void;
  single?: boolean;
  disabled?: boolean;
  /** kraj nejde přidat (např. dosažen limit) – zobrazí se tlumeně */
  isBlocked?: (id: string) => boolean;
  label?: string;
  testId?: string;
}) {
  return (
    <svg viewBox={REGION_MAP_VIEWBOX} role={single ? "radiogroup" : "group"} aria-label={label} data-testid={testId}
      className="h-auto w-full max-w-[560px] select-none">
      {Object.entries(REGION_SHAPES).map(([id, s]) => {
        const on = selected.includes(id);
        const blocked = !on && !!isBlocked?.(id);
        const name = REGION_LABEL[id];
        const act = () => { if (!disabled) onToggle(id); };
        return (
          <g key={id} role={single ? "radio" : "checkbox"} aria-checked={on} aria-label={name}
            aria-disabled={disabled || blocked || undefined} tabIndex={disabled ? -1 : 0} data-region={id}
            onClick={act}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); act(); } }}
            className={`group outline-none ${disabled ? "cursor-default" : blocked ? "cursor-not-allowed" : "cursor-pointer"}`}>
            <title>{on ? `${name} – vybráno` : name}</title>
            {id === "praha" && <circle cx={s.label[0]} cy={s.label[1]} r={PRAHA_HIT_R} fill="transparent" />}
            <path d={s.d} fillRule="evenodd" strokeWidth={2} strokeLinejoin="round"
              className={`stroke-white transition-colors group-focus-visible:stroke-ink group-focus-visible:[stroke-width:4] ${
                on ? "fill-accent" : blocked ? "fill-line/60" : disabled ? "fill-line" : "fill-[#dfe7f1] group-hover:fill-accent-soft"}`} />
          </g>
        );
      })}
      <RegionLabels selected={selected} isBlocked={isBlocked} />
    </svg>
  );
}

/** Popisky krajů – vykreslují se až nad všemi obrysy, ať je sousední kraj nepřekryje. */
export function RegionLabels({ selected, isBlocked, selectedClass = "fill-white" }: {
  selected: readonly string[]; isBlocked?: (id: string) => boolean; selectedClass?: string;
}) {
  return (
    <g pointerEvents="none" aria-hidden="true">
      {Object.entries(REGION_SHAPES).map(([id, s]) => {
        const on = selected.includes(id);
        const blocked = !on && !!isBlocked?.(id);
        return (
          <text key={id} x={s.label[0]} y={s.label[1]} textAnchor="middle" dominantBaseline="middle"
            className={`font-semibold ${id === "praha" ? "text-[17px]" : "text-[22px]"} ${on ? selectedClass : blocked ? "fill-ink/35" : "fill-ink"}`}>
            {(LINES[id] ?? [REGION_LABEL[id]]).map((t, i, all) => (
              <tspan key={i} x={s.label[0]} dy={i === 0 ? `${-(all.length - 1) * 0.55}em` : "1.1em"}>{t}</tspan>
            ))}
          </text>
        );
      })}
    </g>
  );
}
