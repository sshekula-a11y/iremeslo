/**
 * Živnosti a práce na faktuře – orientační kontrola, zda firma smí danou práci fakturovat.
 *
 * Zdroje (ověřeno ze znění předpisů):
 * - zákon 455/1991 Sb. (živnostenský zákon), příloha 1 (řemeslné), příloha 2 (vázané), § 11 (odpovědný zástupce),
 *   § 21–22 (odborná způsobilost pro řemeslné živnosti), § 25 (volná živnost),
 * - nařízení vlády 278/2008 Sb. (obsahová náplň živností), mj. obor 45 a 46 volné živnosti,
 * - zákon 634/2004 Sb., sazebník položka 24 (poplatky: ohlášení 1 000 Kč, další ohlášení 500 Kč,
 *   změna oboru volné živnosti poplatku nepodléhá).
 *
 * Výsledek je jen rada – o rozsahu živnosti rozhoduje živnostenský úřad.
 */

/** R = řemeslná, V = vázaná, K = koncesovaná, L = volná (ARES `druhZivnosti`). */
export type TradeKind = "R" | "V" | "K" | "L";

/** Aktivní živnost firmy z živnostenského rejstříku (bez osobních údajů). */
export interface Trade {
  kind: TradeKind;
  name: string;
  /** Obory činnosti volné živnosti. */
  fields: string[];
}

/** Požadavek: řemeslná/vázaná živnost daného názvu, nebo obor volné živnosti. */
export interface TradeNeed {
  kind: TradeKind;
  name: string;
}

export interface WorkRule {
  id: string;
  /** Jak práci popíšeme v radě, např. „elektroinstalace“. */
  work: string;
  /** Hledá se v popisu bez diakritiky a malými písmeny. */
  match: RegExp;
  /** Stačí kterákoli z nich (první je hlavní – tu radíme získat). */
  anyOf: TradeNeed[];
}

export const FREE_TRADE = "Výroba, obchod a služby neuvedené v přílohách 1 až 3 živnostenského zákona";
const STAVBY: TradeNeed = { kind: "V", name: "Provádění staveb, jejich změn a odstraňování" };
const OBOR_45: TradeNeed = { kind: "L", name: "Přípravné a dokončovací stavební práce, specializované stavební činnosti" };
const r = (name: string): TradeNeed => ({ kind: "R", name });
const ELEKTRO = r("Montáž, opravy, revize a zkoušky elektrických zařízení");
const PLYN = r("Montáž, opravy, revize a zkoušky plynových zařízení a plnění nádob plyny");
const VODA = r("Vodoinstalatérství, topenářství");
const ZEDNICTVI = r("Zednictví");
const MALIR = r("Malířství, lakýrnictví, natěračství");
const TRUHLAR = r("Truhlářství, podlahářství");
const POKRYVAC = r("Pokrývačství, tesařství");
const KLEMPIR = r("Klempířství a oprava karoserií");
const IZOLATER = r("Izolatérství");
const CHLAZENI = r("Montáž, opravy a rekonstrukce chladicích zařízení a tepelných čerpadel");

/**
 * Pravidla podle obsahové náplně živností (NV 278/2008). Pořadí = pořadí rad.
 * Provádění staveb (vázaná) dovoluje při stavebních pracích i související řemeslné práce,
 * proto je alternativou u stavebních řemesel – ne u elektro a plynu (vyhrazená technická zařízení).
 */
export const WORK_RULES: WorkRule[] = [
  { id: "elektro", work: "elektroinstalace a elektrická zařízení",
    match: /elektroinstal|elektro\s*(prace|montaz|rozvod)|rozvadec|jistic|zasuvk|vypinac|hromosvod|revize elektr|elektroreviz|elektricke? (rozvod|vedeni|instalac)|kabelaz/,
    anyOf: [ELEKTRO] },
  { id: "plyn-revize", work: "revize a zkoušky plynových zařízení",
    match: /revize plyn|plynovych zarizeni|revize kotle|tlakova zkouska plyn/,
    anyOf: [PLYN] },
  { id: "plyn", work: "rozvody plynu a plynové kotle",
    match: /rozvod\w* plyn|plynov\w* (kotel|kotle|rozvod|pripojk|spotrebic)|plynoinstal/,
    anyOf: [VODA, PLYN] },
  { id: "voda", work: "vodoinstalace, kanalizace a topení",
    match: /instalater|vodoinstal|vodovod|kanalizac|odpadni potrub|topeni|topenar|radiator|otopn|kotel|kotle|bojler|ohrivac vody|umyvadl|sprchov|\bwc\b|zachod|vana\b|vany\b|podlahove topeni/,
    anyOf: [VODA, STAVBY] },
  { id: "chlazeni", work: "klimatizace a tepelná čerpadla",
    match: /klimatizac|tepeln\w* cerpad|chladic/,
    anyOf: [CHLAZENI] },
  { id: "zednictvi", work: "zednické práce, omítky, obklady, dlažby a sádrokarton",
    match: /zednick|zdeni|zdivo|omitk|obklad|dlazb|dlazdic|sadrokarton|\bsdk\b|pricky?\b|podhled|betonov|betonaz|stuk|teraco|sterkovani sten/,
    anyOf: [ZEDNICTVI, STAVBY] },
  { id: "zatepleni", work: "zateplení a izolace",
    match: /zatepl|hydroizol|izolac|etics|polystyren/,
    anyOf: [IZOLATER, ZEDNICTVI, STAVBY] },
  { id: "malir", work: "malování, nátěry a lakování",
    match: /malovan|malirsk|vymalb|vymalov|natery?\b|nater\w|natir|lakovan|lakyrn|penetrac/,
    anyOf: [MALIR, STAVBY] },
  { id: "tapety", work: "tapetování",
    match: /tapet/,
    anyOf: [MALIR, OBOR_45, STAVBY] },
  { id: "podlahy", work: "pokládka podlah",
    match: /podlah|parket|plovouc|vinyl|linoleum|korkov|pvc podlah|marmoleum/,
    anyOf: [TRUHLAR, STAVBY] },
  { id: "koberce", work: "pokládka koberců a textilních podlahovin",
    match: /koberc|textilni podlahov/,
    anyOf: [TRUHLAR, OBOR_45, STAVBY] },
  { id: "truhlar", work: "truhlářské práce, nábytek, okna a dveře",
    match: /truhlar|nabytek|nabytku|kuchynsk\w* link|vestaven|skrin|dverni|dveri|dvere|zarubn|okna\b|oken\b|okno\b|schodist\w* drev/,
    anyOf: [TRUHLAR, ZEDNICTVI, STAVBY] },
  { id: "strecha", work: "střechy, krovy a tesařské práce",
    match: /strech|krytin|krov|tesar|pokryvac|sindel|tasek|tasky/,
    anyOf: [POKRYVAC, STAVBY] },
  { id: "klempir", work: "klempířské práce, okapy a oplechování",
    match: /klempir|okap|(?<!hromo)svod|oplechov|zlab/,
    anyOf: [KLEMPIR, STAVBY] },
  { id: "kamna", work: "kamna a krby",
    match: /kamna|\bkrb|kachl/,
    anyOf: [r("Kamnářství")] },
  { id: "kominik", work: "čištění a kontrola komínů",
    match: /kominick|vymetani|cisteni komin|kontrola komin|revize komin|kontrola spalinov/,
    anyOf: [r("Kominictví")] },
  { id: "zamecnik", work: "zámečnické práce",
    match: /zamecnick|zamecnik/,
    anyOf: [r("Zámečnictví, nástrojářství")] },
  { id: "kamen", work: "zpracování kamene",
    match: /kamenick|kamenik|brouseni kamen/,
    anyOf: [r("Zpracování kamene")] },
  { id: "sklenar", work: "sklenářské práce a zasklívání",
    match: /sklenar|zasklen|zaskliv|vymena skla/,
    anyOf: [{ kind: "L", name: "Sklenářské práce, rámování a paspartování" }] },
  { id: "stineni", work: "žaluzie, rolety a markýzy",
    match: /zaluzi|rolet|markyz|site proti hmyzu|sit proti hmyzu/,
    anyOf: [OBOR_45, STAVBY] },
  { id: "dokoncovaci", work: "zemní práce, lešení, drobné bourání a úklid stavby",
    match: /vykop|zemni prace|terenni uprav|lesen|bourani|bouraci|demolic|vyklizeni|uklid po (stavb|rekonstrukc)|stavebni uklid/,
    anyOf: [OBOR_45, ZEDNICTVI, STAVBY] },
  { id: "stavba", work: "provedení stavby, přístavby nebo nástavby",
    match: /novostavb|pristavb|nastavb|hruba stavba|stavba domu|vystavba|rekonstrukce domu|generalni dodavk/,
    anyOf: [STAVBY] },
];

/** Malá písmena bez diakritiky, jedna mezera (ARES má občas dvojité mezery v názvech). */
export function normalizeTradeText(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

export function hasTrade(trades: Trade[], need: TradeNeed): boolean {
  const n = normalizeTradeText(need.name);
  if (need.kind === "L") return trades.some((t) => t.kind === "L" && t.fields.some((f) => normalizeTradeText(f) === n));
  return trades.some((t) => t.kind === need.kind && normalizeTradeText(t.name) === n);
}

export interface WorkCheck {
  rule: WorkRule;
  /** Živnost firmy, která práci kryje; null = žádná. */
  coveredBy: TradeNeed | null;
}

/** Které práce z popisů položek vyžadují živnost a zda ji firma má. Každé pravidlo nejvýš jednou. */
export function checkWork(descriptions: string[], trades: Trade[]): WorkCheck[] {
  const text = descriptions.map(normalizeTradeText).filter(Boolean);
  const out: WorkCheck[] = [];
  for (const rule of WORK_RULES) {
    if (!text.some((t) => rule.match.test(t))) continue;
    out.push({ rule, coveredBy: rule.anyOf.find((n) => hasTrade(trades, n)) ?? null });
  }
  return out;
}

export const KIND_LABEL: Record<TradeKind, string> = { R: "řemeslná živnost", V: "vázaná živnost", K: "koncese", L: "obor volné živnosti" };
export const tradeKindLabel = (k: TradeKind) => KIND_LABEL[k];

/** Jak živnost získat – stručně podle živnostenského zákona a sazebníku poplatků. */
export function howToGet(need: TradeNeed, trades: Trade[]): string {
  const any = trades.length > 0;
  const fee = any ? "poplatek 500 Kč (další živnost)" : "poplatek 1 000 Kč (první živnost)";
  if (need.kind === "L") {
    const hasFree = trades.some((t) => t.kind === "L");
    return hasFree
      ? `Obor „${need.name}“ přidáte k volné živnosti, kterou už máte – stačí oznámit změnu živnostenskému úřadu, změna oboru je bez poplatku.`
      : `Ohlaste volnou živnost s oborem „${need.name}“ – stačí věk 18 let, svéprávnost a bezúhonnost, odbornou praxi nedokládáte; ${fee}.`;
  }
  if (need.kind === "V" && need.name === STAVBY.name) {
    return `Vázaná živnost „${need.name}“: autorizace (zákon 360/1992 Sb.), nebo stavební VŠ a 3 roky praxe při provádění staveb, `
      + `nebo bakalář, VOŠ či maturita stavebního směru a 5 let praxe. Bez toho můžete ustanovit odpovědného zástupce, který podmínky splňuje; ${fee}.`;
  }
  if (need.kind === "R") {
    return `Řemeslná živnost „${need.name}“ – ohlásíte ji na živnostenském úřadě, ${fee}. Odbornou způsobilost doložíte výučním listem, `
      + `maturitou, VOŠ nebo VŠ v oboru, profesními kvalifikacemi (NSK), nebo příbuzným oborem a 1 rokem praxe, nebo 6 lety praxe v oboru. `
      + `Když ji nemáte, můžete ustanovit odpovědného zástupce, který ji má.`;
  }
  return `Živnost „${need.name}“ (${KIND_LABEL[need.kind]}) – podmínky vám řekne živnostenský úřad; ${fee}.`;
}

export const TRADES_DISCLAIMER = "Rada je orientační podle obsahové náplně živností (NV 278/2008 Sb.). O rozsahu živnosti rozhoduje živnostenský úřad.";
