import { requireSvj } from "@/lib/svj";
import { todayInPrague } from "@/lib/calendar";
import { loadBudget, pct } from "@/lib/svj-budget";
import { categoryLabel } from "@/lib/svj-labels";

/** Rozpočet SVJ jako CSV pro Excel – podklad pro shromáždění (středník, čárka v číslech, BOM kvůli diakritice). */
export async function GET(req: Request) {
  const svj = await requireSvj();
  const thisYear = Number(todayInPrague().slice(0, 4));
  const rok = Number(new URL(req.url).searchParams.get("rok"));
  const year = Number.isInteger(rok) && rok >= 2000 && rok <= thisYear + 2 ? rok : thisYear;
  const b = await loadBudget(svj.id, year);
  // Text zadaný uživateli nesmí Excel spustit jako vzorec.
  const cell = (raw: string) => {
    const s = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const num = (h: number) => (h / 100).toFixed(2).replace(".", ",");
  const p = (a: number, pl: number) => { const v = pct(a, pl); return v === null ? "" : `${v} %`; };
  const section = (kind: "naklad" | "prijem", title: string) => [
    `${title};Plán (Kč);Skutečnost (Kč);Čerpání`,
    ...b.lines.filter((l) => l.kind === kind).map((l) => [cell(categoryLabel(l.kind, l.category)), l.hasPlan ? num(l.planned) : "", num(l.actual), p(l.actual, l.planned)].join(";")),
    `${title} celkem;${num(b.plan[kind])};${num(b.actual[kind])};${p(b.actual[kind], b.plan[kind])}`,
  ];
  const lines = [
    `Rozpočet ${year};${cell(svj.name)};${svj.ico ? `IČO ${svj.ico}` : ""}`,
    "",
    ...section("naklad", "Náklady"),
    "",
    ...section("prijem", "Příjmy"),
    "",
    `Výsledek (příjmy − náklady);${num(b.plan.prijem - b.plan.naklad)};${num(b.actual.prijem - b.actual.naklad)};`,
    "",
    "ROZPOČÍTÁNÍ NÁKLADŮ NA JEDNOTKY PODLE PODÍLU",
    "Jednotka;Vlastník;Podíl;Ročně – plán (Kč);Měsíčně – plán (Kč);Skutečné náklady (Kč)",
    ...b.units.map((u) => [cell(u.label), cell(u.owner), u.num && u.den ? `${u.num}/${u.den}` : "chybí", u.num ? num(u.yearly) : "", u.num ? num(u.monthly) : "", u.num ? num(u.actual) : ""].join(";")),
  ];
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="rozpocet-${year}.csv"`,
      "cache-control": "no-store",
    },
  });
}
