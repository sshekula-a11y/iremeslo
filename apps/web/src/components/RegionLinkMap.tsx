import { REGION_LABEL } from "@/lib/inquiries";
import { REGION_MAP_VIEWBOX, REGION_SHAPES } from "@/lib/region-map";
import { PRAHA_HIT_R, RegionLabels } from "@/components/RegionMap";

/** Mapa krajů z odkazů (serverová, bez JavaScriptu) – např. seznam poptávek podle kraje. */
export function RegionLinkMap({ hrefFor, current, label = "Mapa krajů" }: { hrefFor: (id: string) => string; current?: string; label?: string }) {
  return (
    <svg viewBox={REGION_MAP_VIEWBOX} aria-label={label} className="h-auto w-full max-w-[560px]" data-testid="mapa-kraju-odkazy">
      {Object.entries(REGION_SHAPES).map(([id, s]) => {
        const on = id === current;
        return (
          <a key={id} href={hrefFor(id)} aria-label={REGION_LABEL[id]} aria-current={on ? "page" : undefined} className="group outline-none">
            <title>{REGION_LABEL[id]}</title>
            {id === "praha" && <circle cx={s.label[0]} cy={s.label[1]} r={PRAHA_HIT_R} fill="transparent" />}
            <path d={s.d} fillRule="evenodd" strokeWidth={2} strokeLinejoin="round"
              className={`stroke-white transition-colors group-focus-visible:stroke-ink group-focus-visible:[stroke-width:4] ${on ? "fill-ink" : "fill-[#dfe7f1] group-hover:fill-accent-soft"}`} />
          </a>
        );
      })}
      <RegionLabels selected={current ? [current] : []} selectedClass="fill-white" />
    </svg>
  );
}
