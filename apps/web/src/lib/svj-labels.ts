/** iRemeslo SVJ – texty stavů a druhů (stejné hodnoty hlídá databáze, migrace 069). */

export const DEFECT_STATUS = { nova: "Nová", resi_se: "Řeší se", vyreseno: "Vyřešeno", zamitnuto: "Zamítnuto" } as const;
export type DefectStatus = keyof typeof DEFECT_STATUS;

export const DEFECT_PRIORITY = { bezna: "Běžná", vysoka: "Spěchá", havarie: "Havárie" } as const;
export type DefectPriority = keyof typeof DEFECT_PRIORITY;

export const REPAIR_STATUS = {
  pripravuje_se: "Připravuje se", poptavka: "Poptávka", objednano: "Objednáno", probiha: "Probíhá",
  predano: "Předáno, čeká na zaplacení", zaplaceno: "Zaplaceno", zruseno: "Zrušeno",
} as const;
export type RepairStatus = keyof typeof REPAIR_STATUS;

export const UNIT_KIND = { byt: "Byt", nebyt: "Nebytový prostor", garaz: "Garáž / stání", sklep: "Sklep", jine: "Jiné" } as const;
export type UnitKind = keyof typeof UNIT_KIND;

export const PERSON_ROLE = { vlastnik: "Vlastník", spoluvlastnik: "Spoluvlastník", najemnik: "Nájemník" } as const;
export type PersonRole = keyof typeof PERSON_ROLE;

/** Druhy revizí s obvyklým intervalem v měsících (orientačně – přesný interval určí revizní technik a předpisy). */
export const REVISION_KIND = {
  elektro: { label: "Revize elektroinstalace", months: 60 },
  hromosvod: { label: "Revize hromosvodu", months: 60 },
  plyn: { label: "Revize plynu", months: 36 },
  komin: { label: "Kontrola komínů", months: 12 },
  vytah: { label: "Prohlídka výtahu", months: 3 },
  hasicaky: { label: "Kontrola hasicích přístrojů", months: 12 },
  hydranty: { label: "Kontrola hydrantů", months: 12 },
  kotelna: { label: "Revize kotelny", months: 36 },
  jine: { label: "Jiná revize", months: 12 },
} as const;
export type RevisionKind = keyof typeof REVISION_KIND;

export const tone = {
  bad: "bg-[#fdecea] text-[#b42318]",
  warn: "bg-accent-soft text-accent-ink",
  ok: "bg-[#e7f6ec] text-[#1f7a4d]",
  muted: "bg-paper text-muted ring-1 ring-line",
} as const;

export function defectTone(s: string): string {
  return s === "nova" ? tone.warn : s === "resi_se" ? tone.muted : s === "vyreseno" ? tone.ok : tone.muted;
}
export function repairTone(s: string): string {
  return s === "zaplaceno" ? tone.ok : s === "predano" ? tone.warn : s === "zruseno" ? tone.muted : tone.muted;
}

/** Dny do termínu revize (záporné = po termínu). */
export function daysTo(iso: string, today: string): number {
  return Math.round((Date.parse(iso + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000);
}
export function revisionTone(days: number): string {
  return days < 0 ? tone.bad : days <= 30 ? tone.warn : days <= 60 ? tone.muted : tone.ok;
}
export function revisionLabel(days: number): string {
  if (days < 0) return `${-days} ${plural(-days, "den", "dny", "dní")} po termínu`;
  if (days === 0) return "dnes";
  return `za ${days} ${plural(days, "den", "dny", "dní")}`;
}
export function plural(n: number, one: string, few: string, many: string): string {
  return n === 1 ? one : n >= 2 && n <= 4 ? few : many;
}

// ── Náklady, příjmy a rozpočet (fáze 2) ─────────────────────────────────────
export type EntryKind = "naklad" | "prijem";
export const COST_CATEGORY = {
  opravy: "Opravy a údržba", revize: "Revize a kontroly", energie: "Energie společných prostor", sluzby: "Služby (voda, teplo, výtah, odpad)",
  uklid: "Úklid a zahrada", pojisteni: "Pojištění domu", sprava: "Správa a účetnictví", banka: "Bankovní poplatky", jine: "Ostatní náklady",
} as const;
export const INCOME_CATEGORY = {
  fond_oprav: "Příspěvky do fondu oprav", sprava: "Příspěvky na správu domu", najem: "Pronájem společných prostor",
  pojistne_plneni: "Pojistné plnění", uroky: "Úroky", jine: "Ostatní příjmy",
} as const;
export const ENTRY_KIND: Record<EntryKind, string> = { naklad: "Náklad", prijem: "Příjem" };
export function categoryLabel(kind: string, category: string): string {
  const map: Record<string, string> = kind === "prijem" ? INCOME_CATEGORY : COST_CATEGORY;
  return map[category] ?? category;
}
export const MEMBER_ROLE = { spravce: "Správce", vybor: "Člen výboru" } as const;
