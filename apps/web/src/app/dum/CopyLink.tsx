"use client";

import { useState } from "react";

/** Odkaz pro hlášení závad s tlačítkem Kopírovat. */
export function CopyLink({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input readOnly value={url} className="field h-10 min-w-0 flex-1 text-[13px]" aria-label="Odkaz pro hlášení závad" data-testid="report-link" onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="btn-dark h-10" onClick={async () => {
        try { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* bez schránky */ }
      }}>{done ? "Zkopírováno" : "Kopírovat"}</button>
    </div>
  );
}
