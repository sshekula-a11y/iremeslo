"use client";

import Image from "next/image";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { BrowserFrame, SHOT, type Shot } from "./Frames";

type Tab = { key: string; title: string; text: string; shot: Shot; doc?: boolean };

/** Co aplikace umí – vlevo přepínač, vpravo skutečná obrazovka. Slibovat jen to, co aplikace opravdu umí. */
const TABS: Tab[] = [
  { key: "prehled", title: "Přehled", text: "Co tento týden děláte, co čeká na platbu a kolik letos vyděláváte.", shot: SHOT.prehled },
  { key: "zakazka", title: "Zakázka a kalkulace", text: "Práce, materiál s přirážkou, lidé a výdaje. Cenu, náklady i marži vidíte hned.", shot: SHOT.zakazka },
  { key: "nabidka", title: "Cenová nabídka", text: "PDF s logem jedním klepnutím. Zákazník ji přes odkaz přijme a vám přijde e-mail.", shot: SHOT.nabidka, doc: true },
  { key: "faktura", title: "Faktura s QR Platbou", text: "Ze zakázky jedním klepnutím, pro plátce i neplátce DPH. Zákazník zaplatí z mobilu.", shot: SHOT.faktura, doc: true },
  { key: "kalendar", title: "Kalendář", text: "Kdo, kde a kdy pracuje. Celý měsíc i na telefonu.", shot: SHOT.kalendar },
];

export function FeatureTabs({ heading, lead, dark = false }: { heading: string; lead?: string; dark?: boolean }) {
  const [active, setActive] = useState(0);
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const tab = TABS[active];
  // šipky mezi záložkami (vzor WAI-ARIA Tabs)
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + TABS.length) % TABS.length;
    setActive(n);
    refs.current[n]?.focus();
  };
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:gap-10" data-testid="ukazka-funkci">
      <div>
        <h2 className="font-display text-[28px] font-extrabold leading-[1.1] tracking-tight sm:text-[38px]">{heading}</h2>
        {lead && <p className={`mt-2 text-[16px] ${dark ? "text-white/70" : "text-muted"}`}>{lead}</p>}
        <div role="tablist" aria-orientation="vertical" aria-label="Ukázky z aplikace" className="mt-5 flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
          {TABS.map((t, i) => (
            <button key={t.key} ref={(el) => { refs.current[i] = el; }} role="tab" type="button" id={`${id}-t-${t.key}`}
              aria-selected={i === active} aria-controls={`${id}-p`} tabIndex={i === active ? 0 : -1}
              onClick={() => setActive(i)} onKeyDown={(e) => onKey(e, i)}
              className={`shrink-0 rounded-xl border px-4 py-2.5 text-left transition lg:py-3 ${i === active
                ? "border-accent bg-accent-soft text-ink shadow-sm"
                : dark ? "border-white/15 text-white hover:bg-white/10" : "border-transparent hover:bg-white"}`}>
              <span className="block whitespace-nowrap font-display text-[16px] font-bold lg:whitespace-normal">{t.title}</span>
              <span className={`mt-0.5 hidden text-[14px] leading-snug lg:block ${i === active ? "text-ink/75" : dark ? "text-white/60" : "text-muted"}`}>{t.text}</span>
            </button>
          ))}
        </div>
        <Link href="/jak-to-funguje" className={`mt-4 hidden font-semibold underline lg:inline-block ${dark ? "text-accent" : "text-accent-ink"}`}>Projít aplikaci krok za krokem →</Link>
      </div>
      <div role="tabpanel" id={`${id}-p`} aria-labelledby={`${id}-t-${tab.key}`}>
        <p className={`mb-3 text-[15px] lg:hidden ${dark ? "text-white/80" : "text-muted"}`}>{tab.text}</p>
        {tab.doc ? (
          <div className="flex justify-center rounded-2xl bg-paper p-4 sm:p-8">
            <Image key={tab.key} src={tab.shot.src} alt={tab.shot.alt} width={tab.shot.width} height={tab.shot.height}
              sizes="(min-width: 1024px) 480px, 90vw" className="h-auto max-h-[520px] w-auto max-w-full rounded-md border border-line object-contain object-top shadow-[0_18px_40px_rgba(5,38,76,0.16)]" />
          </div>
        ) : (
          <BrowserFrame key={tab.key} shot={tab.shot} sizes="(min-width: 1024px) 720px, 92vw" />
        )}
        <p className={`mt-2 text-[12px] ${dark ? "text-white/50" : "text-muted"}`}>Skutečná obrazovka · ukázková firma se smyšlenými údaji</p>
        <Link href="/jak-to-funguje" className={`mt-3 inline-block font-semibold underline lg:hidden ${dark ? "text-accent" : "text-accent-ink"}`}>Projít aplikaci krok za krokem →</Link>
      </div>
    </div>
  );
}
