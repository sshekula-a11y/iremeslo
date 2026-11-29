"use client";

/** Tisk / uložení do PDF (dialog prohlížeče). */
export function PrintButton() {
  return <button type="button" className="btn-primary min-h-11" onClick={() => window.print()}>Vytisknout nebo uložit do PDF</button>;
}
