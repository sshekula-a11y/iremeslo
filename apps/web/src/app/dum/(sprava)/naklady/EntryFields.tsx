"use client";

import { useState } from "react";
import { COST_CATEGORY, INCOME_CATEGORY, type EntryKind } from "@/lib/svj-labels";

/** Druh (náklad/příjem) → nabídka kategorií; ostatní pole položky. */
export function EntryFields({ kind: k0 = "naklad", category, date, amount, counterparty, documentNumber, description, building, buildings }: {
  kind?: EntryKind; category?: string; date: string; amount?: string; counterparty?: string; documentNumber?: string; description?: string;
  building?: string | null; buildings: { id: string; name: string }[];
}) {
  const [kind, setKind] = useState<EntryKind>(k0);
  const cats = kind === "prijem" ? INCOME_CATEGORY : COST_CATEGORY;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <label className="block"><span className="label">Druh</span>
          <select name="kind" className="field" value={kind} onChange={(e) => setKind(e.target.value as EntryKind)}>
            <option value="naklad">Náklad</option><option value="prijem">Příjem</option>
          </select></label>
        <label className="block"><span className="label">Datum</span>
          <input name="entry_date" type="date" defaultValue={date} required className="field" /></label>
      </div>
      <label className="block"><span className="label">Kategorie</span>
        <select key={kind} name="category" className="field" defaultValue={category && category in cats ? category : Object.keys(cats)[0]}>
          {Object.entries(cats).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block"><span className="label">Částka (Kč)</span>
          <input name="amount" defaultValue={amount} required inputMode="decimal" className="field" placeholder="1 500" /></label>
        <label className="block"><span className="label">Číslo dokladu</span>
          <input name="document_number" defaultValue={documentNumber} maxLength={40} className="field" /></label>
      </div>
      <label className="block"><span className="label">{kind === "prijem" ? "Od koho" : "Dodavatel"}</span>
        <input name="counterparty" defaultValue={counterparty} maxLength={200} className="field" /></label>
      <label className="block"><span className="label">Poznámka</span>
        <input name="description" defaultValue={description} maxLength={500} className="field" /></label>
      {buildings.length > 1 && (
        <label className="block"><span className="label">Dům</span>
          <select name="building" className="field" defaultValue={building ?? ""}>
            <option value="">Celé společenství</option>
            {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select></label>
      )}
    </div>
  );
}
