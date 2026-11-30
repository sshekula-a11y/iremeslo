/* PDF přehled výdajů za období pro účetní. Vytváří se v prohlížeči (načte se až po kliknutí). */
import { Document, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import { formatCzk } from "@iremeslo/core";
import type { ExpenseExport } from "@/app/app/vydaje/souhrn/actions";
import { CATEGORY_LABEL } from "@/lib/expenses";
import { registerFonts } from "./pdf";

const INK = "#05264c";
const MUTED = "#556273";
const LINE = "#dfe4eb";

const s = StyleSheet.create({
  page: { padding: 32, fontFamily: "Inter", fontSize: 9, color: INK },
  h1: { fontFamily: "Archivo", fontWeight: 800, fontSize: 18, marginBottom: 2 },
  muted: { color: MUTED },
  h2: { fontWeight: 700, fontSize: 11, marginTop: 14, marginBottom: 4 },
  totals: { flexDirection: "row", marginTop: 10, borderWidth: 1, borderColor: LINE, borderRadius: 4 },
  total: { flex: 1, padding: 8 },
  totalVal: { fontWeight: 700, fontSize: 12, marginTop: 2 },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: LINE, paddingVertical: 3 },
  th: { fontWeight: 600, color: MUTED },
  num: { textAlign: "right" },
});

const fmt = (h: number) => formatCzk(h).replace(/ Kč$/, "");

function Table({ cols, rows }: { cols: { label: string; w: number; num?: boolean }[]; rows: string[][] }) {
  return (
    <View>
      <View style={s.tr} fixed>
        {cols.map((c) => <Text key={c.label} style={[s.th, { width: `${c.w}%` }, c.num ? s.num : {}]}>{c.label}</Text>)}
      </View>
      {rows.map((r, i) => (
        <View key={i} style={s.tr} wrap={false}>
          {r.map((v, j) => <Text key={j} style={[{ width: `${cols[j]!.w}%`, paddingRight: 4 }, cols[j]!.num ? s.num : {}]}>{v}</Text>)}
        </View>
      ))}
    </View>
  );
}

function SummaryPdf({ d }: { d: ExpenseExport }) {
  const sum = d.summary;
  return (
    <Document title={`Výdaje – ${d.period.label}`} author={d.company.name}>
      <Page size="A4" style={s.page}>
        <Text style={s.h1}>Výdaje – {d.period.label}</Text>
        <Text style={s.muted}>{d.company.name}{d.company.ico ? `, IČO ${d.company.ico}` : ""} · {d.period.from.split("-").reverse().join(". ")} – {d.period.to.split("-").reverse().join(". ")} · {d.rows.length} dokladů</Text>
        <View style={s.totals}>
          <View style={s.total}><Text style={s.muted}>Celkem s DPH</Text><Text style={s.totalVal}>{formatCzk(sum.gross)}</Text></View>
          <View style={s.total}><Text style={s.muted}>Bez DPH</Text><Text style={s.totalVal}>{formatCzk(sum.base)}</Text></View>
          <View style={s.total}><Text style={s.muted}>DPH</Text><Text style={s.totalVal}>{formatCzk(sum.vat)}</Text></View>
        </View>

        <Text style={s.h2}>Podle kategorií</Text>
        <Table cols={[{ label: "Kategorie", w: 40 }, { label: "Dokladů", w: 12, num: true }, { label: "Bez DPH", w: 16, num: true }, { label: "DPH", w: 16, num: true }, { label: "S DPH", w: 16, num: true }]}
          rows={sum.byCategory.map((c) => [CATEGORY_LABEL[c.category] ?? c.category, String(c.count), fmt(c.base), fmt(c.vat), fmt(c.gross)])} />

        {sum.byRate.length > 0 && <>
          <Text style={s.h2}>DPH po sazbách</Text>
          <Table cols={[{ label: "Sazba", w: 40 }, { label: "Základ", w: 30, num: true }, { label: "DPH", w: 30, num: true }]}
            rows={[...sum.byRate.map((r) => [`${r.rate} %`, fmt(r.base), fmt(r.vat)]), ...(sum.withoutBreakdown ? [["Bez rozpisu DPH (s DPH)", fmt(sum.withoutBreakdown), "–"]] : [])]} />
        </>}

        <Text style={s.h2}>Doklady</Text>
        <Table cols={[{ label: "Datum", w: 11 }, { label: "Číslo", w: 13 }, { label: "Dodavatel", w: 30 }, { label: "Kategorie", w: 13 }, { label: "Bez DPH", w: 11, num: true }, { label: "DPH", w: 10, num: true }, { label: "S DPH", w: 12, num: true }]}
          rows={d.rows.map((r) => [r.date.split("-").reverse().join(". "), r.number, r.supplier + (r.supplierIco ? ` (${r.supplierIco})` : ""), r.category,
            r.currency === "CZK" ? fmt(r.base) : "", r.currency === "CZK" ? fmt(r.vat) : "", r.currency === "CZK" ? fmt(r.gross) : `${(r.gross / 100).toFixed(2).replace(".", ",")} ${r.currency}`])} />
        <Text style={[s.muted, { marginTop: 10 }]} fixed render={({ pageNumber, totalPages }) => `Vytvořeno v iRemeslo.cz · strana ${pageNumber} / ${totalPages}`} />
      </Page>
    </Document>
  );
}

export async function expenseSummaryPdf(d: ExpenseExport): Promise<Blob> {
  registerFonts();
  return pdf(<SummaryPdf d={d} />).toBlob();
}
