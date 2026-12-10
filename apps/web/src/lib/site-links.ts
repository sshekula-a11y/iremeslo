/** Hlavní odkazy veřejného webu – sdílí je hlavička (server) i mobilní menu (klient). */
export type SiteSection = "hledat" | "pro-remeslniky" | "firmy" | "svj" | "funkce" | "cenik" | "o-nas" | "poptavky" | "jak-to-funguje" | "overit-ico";

export const SITE_LINKS: { href: string; label: string; id: SiteSection }[] = [
  { href: "/hledat", label: "Najít řemeslníka", id: "hledat" },
  { href: "/pro-remeslniky", label: "Pro řemeslníky", id: "pro-remeslniky" },
  { href: "/firmy", label: "Pro firmy", id: "firmy" },
  { href: "/svj", label: "Pro SVJ", id: "svj" },
  { href: "/overit-ico", label: "Ověřit IČO", id: "overit-ico" },
  { href: "/funkce", label: "Funkce", id: "funkce" },
  { href: "/cenik", label: "Ceník", id: "cenik" },
  { href: "/o-nas", label: "O nás", id: "o-nas" },
];

/** Další odkazy jen v mobilním menu (na počítači jsou v patičce a v obsahu stránek). */
export const SITE_LINKS_MORE: { href: string; label: string; id: SiteSection }[] = [
  { href: "/poptavky", label: "Poptávky od zákazníků", id: "poptavky" },
  { href: "/jak-to-funguje", label: "Jak to funguje", id: "jak-to-funguje" },
];
