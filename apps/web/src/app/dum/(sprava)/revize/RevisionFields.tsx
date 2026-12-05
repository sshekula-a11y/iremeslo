"use client";

import { useState } from "react";
import { REVISION_KIND, type RevisionKind } from "@/lib/svj-labels";

/** Druh revize → předvyplní název a obvyklý interval. */
export function RevisionFields({ kind: k0 = "elektro", title: t0 = "", months: m0 }: { kind?: RevisionKind; title?: string; months?: number }) {
  const [kind, setKind] = useState<RevisionKind>(k0);
  const [title, setTitle] = useState(t0 || REVISION_KIND[k0].label);
  const [months, setMonths] = useState(String(m0 ?? REVISION_KIND[k0].months));
  return (
    <>
      <label className="block"><span className="label">Druh</span>
        <select name="kind" className="field" value={kind} onChange={(e) => {
          const k = e.target.value as RevisionKind;
          if (!title || title === REVISION_KIND[kind].label) setTitle(REVISION_KIND[k].label);
          if (months === String(REVISION_KIND[kind].months)) setMonths(String(REVISION_KIND[k].months));
          setKind(k);
        }}>
          {Object.entries(REVISION_KIND).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select></label>
      <label className="block"><span className="label">Název</span><input name="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className="field" /></label>
      <label className="block"><span className="label">Interval (měsíců)</span>
        <input name="interval_months" value={months} onChange={(e) => setMonths(e.target.value)} inputMode="numeric" required className="field" />
        <span className="mt-1 block text-[12px] text-muted">Předvyplněný interval je orientační – řiďte se revizní zprávou a předpisy.</span></label>
    </>
  );
}
