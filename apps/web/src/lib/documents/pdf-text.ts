import "server-only";
import type { TextItem } from "./pdf-import";

/**
 * pdf.js na serveru. Pracovní část (pdf.worker.mjs) knihovna jinak načítá až za běhu podle cesty, kterou
 * Vercel do balíčku funkce nezahrne – v produkci pak čtení PDF selže (lokálně funguje, tam je celé node_modules).
 * Proto ji importujeme přímo (tím se zahrne) a předáme ji přes globalThis.pdfjsWorker, kde ji pdf.js hledá nejdřív.
 */
async function loadPdfjs() {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.mjs"),
  ]);
  const g = globalThis as { pdfjsWorker?: unknown };
  g.pdfjsWorker ??= worker;
  return pdfjs;
}

/** Textové položky PDF (pdf.js na serveru). `pages` = kolik stran číst (faktura má údaje obvykle na první). */
export async function pdfText(bytes: Uint8Array, pages = 1): Promise<TextItem[][]> {
  const { getDocument } = await loadPdfjs();
  const task = getDocument({ data: bytes, useSystemFonts: false, disableFontFace: true });
  try {
    const doc = await task.promise;
    const out: TextItem[][] = [];
    for (let n = 1; n <= Math.min(pages, doc.numPages); n++) {
      const tc = await (await doc.getPage(n)).getTextContent();
      out.push(tc.items.flatMap((i) => ("str" in i ? [{ str: i.str, x: i.transform[4] as number, y: i.transform[5] as number, w: i.width }] : [])));
    }
    return out;
  } catch (e) {
    // do logu serveru (Vercel), ať je příčina vidět; uživatel dostane srozumitelnou hlášku od volajícího
    console.error("pdfText:", e instanceof Error ? e.message : e);
    throw e;
  } finally {
    await task.destroy();
  }
}
