/**
 * Tři řešení platformy iRemeslo. Slibovat smí jen to, co aplikace opravdu umí; SVJ je zatím připravované
 * (status "planned") – jeho body se na webu vždy uvádějí jako plán, ne jako hotové funkce.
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
    description: "Spravujte bytové domy, vlastníky, závady, opravy, revize, dodavatele a náklady jednoduše a přehledně z jednoho místa.",
    points: ["Správa bytových domů a jednotek", "Evidence vlastníků", "Hlášení závad a požadavků", "Opravy a údržba", "Poptávání řemeslníků a dodavatelů", "Revize a dokumentace", "Rozpočty a náklady domu"],
    status: "planned",
  },
];
