"use client";

/**
 * Účtenka v prohlížeči: příprava souboru (zmenšení fotky, spojení víc fotek jedné dlouhé účtenky do jednoho
 * obrázku), nahrání do úložiště firmy a přečtení údajů – AI (je-li zapnutá a v limitu), jinak bez AI
 * (PDF přečte server, fotku telefon: QR Platba + rozpoznání textu). Společné pro formulář výdaje i hromadné nahrání.
 */
import { createClient } from "@/lib/supabase/client";
import { recognizeText, scanPaymentQr } from "@/lib/receipt-ocr";
import { readReceipt, readReceiptLocal, type ExpenseFields } from "@/app/app/vydaje/actions";

export interface PreparedReceipt {
  blob: Blob;
  ext: "jpg" | "pdf";
  /** původní fotky (pro QR Platbu – ve spojeném obrázku by byl QR kód příliš malý) */
  parts: Blob[];
}

const isPdf = (f: File) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf");
const toJpeg = (c: HTMLCanvasElement) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("obrázek"))), "image/jpeg", 0.85));

/** Jedna fotka: delší strana nejvýš 2000 px. Víc fotek: pod sebe ve stejné šířce (nejvýš 1400 px), výška nejvýš 12 000 px. */
export async function prepareReceipt(files: (File | Blob)[]): Promise<PreparedReceipt> {
  const list = files.filter(Boolean);
  if (!list.length) throw new Error("žádný soubor");
  const pdf = list.find((f) => f instanceof File && isPdf(f));
  if (pdf) {
    if (list.length > 1) throw new Error("PDF nahrajte samostatně.");
    return { blob: pdf, ext: "pdf", parts: [] };
  }
  const bitmaps = await Promise.all(list.map((f) => createImageBitmap(f)));
  try {
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    if (bitmaps.length === 1) {
      const b = bitmaps[0]!;
      const scale = Math.min(1, 2000 / Math.max(b.width, b.height));
      c.width = Math.max(1, Math.round(b.width * scale));
      c.height = Math.max(1, Math.round(b.height * scale));
      ctx.drawImage(b, 0, 0, c.width, c.height);
    } else {
      let width = Math.min(1400, Math.max(...bitmaps.map((b) => b.width)));
      let heights = bitmaps.map((b) => Math.round(b.height * (width / b.width)));
      const total = heights.reduce((a, h) => a + h, 0);
      if (total > 12000) { // velmi dlouhá účtenka: zmenšit celé
        const k = 12000 / total;
        width = Math.max(1, Math.round(width * k));
        heights = heights.map((h) => Math.max(1, Math.round(h * k)));
      }
      c.width = width;
      c.height = heights.reduce((a, h) => a + h, 0);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      let y = 0;
      bitmaps.forEach((b, i) => { ctx.drawImage(b, 0, y, width, heights[i]!); y += heights[i]!; });
    }
    return { blob: await toJpeg(c), ext: "jpg", parts: list };
  } finally {
    bitmaps.forEach((b) => b.close());
  }
}

/** Nahraje připravenou účtenku do složky firmy; vrátí cestu v úložišti. */
export async function uploadReceipt(companyId: string, r: PreparedReceipt): Promise<string> {
  if (r.blob.size > 10 * 1024 * 1024) throw new Error(r.ext === "pdf" ? "PDF je příliš velké (nejvýš 10 MB)." : "Fotka je příliš velká.");
  const path = `${companyId}/expenses/${crypto.randomUUID()}.${r.ext}`;
  const { error } = await createClient().storage.from("files").upload(path, r.blob, { contentType: r.ext === "pdf" ? "application/pdf" : "image/jpeg", upsert: false });
  if (error) throw new Error("Soubor se nepodařilo nahrát.");
  return path;
}

export interface ReadResult {
  fields: Partial<ExpenseFields>;
  /** co se přečetlo bez AI (pro hlášku), null když četla AI */
  found: string[] | null;
  ai: { used: boolean; readable: boolean; note: string | null };
  /** hláška o limitu AI nebo chyba čtení (údaje pak doplní uživatel) */
  warning: string | null;
}

/**
 * Přečte nahranou účtenku. `canAi` = AI je zapnutá a v limitu (spotřebuje jedno čtení).
 * `onPhase` hlásí „reading“ (AI) / „ocr“ (bez AI), `onProgress` 0–100 u rozpoznání textu.
 */
export async function readUploadedReceipt(path: string, r: PreparedReceipt, canAi: boolean,
  onPhase?: (p: "reading" | "ocr") => void, onProgress?: (pct: number) => void): Promise<ReadResult> {
  let warning: string | null = null;
  if (canAi) {
    onPhase?.("reading");
    const res = await readReceipt(path);
    if (res.ok) {
      return { fields: res.fields, found: null, ai: { used: true, readable: res.readable, note: res.readable ? res.note || null : "Doklad se nepodařilo spolehlivě přečíst – údaje prosím doplňte nebo opravte." }, warning: null };
    }
    if (res.error.includes("limit")) warning = res.error;
  }

  onPhase?.("ocr");
  onProgress?.(0);
  let res: Awaited<ReturnType<typeof readReceiptLocal>>;
  let qr: Awaited<ReturnType<typeof scanPaymentQr>> = null;
  if (r.ext === "pdf") {
    res = await readReceiptLocal({ path });
  } else {
    for (const part of r.parts) { qr = await scanPaymentQr(part); if (qr) break; }
    const text = await recognizeText(r.blob, onProgress);
    res = await readReceiptLocal({ text });
  }
  const fields: Partial<ExpenseFields> = res.ok ? { ...res.fields } : {};
  const found = res.ok ? [...res.found] : [];
  if (qr?.amount) {
    Object.assign(fields, { total: qr.amount.toFixed(2).replace(".", ","), kind: "invoice", paidMethod: "bank" });
    if (!found.includes("částka")) found.push("částka (QR)");
  }
  if (qr?.vs) fields.docNumber = qr.vs;
  if (res.ok && res.fields.supplierName) found.unshift("dodavatel");
  if (!res.ok && !qr) warning = warning ?? res.error;
  return { fields, found, ai: { used: false, readable: true, note: null }, warning };
}
