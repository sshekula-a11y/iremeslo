/**
 * Veřejný ceník. Ceny a limity musí odpovídat tabulce public.plans (start, profi, firma) –
 * limity hlídá databáze, podle ní provozovatel v /ssh zapisuje platby.
 * Ceny jsou bez DPH, provozovatel je plátce DPH (obchodní podmínky čl. 4).
 */
export type PlanId = "start" | "profi" | "firma";
/** Funkce, které nejsou ve všech tarifech (sloupec plans.features). */
export type PlanFeature = "stock" | "assets" | "profit" | "workers" | "instant_alerts" | "priority";

export interface PublicPlan {
  id: PlanId;
  name: string;
  month: number;
  year: number;
  users: string;
  note: string;
  /** Hlavní body na kartě tarifu. */
  points: string[];
  recommended?: boolean;
}

export const PLANS: PublicPlan[] = [
  {
    id: "start", name: "Start", month: 249, year: 2490, users: "1 uživatel", note: "Pro živnostníka, který dělá sám",
    points: ["1 uživatel", "Zakázky, nabídky, faktury, smlouvy", "15 kontaktů z poptávek měsíčně", "Upozornění na poptávky denním souhrnem", "20 čtení účtenek AI měsíčně"],
  },
  {
    id: "profi", name: "Profi", month: 499, year: 4990, users: "až 5 uživatelů", note: "Pro partu, která chce vědět, kolik vydělá", recommended: true,
    points: ["Až 5 uživatelů", "Neomezené kontakty z poptávek", "Okamžitá upozornění na poptávky", "Sklad, stroje a auta v kalkulaci", "Přehled ziskovosti", "Pracovníci v aplikaci", "100 čtení účtenek AI měsíčně"],
  },
  {
    id: "firma", name: "Firma", month: 990, year: 9900, users: "bez omezení", note: "Pro firmy s více partami a kanceláří",
    points: ["Neomezeně uživatelů", "Vše z tarifu Profi", "300 čtení účtenek AI měsíčně", "Přednostní podpora"],
  },
];

/** Srovnání tarifů na /cenik: true / false / text. */
export const COMPARISON: [string, boolean | string, boolean | string, boolean | string][] = [
  ["Uživatelé", "1", "až 5", "neomezeně"],
  ["Zakázky s kalkulací, nabídky, faktury, smlouvy, podpis prstem", true, true, true],
  ["Kalendář, zákazníci, ceník prací, export pro účetní", true, true, true],
  ["Kontakty z veřejných poptávek", "15 měsíčně", "neomezeně", "neomezeně"],
  ["Upozornění na nové poptávky", "denní souhrn", "ihned", "ihned"],
  ["Čtení účtenek pomocí AI", "20 měsíčně", "100 měsíčně", "300 měsíčně"],
  ["Sklad (příjem, výdej, inventura)", false, true, true],
  ["Stroje a auta – cena za km, hodinu, den", false, true, true],
  ["Přehled ziskovosti zakázek", false, true, true],
  ["Pracovníci v aplikaci (bez cen a zisku)", false, true, true],
  ["Přednostní podpora", false, false, true],
];

/** Co odemyká vyšší tarif – pro upozornění v aplikaci. */
export const FEATURE_LABELS: Record<PlanFeature, string> = {
  stock: "Sklad",
  assets: "Stroje, auta a nářadí",
  profit: "Přehled ziskovosti",
  workers: "Pracovníci v aplikaci",
  instant_alerts: "Okamžitá upozornění na poptávky",
  priority: "Přednostní podpora",
};

/** Nejnižší měsíční cena placeného tarifu – pro texty „od … Kč měsíčně“. */
export const PRICE_FROM = PLANS[0].month;

/** Sazba DPH, kterou provozovatel připočítává k cenám tarifů. */
export const VAT_PCT = 21;

/** Cena s DPH zaokrouhlená na haléře: 249 → 301,29. */
export const withVat = (n: number) => Math.round(n * (100 + VAT_PCT)) / 100;

/** 1999 → „1 999“, 301.29 → „301,29“, 1197.9 → „1 197,90“ (pevná mezera mezi tisíci). */
export const kc = (n: number) =>
  n.toLocaleString("cs-CZ", Number.isInteger(n) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\s/g, "\u00a0");
