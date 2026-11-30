"use client";

import { useState } from "react";
import { zipSync } from "fflate";
import { buildXlsx } from "@/lib/contacts-io";
import { expenseExport, type ExpenseExport } from "./actions";

const money = (h: number) => (h / 100).toFixed(2).replace(".", ",");

function xlsx(d: ExpenseExport): Uint8Array {
  const head = ["Datum", "Druh", "Číslo dokladu", "Dodavatel", "IČO dodavatele", "Odběratel na dokladu", "Kategorie", "Zakázka", "Co", "Platba",
    "Sazby DPH", "Bez DPH", "DPH", "S DPH", "Měna", "Soubor účtenky"];
  const rows = d.rows.map((r) => [r.date, r.kind, r.number, r.supplier, r.supplierIco, r.buyer, r.category, r.job, r.description, r.paid,
    r.rates, money(r.base), money(r.vat), money(r.gross), r.currency, r.file ? `uctenky/${r.file.name}` : ""]);
  const s = d.summary;
  const foot = [[], ["Celkem (CZK)", "", "", "", "", "", "", "", "", "", "", money(s.base), money(s.vat), money(s.gross)],
    ...s.byRate.map((x) => [`DPH ${x.rate} %`, "", "", "", "", "", "", "", "", "", "", money(x.base), money(x.vat), ""])];
  return buildXlsx([head, ...rows, ...foot], "Výdaje");
}

function download(data: Uint8Array | Blob, name: string, type: string) {
  const blob = data instanceof Blob ? data : new Blob([data.buffer as ArrayBuffer], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Stažení pro účetní: Excel, PDF přehled, nebo vše v ZIPu (Excel + PDF + soubory účtenek pojmenované podle data a dodavatele). */
export function SummaryExport({ periodKey }: { periodKey: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(kind: "xlsx" | "pdf" | "zip") {
    setError(null); setDone(null); setBusy("Načítám výdaje…");
    try {
      const d = await expenseExport(periodKey);
      const base = `vydaje_${d.period.key}`;
      if (kind === "xlsx") { download(xlsx(d), `${base}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"); setDone("Excel stažen."); return; }
      setBusy("Vytvářím PDF přehled…");
      const { expenseSummaryPdf } = await import("@/lib/documents/expense-summary-pdf");
      const pdf = await expenseSummaryPdf(d);
      if (kind === "pdf") { download(pdf, `${base}.pdf`, "application/pdf"); setDone("PDF staženo."); return; }
      const files: Record<string, Uint8Array> = { [`${base}.xlsx`]: xlsx(d), [`${base}.pdf`]: new Uint8Array(await pdf.arrayBuffer()) };
      const withFile = d.rows.filter((r) => r.file && d.urls[r.file.path]);
      let i = 0, failed = 0;
      for (const r of withFile) {
        i++;
        setBusy(`Stahuji účtenky ${i} z ${withFile.length}…`);
        try {
          const res = await fetch(d.urls[r.file!.path]!);
          if (!res.ok) throw new Error(String(res.status));
          files[`uctenky/${r.file!.name}`] = new Uint8Array(await res.arrayBuffer());
        } catch { failed++; }
      }
      setBusy("Balím ZIP…");
      download(zipSync(files, { level: 0 }), `${base}.zip`, "application/zip");
      setDone(`ZIP stažen: ${d.rows.length} dokladů, ${withFile.length - failed} souborů účtenek${failed ? ` (${failed} se nepodařilo stáhnout)` : ""}${d.tooMany ? ". Soubory jen prvních 500 účtenek – zvolte kratší období." : "."}`);
    } catch {
      setError("Stažení se nepodařilo. Zkuste to znovu.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" disabled={!!busy} onClick={() => void run("zip")}>Stáhnout vše (ZIP)</button>
        <button type="button" className="btn-ghost" disabled={!!busy} onClick={() => void run("xlsx")}>Excel</button>
        <button type="button" className="btn-ghost" disabled={!!busy} onClick={() => void run("pdf")}>PDF přehled</button>
      </div>
      <p className="text-[13px] text-muted">ZIP obsahuje Excel se všemi doklady, PDF přehled a fotky / PDF účtenek pojmenované podle data a dodavatele.</p>
      {busy && <p role="status" className="text-[14px] text-muted">{busy}</p>}
      {done && <p role="status" className="rounded-[10px] bg-ok-soft px-3 py-2 text-[14px] text-ok">{done}</p>}
      {error && <p role="alert" className="rounded-[10px] bg-warn-soft px-3 py-2 text-[14px] text-warn">{error}</p>}
    </div>
  );
}
