"use client";

import { useState, useTransition } from "react";
import { parseCatalogCsv, type ImportRow } from "@/lib/catalog/admin";
import { importCatalog, type ImportResult } from "../actions";

/** Načtení souboru v prohlížeči → náhled (ověří databáze, nic neuloží) → uložení. */
export function ImportForm() {
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [res, setRes] = useState<ImportResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const load = async (file: File | undefined) => {
    setRows(null); setRes(null); setErr(null);
    if (!file) return;
    if (file.size > 5_000_000) { setErr("Soubor je větší než 5 MB."); return; }
    const text = await file.text();
    let parsed: ImportRow[];
    try {
      parsed = /\.json$/i.test(file.name) || text.trim().startsWith("[") ? (JSON.parse(text) as ImportRow[]) : parseCatalogCsv(text);
    } catch { setErr("Soubor se nepodařilo přečíst – zkontrolujte formát JSON."); return; }
    if (!Array.isArray(parsed) || parsed.length === 0) { setErr("Soubor neobsahuje žádné řádky."); return; }
    setRows(parsed);
    start(async () => setRes(await importCatalog(parsed, false)));
  };

  return (
    <div className="card space-y-4 p-4 sm:p-5">
      <div>
        <label className="label" htmlFor="soubor">Soubor CSV nebo JSON</label>
        <input id="soubor" type="file" accept=".csv,.json,text/csv,application/json" className="field" onChange={(e) => load(e.target.files?.[0])} />
      </div>
      {err && <p className="text-[14px] font-semibold text-warn" role="alert">{err}</p>}
      {pending && <p className="text-[14px] text-muted">Ověřuji…</p>}
      {res?.error && <p className="text-[14px] font-semibold text-warn" role="alert">{res.error}</p>}
      {res && !res.error && (
        <div className="space-y-3" data-testid="import-nahled">
          <p className="text-[15px]">
            {res.applied ? <strong className="text-ok">Uloženo: </strong> : <strong>Náhled: </strong>}
            {res.new ?? 0} nových, {res.updated ?? 0} úprav{(res.errors?.length ?? 0) > 0 && <>, <strong className="text-warn">{res.errors!.length} chyb</strong></>} (z {rows?.length ?? 0} řádků).
          </p>
          {(res.errors?.length ?? 0) > 0 && (
            <ul className="list-disc space-y-0.5 pl-5 text-[14px] text-warn">{res.errors!.slice(0, 50).map((e, i) => <li key={i}>Řádek {e.row}: {e.error}</li>)}</ul>
          )}
          {!res.applied && (res.preview?.length ?? 0) > 0 && (
            <div className="max-h-80 overflow-auto rounded-xl border border-line">
              <table className="w-full text-[13px]"><tbody className="divide-y divide-line">
                {res.preview!.map((p) => <tr key={p.row}><td className="px-2 py-1 num text-muted">{p.row}</td><td className="px-2 py-1">{p.action}</td><td className="px-2 py-1 font-semibold">{p.name}</td><td className="px-2 py-1 text-muted">{p.path}</td></tr>)}
              </tbody></table>
            </div>
          )}
          {!res.applied && res.ok && rows && (
            <button type="button" className="btn-primary min-h-10" disabled={pending} onClick={() => start(async () => setRes(await importCatalog(rows, true)))}>
              Uložit {(res.new ?? 0) + (res.updated ?? 0)} položek
            </button>
          )}
          {!res.ok && !res.applied && <p className="text-[14px] text-muted">Opravte chyby v souboru a nahrajte ho znovu – uložit jde jen soubor bez chyb.</p>}
        </div>
      )}
    </div>
  );
}
