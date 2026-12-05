/** Barevné varianty dokladů (companies.invoice_theme). accentText = barva textu na podkladu accent. */
export const THEMES = {
  oranzova: { label: "Oranžová", accent: "#fe820d", accentText: "#05264c" },
  svetlemodra: { label: "Světle modrá", accent: "#2b8fd6", accentText: "#ffffff" },
  zelena: { label: "Zelená", accent: "#1f7a4d", accentText: "#ffffff" },
  tmavemodra: { label: "Tmavě modrá", accent: "#1d3f8f", accentText: "#ffffff" },
  petrolejova: { label: "Petrolejová", accent: "#0e7c86", accentText: "#ffffff" },
  fialova: { label: "Fialová", accent: "#6d4bc3", accentText: "#ffffff" },
  cervena: { label: "Červená", accent: "#d32f2f", accentText: "#ffffff" },
  vinova: { label: "Vínová", accent: "#a4262c", accentText: "#ffffff" },
  mono: { label: "Černobílá", accent: "#1f2933", accentText: "#ffffff" },
} as const;
export type ThemeKey = keyof typeof THEMES;
