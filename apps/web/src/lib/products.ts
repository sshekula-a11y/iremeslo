/**
 * Tři řešení platformy iRemeslo. Slibovat smí jen to, co aplikace opravdu umí; připravované řešení
 * (status "planned") se na webu vždy uvádí jako plán, ne jako hotové funkce. SVJ běží jako betaverze zdarma.
 */
export type ProductId = "remeslnici" | "firmy" | "svj";

export interface Product {
  id: ProductId;
  name: string;
  short: string;
  href: string;
  cta: string;
  description: string;
  points: string[];
  status: "available" | "planned";
  /** štítek u karty, např. „Beta zdarma“ */
  badge?: string;
}

export const PRODUCTS: Product[] = [
  {
    id: "remeslnici",
    name: "iRemeslo pro řemeslníky",
    short: "Řemeslníci",
    href: "/pro-remeslniky",
    cta: "Řešení pro řemeslníky",
    description: "Máte vlastní řemeslo? Mějte zákazníky, zakázky, kalkulace, nabídky, faktury a celé podnikání přehledně na jednom místě.",
    points: ["Správa zákazníků", "Poptávky a zakázky", "Kalkulace a cenové nabídky", "Faktury a dokumenty", "Kalendář a plánování práce", "Přehled příjmů a nákladů"],
    status: "available",
  },
  {
    id: "firmy",
    name: "iRemeslo pro firmy",
    short: "Firmy",
    href: "/firmy",
    cta: "Řešení pro firmy",
    description: "Řiďte svou řemeslnickou nebo realizační firmu efektivněji. Mějte pod kontrolou zaměstnance, zakázky, zákazníky, nabídky, realizace a finance.",
    points: ["Správa firemních zakázek", "Přehled zákazníků a obchodních příležitostí", "Kalkulace a nabídky", "Organizace pracovníků", "Plánování a termíny", "Fakturace a ekonomický přehled"],
    status: "available",
  },
  {
    id: "svj",
    name: "iRemeslo SVJ",
    short: "SVJ",
    href: "/svj",
    cta: "Řešení pro SVJ",
    description: "Spravujte bytové domy, vlastníky, závady, opravy, revize, rozpočet a dodavatele jednoduše a přehledně z jednoho místa.",
    points: ["Správa bytových domů a jednotek", "Evidence vlastníků", "Hlášení závad s fotkou přes QR kód", "Opravy od závady po fakturu", "Poptávání řemeslníků a dodavatelů", "Revize s upozorněním a revizní zprávy", "Náklady, rozpočet a rozpočítání na jednotky", "Přístup pro celý výbor"],
    status: "available",
    badge: "Beta zdarma",
  },
];
