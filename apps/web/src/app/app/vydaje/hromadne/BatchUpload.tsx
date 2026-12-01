"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatCzk } from "@iremeslo/core";
import { EXPENSE_CATEGORIES } from "@/lib/expenses";
import { toHundredths } from "@/lib/money";
import { prepareReceipt, readUploadedReceipt, uploadReceipt } from "@/lib/receipt-files";
import { discardUpload, saveExpense, type ExpenseFields } from "../actions";
import { EMPTY_EXPENSE, type JobOption } from "../ExpenseForm";

type Status = "waiting" | "upload" | "reading" | "ready" | "error" | "saving" | "saved";
interface Item {
  key: string;
  file: File;
  status: Status;
  path: string | null;
  preview: { url: string; pdf: boolean } | null;
  f: ExpenseFields;
  ai: boolean;
  note: string | null;
  progress: number;
}

const STATUS_TEXT: Partial<Record<Status, string>> = {
  waiting: "Čeká na přečtení…", upload: "Nahrávám…", reading: "Čtu účtenku…", saving: "Ukládám…", saved: "Uloženo ✓",
};

/**
 * Hromadné nahrání: každý vybraný soubor = jedna účtenka. Postupně se nahrají a přečtou (AI, je-li v limitu,
 * jinak bez AI), uživatel v přehledu zkontroluje hlavní údaje, může vše přiřadit k zakázce a uloží jedním tlačítkem.
 */
export function BatchUpload({ companyId, jobs, ai, today, ownIco, jobId = "" }: {
  companyId: string; jobs: JobOption[]; ai: { enabled: boolean; used: number; limit: number }; today: string; ownIco: string | null;
  /** účtenky rovnou k této zakázce (odkaz ze zakázky) */
  jobId?: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [used, setUsed] = useState(ai.used);
  const [message, setMessage] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  /** aktuální seznam i pro asynchronní frontu (stav Reactu se mění až po vykreslení) */
  const itemsRef = useRef<Item[]>([]);
  const commit = (fn: (list: Item[]) => Item[]) => { itemsRef.current = fn(itemsRef.current); setItems(itemsRef.current); };
  const usedRef = useRef(ai.used);
  const working = useRef(false);

  const update = (key: string, patch: Partial<Item> | ((i: Item) => Partial<Item>)) =>
    commit((list) => list.map((i) => (i.key === key ? { ...i, ...(typeof patch === "function" ? patch(i) : patch) } : i)));
  const setField = <K extends keyof ExpenseFields>(key: string, k: K, v: ExpenseFields[K]) => update(key, (i) => ({ f: { ...i.f, [k]: v } }));

  // Odchod bez uložení: nahrané a neuložené účtenky z úložiště smažeme.
  useEffect(() => () => {
    for (const i of itemsRef.current) if (i.path && i.status !== "saved") void discardUpload(i.path);
  }, []);
  useEffect(() => () => { for (const i of itemsRef.current) if (i.preview) URL.revokeObjectURL(i.preview.url); }, []);

  /** Fronta: účtenky čteme po jedné (rozpoznání textu v telefonu je náročné). */
  async function work() {
    if (working.current) return;
    working.current = true;
    try {
      for (;;) {
        const next = itemsRef.current.find((i) => i.status === "waiting");
        if (!next) break;
        const key = next.key;
        update(key, { status: "upload" });
        try {
          const prepared = await prepareReceipt([next.file]);
          const path = await uploadReceipt(companyId, prepared);
          // mezitím odebraná účtenka: soubor hned smažeme
          if (!itemsRef.current.some((i) => i.key === key)) { void discardUpload(path); continue; }
          update(key, { path, preview: { url: URL.createObjectURL(prepared.blob), pdf: prepared.ext === "pdf" }, status: "reading" });
          const canAi = ai.enabled && usedRef.current < ai.limit;
          const r = await readUploadedReceipt(path, prepared, canAi, undefined, (pct) => update(key, { progress: pct }));
          if (r.ai.used) { usedRef.current += 1; setUsed(usedRef.current); }
          update(key, (i) => {
            const f = { ...i.f };
            for (const [k, v] of Object.entries(r.fields)) {
              if (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== "") (f as Record<string, unknown>)[k] = v;
            }
            return { f, ai: r.ai.used, status: "ready", note: r.warning ?? r.ai.note };
          });
        } catch (e) {
          update(key, { status: "error", note: e instanceof Error && /PDF|velk|nahrát/.test(e.message) ? e.message : "Soubor se nepodařilo zpracovat." });
        }
      }
    } finally {
      working.current = false;
    }
  }

  const add = (files: File[]) => {
    setMessage(null);
    const fresh = files.slice(0, 50).map((file): Item => ({
      key: crypto.randomUUID(), file, status: "waiting", path: null, preview: null, ai: false, note: null, progress: 0,
      f: { ...EMPTY_EXPENSE, issueDate: today, jobId },
    }));
    commit((list) => [...list, ...fresh]);
    void work();
  };

  const remove = (key: string) => {
    const i = itemsRef.current.find((x) => x.key === key);
    if (i?.path && i.status !== "saved") void discardUpload(i.path);
    if (i?.preview) URL.revokeObjectURL(i.preview.url);
    commit((list) => list.filter((x) => x.key !== key));
  };

  const toSave = items.filter((i) => i.status === "ready" || i.status === "error" && i.path);
  const busy = items.some((i) => ["waiting", "upload", "reading", "saving"].includes(i.status));
  const total = toSave.reduce((t, i) => t + toHundredths(i.f.total), 0);

  async function saveAll() {
    setMessage(null);
    let ok = 0, bad = 0;
    for (const i of itemsRef.current.filter((x) => (x.status === "ready" || x.status === "error") && x.path)) {
      update(i.key, { status: "saving" });
      const r = await saveExpense(null, i.f, i.path, i.ai ? "ai" : "manual");
      if (r.ok) { ok++; update(i.key, { status: "saved", note: null }); }
      else { bad++; update(i.key, { status: "error", note: r.error }); }
    }
    if (!bad) { router.push(jobId ? `/app/zakazky/${jobId}` : "/app/vydaje"); router.refresh(); return; }
    setMessage(`Uloženo ${ok}, ${bad} ${bad === 1 ? "účtenku" : "účtenek"} je potřeba opravit (označené červeně).`);
  }

  return (
    <div className="space-y-4">
      <section className="card space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-[14px] text-muted">
            Vyberte fotky nebo PDF – každý soubor je jedna účtenka. Přečteme je postupně, vy jen zkontrolujete údaje a uložíte vše najednou.
            Dlouhou účtenku na víc fotek přidejte přes „Přidat výdaj“.
          </p>
          {ai.enabled && <span className="num rounded-full bg-paper px-2.5 py-1 text-[12px] text-muted ring-1 ring-line">AI tento měsíc: {used} / {ai.limit}</span>}
        </div>
        <button type="button" className="btn-primary" onClick={() => input.current?.click()}>{items.length ? "+ Přidat další účtenky" : "Vybrat účtenky"}</button>
        <input ref={input} type="file" accept="image/*,application/pdf" multiple className="sr-only" tabIndex={-1} aria-label="Vybrat účtenky"
          onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; if (files.length) add(files); }} />
      </section>

      {items.length > 0 && (
        <>
          {jobs.length > 0 && (
            <div className="card flex flex-wrap items-end gap-3 p-4">
              <div className="min-w-0 flex-1">
                <label className="label" htmlFor="b-job-all">Přiřadit všechny k zakázce</label>
                <select id="b-job-all" className="field" defaultValue={jobId} onChange={(e) => { const v = e.target.value; commit((l) => l.map((i) => ({ ...i, f: { ...i.f, jobId: v } }))); }}>
                  <option value="">— bez zakázky —</option>
                  {jobs.map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}
                </select>
              </div>
            </div>
          )}

          <ul className="space-y-3" aria-label="Účtenky">
            {items.map((i, n) => {
              const rows = i.f.vatRows;
              const base = rows.reduce((t, r) => t + toHundredths(r.base), 0), vat = rows.reduce((t, r) => t + toHundredths(r.vat), 0);
              const foreign = !!i.f.buyerIco && !!ownIco && i.f.buyerIco !== ownIco;
              const editable = i.status === "ready" || i.status === "error";
              return (
                <li key={i.key} className={`card space-y-3 p-3 ${i.status === "error" ? "ring-2 ring-warn" : ""}`} aria-label={`Účtenka ${n + 1}`}>
                  <div className="flex items-start gap-3">
                    {i.preview && !i.preview.pdf
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={i.preview.url} alt={`Účtenka ${n + 1}`} className="h-20 w-16 shrink-0 rounded-lg object-cover ring-1 ring-line" />
                      : <span className="flex h-20 w-16 shrink-0 items-center justify-center rounded-lg bg-paper text-[24px] ring-1 ring-line" aria-hidden="true">{i.preview?.pdf ? "📄" : "🧾"}</span>}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold">{i.file.name}</p>
                      <p className="text-[13px] text-muted" role="status">
                        {STATUS_TEXT[i.status] ?? (i.ai ? "Přečetla AI – zkontrolujte." : "Přečteno – zkontrolujte.")}
                        {i.status === "reading" && i.progress > 0 ? ` ${i.progress} %` : ""}
                      </p>
                      {i.note && <p className={`text-[13px] ${i.status === "error" ? "font-semibold text-warn" : "text-muted"}`}>{i.note}</p>}
                    </div>
                    {i.status !== "saved" && i.status !== "saving" && (
                      <button type="button" className="flex size-10 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-paper hover:text-warn"
                        aria-label={`Odebrat účtenku ${n + 1}`} onClick={() => remove(i.key)}>✕</button>
                    )}
                  </div>
                  {editable && (
                    <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr]">
                      <div>
                        <label className="label" htmlFor={`b-supplier-${n}`}>Dodavatel</label>
                        <input id={`b-supplier-${n}`} className="field" value={i.f.supplierName} maxLength={200} onChange={(e) => setField(i.key, "supplierName", e.target.value)} />
                      </div>
                      <div>
                        <label className="label" htmlFor={`b-date-${n}`}>Datum</label>
                        <input id={`b-date-${n}`} type="date" className="field" max={today} value={i.f.issueDate} onChange={(e) => setField(i.key, "issueDate", e.target.value)} />
                      </div>
                      <div>
                        <label className="label" htmlFor={`b-total-${n}`}>Celkem s DPH</label>
                        <input id={`b-total-${n}`} className="field num" inputMode="decimal" value={i.f.total} onChange={(e) => setField(i.key, "total", e.target.value)} />
                      </div>
                      <div>
                        <label className="label" htmlFor={`b-cat-${n}`}>Kategorie</label>
                        <select id={`b-cat-${n}`} className="field" value={i.f.category} onChange={(e) => setField(i.key, "category", e.target.value)}>
                          {EXPENSE_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                      </div>
                      {jobs.length > 0 && (
                        <div className="sm:col-span-2">
                          <label className="label" htmlFor={`b-job-${n}`}>K zakázce</label>
                          <select id={`b-job-${n}`} className="field" value={i.f.jobId} onChange={(e) => setField(i.key, "jobId", e.target.value)}>
                            <option value="">— bez zakázky —</option>
                            {jobs.map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}
                          </select>
                        </div>
                      )}
                      <p className="num text-[13px] text-muted sm:col-span-3">
                        {i.f.docNumber ? `Doklad ${i.f.docNumber} · ` : ""}
                        {rows.length ? `Bez DPH ${formatCzk(base)} · DPH ${formatCzk(vat)}` : "Bez rozpisu DPH"}
                        {i.f.supplierIco ? ` · IČO ${i.f.supplierIco}` : ""}
                      </p>
                      {foreign && <p role="alert" className="text-[13px] font-semibold text-warn sm:col-span-3">Doklad je na jiné IČO ({i.f.buyerIco}) – do nákladů si ho dát nejde.</p>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {message && <p role="alert" className="rounded-[10px] bg-warn-soft px-3 py-2 text-[14px] text-warn">{message}</p>}
          <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="num text-[14px]"><strong>{toSave.length}</strong> {toSave.length === 1 ? "účtenka" : toSave.length >= 2 && toSave.length <= 4 ? "účtenky" : "účtenek"} · celkem <strong>{formatCzk(total)}</strong></p>
            <button type="button" className="btn-primary" disabled={busy || toSave.length === 0} onClick={() => void saveAll()}>
              {busy ? "Čtu účtenky…" : `Uložit vše (${toSave.length})`}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
