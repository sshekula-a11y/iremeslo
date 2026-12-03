/** Druhy termínů v kalendáři – popisek a barva (tečka v mřížce, proužek u názvu). */
export const EVENT_KINDS = {
  schuzka: { label: "Schůzka", dot: "bg-[#c2255c]", text: "text-[#c2255c]", border: "border-l-[#c2255c]" },
  prohlidka: { label: "Prohlídka", dot: "bg-[#0c8599]", text: "text-[#0c8599]", border: "border-l-[#0c8599]" },
  realizace: { label: "Realizace", dot: "bg-[#8f5b00]", text: "text-[#8f5b00]", border: "border-l-[#8f5b00]" },
  jine: { label: "Jiné", dot: "bg-[#495057]", text: "text-[#495057]", border: "border-l-[#495057]" },
} as const;

export type EventKind = keyof typeof EVENT_KINDS;
export const EVENT_KIND_KEYS = Object.keys(EVENT_KINDS) as EventKind[];

export const isEventKind = (k: unknown): k is EventKind => typeof k === "string" && k in EVENT_KINDS;

/** Co se v kalendáři ukáže: vlastní název, jinak druh („Prohlídka“). */
export const eventName = (e: { title: string | null; kind: string }) => e.title || (isEventKind(e.kind) ? EVENT_KINDS[e.kind].label : "Termín");
