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

/** Tónování odstínu: −2 nejsvětlejší … 0 základní … +2 nejtmavší. */
export const SHADES = [
  { value: -2, label: "Nejsvětlejší", mix: ["#ffffff", 0.5] },
  { value: -1, label: "Světlejší", mix: ["#ffffff", 0.28] },
  { value: 0, label: "Základní", mix: null },
  { value: 1, label: "Tmavší", mix: ["#000000", 0.22] },
  { value: 2, label: "Nejtmavší", mix: ["#000000", 0.42] },
] as const;
export type Shade = (typeof SHADES)[number]["value"];

/** Uložená hodnota: „zelena“ nebo s odstínem „zelena:-1“. */
export function parseTheme(stored: string | null | undefined): { key: ThemeKey; shade: Shade } {
  const [k, s] = (stored ?? "").split(":");
  const key = (k in THEMES ? k : "oranzova") as ThemeKey;
  const n = Number(s ?? 0);
  const shade = (SHADES.some((x) => x.value === n) ? n : 0) as Shade;
  return { key, shade };
}

export function themeValue(key: ThemeKey, shade: Shade): string {
  return shade === 0 ? key : `${key}:${shade}`;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c: number[]) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
function luminance(h: string) {
  const [r, g, b] = rgb(h).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

/** Barvy dokladu pro uloženou hodnotu (barva + odstín); text na podkladu volí podle kontrastu. */
export function themeColors(stored: string | null | undefined): { accent: string; accentText: string } {
  const { key, shade } = parseTheme(stored);
  const t = THEMES[key];
  const mix = SHADES.find((x) => x.value === shade)?.mix;
  if (!mix) return { accent: t.accent, accentText: t.accentText };
  const [to, w] = mix;
  const a = rgb(t.accent), b = rgb(to);
  const accent = hex(a.map((v, i) => v + (b[i] - v) * w));
  const dark = "#05264c";
  return { accent, accentText: contrast(accent, "#ffffff") >= contrast(accent, dark) ? "#ffffff" : dark };
}
