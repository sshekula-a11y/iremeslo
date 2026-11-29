import "server-only";
import { Document, Font, Image, Page, Rect, StyleSheet, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { invoiceDate, invoiceItem, invoiceMoney, invoiceQrMatrix, type BillingInvoice } from "@/lib/billing-invoice";

/*
 * PDF zálohové faktury za předplatné – vzniká na serveru (příloha e-mailu, stažení z aplikace).
 * Písma a logo se načítají z veřejných souborů webu (origin = adresa, na které aplikace běží).
 */
let fontsFor: string | null = null;
function registerFonts(origin: string) {
  if (fontsFor === origin) return;
  const base = `${origin}/fonts/pdf`;
  Font.register({
    family: "Inter",
    fonts: [
      { src: `${base}/Inter_400Regular.ttf`, fontWeight: 400 },
      { src: `${base}/Inter_600SemiBold.ttf`, fontWeight: 600 },
      { src: `${base}/Inter_700Bold.ttf`, fontWeight: 700 },
    ],
  });
  Font.register({ family: "Archivo", src: `${base}/Archivo_800ExtraBold.ttf`, fontWeight: 800 });
  Font.registerHyphenationCallback((word) => [word]);
  fontsFor = origin;
}

const INK = "#05264c", MUTED = "#556273", LINE = "#dfe4eb", ACCENT = "#fe820d", PAPER = "#f4f6f9";
const s = StyleSheet.create({
  page: { fontFamily: "Inter", fontSize: 9, color: INK, paddingBottom: 48, paddingHorizontal: 40 },
  bar: { height: 6, backgroundColor: ACCENT, marginHorizontal: -40, marginBottom: 26 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 22 },
  logo: { width: 170, height: 31 },
  heading: { fontFamily: "Archivo", fontWeight: 800, fontSize: 18, textAlign: "right", textTransform: "uppercase" },
  number: { fontSize: 11, fontWeight: 600, textAlign: "right", marginTop: 2 },
  note: { fontSize: 8, color: MUTED, textAlign: "right", marginTop: 2 },
  parties: { flexDirection: "row", gap: 14, marginBottom: 16 },
  party: { flex: 1, borderWidth: 1, borderColor: LINE, borderRadius: 6, padding: 10 },
  label: { fontSize: 7.5, fontWeight: 600, color: MUTED, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 4 },
  name: { fontSize: 11, fontWeight: 700, marginBottom: 3 },
  line: { color: MUTED, marginTop: 2 },
  meta: { flexDirection: "row", flexWrap: "wrap", borderWidth: 1, borderColor: LINE, borderRadius: 6, marginBottom: 16 },
  metaCell: { width: "33.33%", padding: 8 },
  metaVal: { fontSize: 10, fontWeight: 600, marginTop: 2 },
  th: { flexDirection: "row", borderBottomWidth: 1, borderColor: LINE, paddingBottom: 5, color: MUTED, fontSize: 8 },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderColor: LINE, paddingVertical: 7 },
  cItem: { flex: 1, paddingRight: 8 }, cNum: { width: 78, textAlign: "right" },
  sums: { alignSelf: "flex-end", width: 240, marginTop: 10 },
  sumRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  total: { flexDirection: "row", justifyContent: "space-between", marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderColor: INK },
  totalVal: { fontFamily: "Archivo", fontWeight: 800, fontSize: 15 },
  pay: { flexDirection: "row", gap: 16, alignItems: "center", backgroundColor: PAPER, borderRadius: 8, padding: 14, marginTop: 20 },
  qr: { width: 112, height: 112 },
  payTitle: { fontSize: 12, fontWeight: 700, marginBottom: 6 },
  foot: { position: "absolute", bottom: 22, left: 40, right: 40, fontSize: 7.5, color: MUTED, borderTopWidth: 1, borderColor: LINE, paddingTop: 6 },
});

function Row({ k, v }: { k: string; v: string }) {
  return <View style={s.sumRow}><Text style={{ color: MUTED }}>{k}</Text><Text>{v}</Text></View>;
}

/** PDF zálohové faktury jako Buffer (příloha e-mailu, stažení). */
export async function renderBillingInvoicePdf(inv: BillingInvoice, origin: string): Promise<Buffer> {
  registerFonts(origin);
  const qr = invoiceQrMatrix(inv);
  const c = inv.customer;
  const doc = (
    <Document title={`Zálohová faktura ${inv.vs}`} author="iRemeslo.cz" language="cs">
      <Page size="A4" style={s.page}>
        <View style={s.bar} fixed />
        <View style={s.head}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image style={s.logo} src={`${origin}/brand/logo-bez-sloganu.png`} />
          <View>
            <Text style={s.heading}>Zálohová faktura</Text>
            <Text style={s.number}>č. {inv.vs}</Text>
            <Text style={s.note}>není daňový doklad</Text>
          </View>
        </View>
        <View style={s.parties}>
          <View style={s.party}>
            <Text style={s.label}>Dodavatel</Text>
            <Text style={s.name}>{inv.operator.name}</Text>
            <Text style={s.line}>{inv.operator.address}</Text>
            <Text style={s.line}>IČO {inv.operator.ico} · DIČ {inv.operator.dic}</Text>
            <Text style={s.line}>Plátce DPH · provozovatel iRemeslo.cz</Text>
          </View>
          <View style={s.party}>
            <Text style={s.label}>Odběratel</Text>
            <Text style={s.name}>{c.name}</Text>
            {(c.street || c.city) ? <Text style={s.line}>{[c.street, [c.zip, c.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")}</Text> : null}
            <Text style={s.line}>{[c.ico ? `IČO ${c.ico}` : "", c.dic ? `DIČ ${c.dic}` : ""].filter(Boolean).join(" · ")}</Text>
          </View>
        </View>
        <View style={s.meta}>
          {([["Datum vystavení", invoiceDate(inv.issued_on)], ["Datum splatnosti", invoiceDate(inv.due_date)], ["Způsob úhrady", "převodem / QR platba"],
            ["Bankovní účet", inv.account], ["Variabilní symbol", inv.vs], ["IBAN", inv.iban.replace(/(.{4})/g, "$1 ").trim()]] as const).map(([k, v]) => (
            <View key={k} style={s.metaCell}><Text style={s.label}>{k}</Text><Text style={s.metaVal}>{v}</Text></View>
          ))}
        </View>
        <View style={s.th}><Text style={s.cItem}>Položka</Text><Text style={s.cNum}>Bez DPH</Text><Text style={s.cNum}>DPH {inv.vat_pct} %</Text><Text style={s.cNum}>Celkem</Text></View>
        <View style={s.tr}>
          <Text style={s.cItem}>{invoiceItem(inv)}</Text>
          <Text style={s.cNum}>{invoiceMoney(inv.price)}</Text>
          <Text style={s.cNum}>{invoiceMoney(Math.round(inv.price * inv.vat_pct) / 100)}</Text>
          <Text style={s.cNum}>{invoiceMoney(Math.round(inv.price * (100 + inv.vat_pct)) / 100)}</Text>
        </View>
        {inv.credit > 0 ? (
          <View style={s.tr}>
            <Text style={s.cItem}>Zápočet nevyčerpaných dnů dosavadního tarifu</Text>
            <Text style={s.cNum}>−{invoiceMoney(inv.credit)}</Text><Text style={s.cNum} /><Text style={s.cNum} />
          </View>
        ) : null}
        <View style={s.sums}>
          <Row k={`Základ daně ${inv.vat_pct} %`} v={invoiceMoney(inv.base)} />
          <Row k={`DPH ${inv.vat_pct} %`} v={invoiceMoney(inv.vat)} />
          <View style={s.total}><Text style={{ fontWeight: 700, fontSize: 11 }}>Celkem k úhradě</Text><Text style={s.totalVal}>{invoiceMoney(inv.total)}</Text></View>
        </View>
        <View style={s.pay}>
          {/* QR Platba vektorově – ostrá při tisku i zvětšení (obrázek by se rozmazal). */}
          {qr ? (
            <Svg style={s.qr} viewBox={`-2 -2 ${qr.length + 4} ${qr.length + 4}`}>
              <Rect x={-2} y={-2} width={qr.length + 4} height={qr.length + 4} fill="#ffffff" />
              {qr.flatMap((row, y) => row.map((on, x) => on ? <Rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill="#000000" /> : null))}
            </Svg>
          ) : null}
          <View style={{ flex: 1 }}>
            <Text style={s.payTitle}>Zaplaťte QR platbou</Text>
            <Text style={{ color: MUTED }}>{`Naskenujte kód v bankovní aplikaci – vyplní se účet ${inv.account}, částka ${invoiceMoney(inv.total).replace(/\u00a0/g, " ")} a variabilní symbol ${inv.vs}.`}</Text>
            <Text style={{ color: MUTED, marginTop: 6 }}>
              {inv.starts === "payment" ? "Tarif zapneme hned po připsání platby." : `Tarif bude platit od ${invoiceDate(inv.start_date)}.`} Po přijetí platby vám pošleme daňový doklad.
            </Text>
          </View>
        </View>
        <Text style={s.foot} fixed>Zálohová faktura není daňovým dokladem. Daňový doklad vystaví {inv.operator.name} po přijetí platby. Vystaveno v aplikaci iRemeslo.cz · info@iremeslo.cz</Text>
      </Page>
    </Document>
  );
  return await renderToBuffer(doc);
}
