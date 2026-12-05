"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

interface Turn { role: "user" | "assistant"; content: string; error?: boolean }

const STORE = "iremeslo-ai-ucetni";
const SUGGESTIONS = [
  "Vyplatí se mi letos víc výdajový paušál, nebo skutečné výdaje?",
  "Kdy a kolik mám platit zálohy na sociální a zdravotní pojištění?",
  "Kdy se musím stát plátcem DPH a co to pro mě znamená?",
  "Jaké náležitosti musí mít faktura, kterou vystavuji?",
  "Můžu si dát do výdajů nákup nářadí a pracovního oblečení?",
];

export function ChatClient({ enabled, used: used0, limit }: { enabled: boolean; used: number; limit: number }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [used, setUsed] = useState(used0);
  const [loaded, setLoaded] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);

  // Rozhovor drží jen tato karta prohlížeče (po zavření zmizí).
  useEffect(() => {
    let saved: Turn[] = [];
    try { saved = JSON.parse(sessionStorage.getItem(STORE) ?? "[]") as Turn[]; } catch { /* nic uloženého */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- načtení z úložiště prohlížeče až po vykreslení
    if (Array.isArray(saved) && saved.length) setTurns(saved);
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { sessionStorage.setItem(STORE, JSON.stringify(turns.filter((t) => !t.error))); } catch { /* úložiště nedostupné */ }
  }, [turns, loaded]);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [turns]);

  const left = Math.max(0, limit - used);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    const history = turns.filter((t) => !t.error && t.content);
    const outgoing: Turn[] = [...history, { role: "user", content: q }];
    setTurns([...outgoing, { role: "assistant", content: "" }]);
    setText("");
    setBusy(true);
    const ctrl = new AbortController();
    abort.current = ctrl;
    const setAnswer = (fn: (prev: Turn) => Turn) => setTurns((ts) => [...ts.slice(0, -1), fn(ts[ts.length - 1]!)]);
    try {
      const res = await fetch("/api/ucetni/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: outgoing.map(({ role, content }) => ({ role, content })) }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        setAnswer(() => ({ role: "assistant", content: err?.error ?? "Dotaz se nepodařilo odeslat. Zkuste to znovu.", error: true }));
        return;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const raw = buf.slice(0, nl);
          buf = buf.slice(nl + 1);
          if (!raw) continue;
          const ev = JSON.parse(raw) as { t: "text" | "error" | "done"; v?: string; used?: number | null; cut?: boolean };
          if (ev.t === "text") setAnswer((p) => ({ ...p, content: p.content + (ev.v ?? "") }));
          else if (ev.t === "error") setAnswer((p) => ({ role: "assistant", content: p.content ? `${p.content}\n\n${ev.v}` : ev.v ?? "", error: true }));
          else if (ev.t === "done") {
            if (typeof ev.used === "number") setUsed(ev.used);
            if (ev.cut) setAnswer((p) => ({ ...p, content: `${p.content}\n\n(Odpověď je zkrácená – zeptejte se na pokračování.)` }));
          }
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setAnswer((p) => ({ role: "assistant", content: p.content || "Spojení se přerušilo. Zkuste to znovu.", error: true }));
      else setAnswer((p) => (p.content ? p : { role: "assistant", content: "Zastaveno.", error: true }));
    } finally {
      setBusy(false);
      abort.current = null;
    }
  }

  if (!enabled) {
    return (
      <div className="card p-4 text-[14px]" role="status">
        AI účetní zatím není zapnutá – provozovatel ještě nenastavil přístup k AI. Daňový přehled, termíny a podklady pro přiznání
        najdete na stránce <Link href="/app/ucetni" className="font-semibold text-accent-ink underline">Daně a odvody</Link>.
      </div>
    );
  }

  return (
    <div className="card flex flex-col" data-testid="ai-chat">
      <div className="min-h-[16rem] space-y-3 p-4" aria-live="polite">
        {turns.length === 0 ? (
          <div>
            <p className="text-[14px] font-semibold">Na co se můžete zeptat:</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <li key={s}>
                  <button type="button" onClick={() => ask(s)} disabled={left === 0}
                    className="rounded-2xl bg-paper px-3 py-2 text-left text-[14px] ring-1 ring-line hover:bg-white disabled:opacity-50">{s}</button>
                </li>
              ))}
            </ul>
          </div>
        ) : turns.map((t, i) => (
          <div key={i} data-role={t.role} data-error={t.error ? "1" : undefined} className={t.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed ${
              t.role === "user" ? "bg-ink text-white" : t.error ? "bg-warn-soft text-warn" : "bg-paper ring-1 ring-line"}`}>
              {t.content || (busy && i === turns.length - 1 ? <span className="text-muted">Účetní přemýšlí…</span> : null)}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form className="space-y-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
        <label htmlFor="dotaz" className="sr-only">Váš dotaz</label>
        <textarea id="dotaz" className="field min-h-20" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)}
          placeholder={left === 0 ? "Limit dotazů na tento měsíc je vyčerpaný." : "Napište dotaz, např. „Co si můžu dát do nákladů za auto?“"}
          disabled={left === 0}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(text); } }} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] text-muted">Tento měsíc zbývá <span className="num font-semibold text-ink" data-testid="ai-zbyva">{left}</span> z {limit} dotazů. Enter odešle, Shift+Enter nový řádek.</p>
          <div className="flex gap-2">
            {turns.length > 0 && !busy && (
              <button type="button" className="btn-ghost min-h-10 px-3 text-[14px]" onClick={() => setTurns([])}>Nový rozhovor</button>
            )}
            {busy
              ? <button type="button" className="btn-ghost min-h-10 px-3 text-[14px]" onClick={() => abort.current?.abort()}>Zastavit</button>
              : <button className="btn-primary min-h-10 px-4 text-[14px]" disabled={!text.trim() || left === 0}>Zeptat se</button>}
          </div>
        </div>
      </form>
    </div>
  );
}
