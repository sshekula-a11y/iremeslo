/**
 * Překlepy v e-mailových adresách: „jan@gmail.cz“ → „jan@gmail.com“, „jan@seznam.com“ → „jan@seznam.cz“.
 * Vrací navrženou opravu, nebo null. Jen návrh – adresu nikdy neopravujeme sami (může být neobvyklá, ale správná).
 */

/** Nejčastější domény českých uživatelů. */
const KNOWN = [
  "seznam.cz", "email.cz", "post.cz", "centrum.cz", "atlas.cz", "volny.cz", "tiscali.cz", "quick.cz", "iol.cz", "outlook.cz",
  "gmail.com", "googlemail.com", "icloud.com", "me.com", "outlook.com", "hotmail.com", "live.com", "yahoo.com", "protonmail.com", "proton.me",
];
const KNOWN_SET = new Set(KNOWN);

/** Časté chyby, které vzdálenost písmen nezachytí (jiná koncovka u známé služby). */
const FIXED: Record<string, string> = {
  "gmail.cz": "gmail.com", "gmail.co": "gmail.com", "gmail.c": "gmail.com", "gmail.om": "gmail.com", "gmail": "gmail.com",
  "seznam.com": "seznam.cz", "seznam.c": "seznam.cz", "seznam": "seznam.cz", "seznamcz": "seznam.cz",
  "centrum.com": "centrum.cz", "atlas.com": "atlas.cz", "post.com": "post.cz", "volny.com": "volny.cz",
  "icloud.cz": "icloud.com", "hotmail.cz": "hotmail.com", "yahoo.cz": "yahoo.com", "gmailcom": "gmail.com",
};

/** Chybné koncovky .com / .cz. */
const TLD_FIX: Record<string, string> = { con: "com", cpm: "com", vom: "com", xom: "com", comm: "com", co: "com", om: "com", cy: "cz", cu: "cz", zc: "cz", c: "cz" };

function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      // prohozená sousední písmena (gmial → gmail) jako jedna chyba
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  }
  return d[a.length]![b.length]!;
}

function fixDomain(domain: string): string | null {
  if (KNOWN_SET.has(domain)) return null;
  if (FIXED[domain]) return FIXED[domain];
  // známý název, špatná koncovka: gmail.con, seznam.cy
  const dot = domain.lastIndexOf(".");
  if (dot > 0) {
    const base = domain.slice(0, dot), tld = domain.slice(dot + 1);
    const tldFixed = TLD_FIX[tld];
    if (tldFixed && KNOWN_SET.has(`${base}.${tldFixed}`)) return `${base}.${tldFixed}`;
  }
  // překlep v názvu známé služby: gmial.com, sezanm.cz, centum.cz (jen u dost dlouhých, ať nehádáme naslepo)
  let best: string | null = null, bestD = 9;
  for (const k of KNOWN) {
    const dd = distance(domain, k);
    const limit = k.length >= 9 ? 2 : 1;
    if (dd <= limit && dd < bestD) { best = k; bestD = dd; }
  }
  return best;
}

export function suggestEmail(input: string): string | null {
  const email = input.trim().toLowerCase().replace(/\s+/g, "");
  const at = email.lastIndexOf("@");
  if (at < 1 || at === email.length - 1 || email.indexOf("@") !== at) return null;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1).replace(/\.+$/, "").replace(/\.{2,}/g, ".").replace(/,/g, ".");
  const fixed = fixDomain(domain) ?? (domain !== email.slice(at + 1) && KNOWN_SET.has(domain) ? domain : null);
  return fixed ? `${local}@${fixed}` : null;
}
