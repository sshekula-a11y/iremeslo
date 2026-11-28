"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DEFAULT_UNITS } from "@iremeslo/core";
import type { IScannerControls } from "@zxing/browser";
import { addStockItem, moveStock } from "./actions";
import { lookupCode, type ScanResult } from "./scan-actions";
import type { StockItem } from "./StockForms";

type Phase =
  | { k: "scan" }
  | { k: "lookup"; code: string }
  | { k: "found"; code: string; item: StockItem }
  | { k: "new"; code: string; suggestion: { name: string; unit: string; source: string } | null }
  | { k: "done"; message: string };

const qtyText = (v: string | number) => String(Number(v)).replace(".", ",");

/**
 * Čtečka čárových kódů ve skladu: kamera telefonu (EAN, UPC, Code 128, QR…) nebo ruční / USB čtečka do pole.
 * Známý kód → rychlý příjem, výdej (i na zakázku) nebo inventura. Neznámý → nová položka s předvyplněným názvem.
 */
export function BarcodeScanner({ jobs }: { jobs: { id: string; title: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn-primary min-h-11 gap-2" onClick={() => setOpen(true)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M8 8v8M11 8v8M14 8v8M17 8v8" />
        </svg>
        Skenovat kód
      </button>
      {open && <ScannerDialog jobs={jobs} onClose={() => setOpen(false)} />}
    </>
  );
}

function ScannerDialog({ jobs, onClose }: { jobs: { id: string; title: string }[]; onClose: () => void }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ k: "scan" });
  const [error, setError] = useState<string | null>(null);

  const find = useCallback((code: string) => {
    const c = code.replace(/\s+/g, "");
    if (!c) return;
    setError(null);
    setPhase({ k: "lookup", code: c });
    lookupCode(c).then((r: ScanResult) => {
      if (!r.ok) { setError(r.error); setPhase({ k: "scan" }); return; }
      if (r.item) setPhase({ k: "found", code: r.code, item: r.item });
      else setPhase({ k: "new", code: r.code, suggestion: r.suggestion });
    }).catch(() => { setError("Kód se nepodařilo vyhledat. Zkuste to znovu."); setPhase({ k: "scan" }); });
  }, []);

  const finished = (message: string) => { setPhase({ k: "done", message }); router.refresh(); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/60 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="scan-title">
      <div className="max-h-[100dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="scan-title" className="font-display text-[19px] font-extrabold">Čtečka kódů</h2>
          <button type="button" className="btn-ghost min-h-10 px-3 text-[14px]" onClick={onClose}>Zavřít</button>
        </div>

        {phase.k === "scan" && <Camera onCode={find} />}
        {phase.k === "scan" && <ManualCode onCode={find} />}
        {phase.k === "lookup" && <p className="py-10 text-center text-muted" role="status">Hledám kód <span className="num font-semibold text-ink">{phase.code}</span>…</p>}
        {phase.k === "found" && <QuickMove item={phase.item} jobs={jobs} onDone={finished} onBack={() => setPhase({ k: "scan" })} />}
        {phase.k === "new" && <NewItem code={phase.code} suggestion={phase.suggestion} onDone={finished} onBack={() => setPhase({ k: "scan" })} />}
        {phase.k === "done" && (
          <div className="space-y-4 py-2">
            <p className="rounded-xl bg-ok-soft px-4 py-3 font-semibold text-ok" role="status">{phase.message}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary" onClick={() => setPhase({ k: "scan" })}>Skenovat další</button>
              <button type="button" className="btn-ghost" onClick={onClose}>Hotovo</button>
            </div>
          </div>
        )}
        {error && <p className="mt-3 rounded-xl bg-warn-soft px-3 py-2.5 text-[14px] text-warn" role="alert">{error}</p>}
      </div>
    </div>
  );
}

/** Náhled z kamery a průběžné čtení kódu (zadní kamera telefonu). */
function Camera({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"starting" | "on" | "denied" | "none">("starting");

  useEffect(() => {
    let controls: IScannerControls | null = null;
    let stopped = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setState("none"); return; }
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
        const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.ITF, BarcodeFormat.QR_CODE]]]);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 });
        if (stopped || !video.current) return;
        controls = await reader.decodeFromConstraints({ video: { facingMode: { ideal: "environment" } }, audio: false }, video.current, (result, _err, c) => {
          if (!result) return;
          c.stop();
          try { navigator.vibrate?.(80); } catch { /* nepodporuje */ }
          onCode(result.getText());
        });
        if (stopped) controls.stop(); else setState("on");
      } catch (e) {
        const name = (e as { name?: string })?.name;
        setState(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "none");
      }
    })();
    return () => { stopped = true; controls?.stop(); };
  }, [onCode]);

  return (
    <div className="space-y-2">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-ink">
        <video ref={video} className="h-full w-full object-cover" muted playsInline />
        {state === "on" && <div className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-lg border-2 border-accent/90" aria-hidden="true" />}
        {state !== "on" && (
          <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-[15px] text-white/85">
            {state === "starting" ? "Spouštím kameru…" : state === "denied" ? "Prohlížeč nemá přístup ke kameře. Povolte ho v nastavení stránky, nebo zadejte kód níže." : "Kamera není k dispozici. Zadejte kód níže nebo použijte ruční čtečku."}
          </p>
        )}
      </div>
      {state === "on" && <p className="text-center text-[13px] text-muted">Namiřte kameru na čárový kód – načte se sám.</p>}
    </div>
  );
}

/** Ruční zadání – funguje i s USB / Bluetooth čtečkou (píše kód a Enter). */
function ManualCode({ onCode }: { onCode: (code: string) => void }) {
  const [code, setCode] = useState("");
  return (
    <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); onCode(code); }}>
      <label className="sr-only" htmlFor="scan-code">Kód nebo EAN</label>
      <input id="scan-code" className="field num" inputMode="numeric" autoComplete="off" maxLength={40} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Kód / EAN ručně nebo čtečkou" />
      <button className="btn-dark shrink-0" disabled={!code.trim()}>Hledat</button>
    </form>
  );
}

function QuickMove({ item, jobs, onDone, onBack }: { item: StockItem; jobs: { id: string; title: string }[]; onDone: (m: string) => void; onBack: () => void }) {
  const [kind, setKind] = useState<"in" | "out" | "count">("in");
  const [qty, setQty] = useState("1");
  const [job, setJob] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const pick = (k: typeof kind) => { setKind(k); setQty(k === "count" ? qtyText(item.qty) : "1"); };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const fd = new FormData();
    fd.set("id", item.id); fd.set("kind", kind); fd.set("qty", qty); fd.set("job", job); fd.set("note", "Čtečka kódů");
    start(async () => {
      const r = await moveStock({}, fd);
      if (r.error) { setError(r.error); return; }
      onDone(`${kind === "in" ? "Příjem" : kind === "out" ? "Výdej" : "Inventura"}: ${item.name}. ${r.message ?? ""} ${item.unit}`.trim());
    });
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="rounded-xl border border-line p-3">
        <p className="font-semibold">{item.name}</p>
        <p className="text-[14px] text-muted">Na skladě <span className="num font-semibold text-ink">{qtyText(item.qty)} {item.unit}</span>{item.location ? ` · ${item.location}` : ""} · kód <span className="num">{item.code}</span></p>
      </div>
      <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Pohyb">
        {([["in", "Příjem"], ["out", "Výdej"], ["count", "Inventura"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => pick(k)}
            className={`btn min-h-11 ${kind === k ? "bg-ink text-white" : "border border-line bg-white"}`}>{l}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor="scan-qty">{kind === "count" ? "Skutečný stav" : "Množství"} ({item.unit})</label>
          <input id="scan-qty" className="field num" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
        </div>
        {kind === "out" && (
          <div>
            <label className="label" htmlFor="scan-job">Na zakázku (nepovinné)</label>
            <select id="scan-job" className="field" value={job} onChange={(e) => setJob(e.target.value)}>
              <option value="">–</option>
              {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
            </select>
          </div>
        )}
      </div>
      {error && <p className="rounded-xl bg-warn-soft px-3 py-2 text-[14px] text-warn" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={pending}>{pending ? "Ukládám…" : "Zapsat"}</button>
        <button type="button" className="btn-ghost" onClick={onBack} disabled={pending}>Skenovat jiný kód</button>
      </div>
    </form>
  );
}

function NewItem({ code, suggestion, onDone, onBack }: { code: string; suggestion: { name: string; unit: string; source: string } | null; onDone: (m: string) => void; onBack: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    fd.set("code", code);
    if (!String(fd.get("name") ?? "").trim()) { setError("Vyplňte název položky."); return; }
    start(async () => {
      const r = await addStockItem({}, fd);
      if (r.error) { setError(r.error); return; }
      onDone(`${r.message ?? "Přidáno"} – příště ji čtečka pozná podle kódu.`);
    });
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="rounded-xl border border-line p-3 text-[14px]">
        <p>Kód <span className="num font-semibold">{code}</span> ve skladu zatím nemáte.</p>
        <p className="text-muted">{suggestion ? <>Název jsme našli: {suggestion.source}. Zkontrolujte ho.</> : "Výrobek jsme v databázích nenašli – napište název, příště ho čtečka pozná."}</p>
      </div>
      <div>
        <label className="label" htmlFor="scan-name">Název</label>
        <input id="scan-name" name="name" className="field" maxLength={160} defaultValue={suggestion?.name ?? ""} required autoFocus={!suggestion} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="label" htmlFor="scan-unit">Jednotka</label>
          <select id="scan-unit" name="unit" className="field" defaultValue={suggestion?.unit ?? "ks"}>
            {DEFAULT_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="scan-start">Přijmout</label>
          <input id="scan-start" name="qty" className="field num" inputMode="decimal" defaultValue="1" />
        </div>
        <div>
          <label className="label" htmlFor="scan-price">Nákup / j</label>
          <input id="scan-price" name="purchase_price" className="field num" inputMode="decimal" placeholder="Kč" />
        </div>
      </div>
      <p className="text-[12px] text-muted">Název a jednotka výrobku s kódem EAN pomůže poznat výrobek i dalším firmám v iRemeslo. Cenu, množství ani vaši firmu nikdo jiný neuvidí.</p>
      {error && <p className="rounded-xl bg-warn-soft px-3 py-2 text-[14px] text-warn" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={pending}>{pending ? "Ukládám…" : "Přidat na sklad"}</button>
        <button type="button" className="btn-ghost" onClick={onBack} disabled={pending}>Skenovat jiný kód</button>
      </div>
    </form>
  );
}
