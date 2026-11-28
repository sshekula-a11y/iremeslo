"use client";

import { useActionState, useState } from "react";
import { DEFAULT_UNITS } from "@iremeslo/core";
import { addStockItem, moveStock, updateStockItem, type StockState } from "./actions";

export interface StockItem {
  id: string; name: string; unit: string; qty: string; min_qty: string | null; purchase_price: string;
  location: string | null; code: string | null; note: string | null;
}

const show = (v: string | null) => (v === null || v === "" ? "" : String(Number(v)).replace(".", ","));

function Status({ s }: { s: StockState }) {
  if (s.error) return <p className="text-[13px] font-medium text-warn" role="alert">{s.error}</p>;
  if (s.ok) return <p className="text-[13px] font-medium text-ok" role="status">{s.message}</p>;
  return null;
}

/** Společná pole položky (přidání i úprava). */
function ItemFields({ p, item }: { p: string; item?: StockItem }) {
  return (
    <>
      <div>
        <label className="label" htmlFor={`${p}-name`}>Název</label>
        <input className="field" id={`${p}-name`} name="name" required maxLength={160} defaultValue={item?.name} placeholder="např. Malířská barva bílá 15 kg" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor={`${p}-unit`}>Jednotka</label>
          <select className="field" id={`${p}-unit`} name="unit" defaultValue={item?.unit ?? "ks"}>
            {DEFAULT_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`${p}-price`}>Nákupní cena / j</label>
          <input className="field num" id={`${p}-price`} name="purchase_price" inputMode="decimal" defaultValue={show(item?.purchase_price ?? null)} />
        </div>
        <div>
          <label className="label" htmlFor={`${p}-min`}>Hlídat minimum</label>
          <input className="field num" id={`${p}-min`} name="min_qty" inputMode="decimal" defaultValue={show(item?.min_qty ?? null)} placeholder="nehlídat" />
        </div>
        <div>
          <label className="label" htmlFor={`${p}-loc`}>Umístění</label>
          <input className="field" id={`${p}-loc`} name="location" maxLength={80} defaultValue={item?.location ?? ""} placeholder="např. dodávka, sklad A" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor={`${p}-code`}>Kód / EAN</label>
          <input className="field" id={`${p}-code`} name="code" maxLength={40} defaultValue={item?.code ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor={`${p}-note`}>Poznámka</label>
          <input className="field" id={`${p}-note`} name="note" maxLength={500} defaultValue={item?.note ?? ""} />
        </div>
      </div>
    </>
  );
}

export function AddStockForm() {
  const [state, action, pending] = useActionState<StockState, FormData>(addStockItem, {});
  return (
    <form action={action} className="space-y-3" key={state.ok ? state.message : "f"}>
      <ItemFields p="new" />
      <div>
        <label className="label" htmlFor="new-qty">Počáteční stav</label>
        <input className="field num" id="new-qty" name="qty" inputMode="decimal" placeholder="0" />
      </div>
      <button className="btn-primary min-h-11 w-full" disabled={pending}>{pending ? "Ukládám…" : "Přidat na sklad"}</button>
      <Status s={state} />
    </form>
  );
}

export function EditStockForm({ item }: { item: StockItem }) {
  const [state, action, pending] = useActionState<StockState, FormData>(updateStockItem, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={item.id} />
      <ItemFields p={`e-${item.id}`} item={item} />
      <button className="btn-ghost min-h-11 w-full sm:min-h-9" disabled={pending}>{pending ? "Ukládám…" : "Uložit změny"}</button>
      <Status s={state} />
    </form>
  );
}

export function MoveForm({ item, jobs }: { item: StockItem; jobs: { id: string; title: string }[] }) {
  const [state, action, pending] = useActionState<StockState, FormData>(moveStock, {});
  const [kind, setKind] = useState<"in" | "out" | "count">("out");
  const label = { in: "Přijmout", out: "Vydat", count: "Uložit stav" }[kind];
  return (
    <form action={action} className="space-y-3" key={state.ok ? state.message : "m"}>
      <input type="hidden" name="id" value={item.id} />
      <fieldset>
        <legend className="label">Pohyb</legend>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-paper p-1 text-[14px] font-semibold" role="radiogroup">
          {([["out", "Výdej"], ["in", "Příjem"], ["count", "Inventura"]] as const).map(([k, l]) => (
            <label key={k} className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg sm:min-h-9 ${kind === k ? "bg-white shadow-sm" : "text-muted"}`}>
              <input type="radio" name="kind" value={k} className="sr-only" checked={kind === k} onChange={() => setKind(k)} />{l}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label className="label" htmlFor={`m-qty-${item.id}`}>{kind === "count" ? `Skutečný stav (${item.unit})` : `Množství (${item.unit})`}</label>
        <input className="field num" id={`m-qty-${item.id}`} name="qty" inputMode="decimal" required />
      </div>
      {kind === "out" && jobs.length > 0 && (
        <div>
          <label className="label" htmlFor={`m-job-${item.id}`}>Na zakázku <span className="font-normal text-muted">(nepovinné)</span></label>
          <select className="field" id={`m-job-${item.id}`} name="job" defaultValue="">
            <option value="">Bez zakázky</option>
            {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
          </select>
        </div>
      )}
      <div>
        <label className="label" htmlFor={`m-note-${item.id}`}>Poznámka <span className="font-normal text-muted">(nepovinné)</span></label>
        <input className="field" id={`m-note-${item.id}`} name="note" maxLength={300} placeholder={kind === "in" ? "např. nákup DEK, faktura 2026-153" : ""} />
      </div>
      <button className="btn-primary min-h-11 w-full sm:min-h-9" disabled={pending}>{pending ? "Ukládám…" : label}</button>
      <Status s={state} />
    </form>
  );
}
