"use client";

import { useActionState, useState } from "react";
import { assetRate, formatCzk, type AssetUnit } from "@iremeslo/core";
import { parseInput } from "@/lib/money";
import type { AssetRow } from "@/lib/assets";
import { deleteAsset, saveAsset, type AssetState } from "./actions";

const UNIT_HELP: Record<AssetUnit, { life: string; year: string; run: string; per: string }> = {
  km: { life: "Životnost (km)", year: "Najetých km za rok", run: "Palivo a provoz na 1 km (Kč)", per: "km" },
  hod: { life: "Životnost (hodin práce)", year: "Hodin práce za rok", run: "Provoz na 1 hodinu (Kč) – palivo, filtry, trysky", per: "hod" },
  den: { life: "Životnost (pracovních dnů)", year: "Pracovních dnů za rok", run: "Provoz na 1 den (Kč)", per: "den" },
};
const show = (v?: string | number | null) => (v === undefined || v === null || v === "" || Number(v) === 0 ? "" : String(Number(v)).replace(".", ","));

/** Přidání i úprava stroje/auta s živým výpočtem ceny za jednotku. */
export function AssetForm({ asset }: { asset?: AssetRow }) {
  const initial = {
    unit: (asset?.unit ?? "km") as AssetUnit, purchase: show(asset?.purchase_price), residual: show(asset?.residual_value),
    life: asset ? String(asset.lifetime_units) : "", running: show(asset?.running_cost), annual: show(asset?.annual_costs),
    perYear: asset?.units_per_year ? String(asset.units_per_year) : "",
  };
  const [v, setV] = useState(initial);
  // Po přidání nového stroje formulář vyprázdníme (jinak by další stroj zdědil hodnoty předchozího).
  const [state, action, pending] = useActionState<AssetState, FormData>(async (prev, fd) => {
    const r = await saveAsset(prev, fd);
    if (r.ok && !asset) setV(initial);
    return r;
  }, {});
  const h = UNIT_HELP[v.unit];
  const id = asset?.id ?? "new";
  let preview: { text: string; bad?: boolean } | null = null;
  const life = Number(v.life.replace(/\s/g, ""));
  if (v.purchase && Number.isInteger(life) && life > 0) {
    try {
      const r = assetRate({ purchasePrice: parseInput(v.purchase), residualValue: parseInput(v.residual), lifetimeUnits: life, unit: v.unit,
        runningCostPerUnit: parseInput(v.running), annualCosts: parseInput(v.annual), unitsPerYear: Number(v.perYear.replace(/\s/g, "")) || undefined });
      preview = { text: `${formatCzk(r.total)} za ${h.per} (odpis ${formatCzk(r.depreciation)} + provoz ${formatCzk(r.running)} + roční náklady ${formatCzk(r.fixed)})` };
    } catch (e) { preview = { text: e instanceof Error ? e.message : "Zkontrolujte údaje.", bad: true }; }
  }
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  const field = (k: keyof typeof v, label: string, ph?: string, name?: string) => (
    <div>
      <label className="label" htmlFor={`${id}-${k}`}>{label}</label>
      <input className="field num" id={`${id}-${k}`} name={name ?? k} inputMode="decimal" value={v[k]} onChange={set(k)} placeholder={ph} />
    </div>
  );

  return (
    <form action={action} className="space-y-3">
      {asset && <input type="hidden" name="id" value={asset.id} />}
      <div>
        <label className="label" htmlFor={`${id}-name`}>Název</label>
        <input className="field" id={`${id}-name`} name="name" required maxLength={120} defaultValue={asset?.name} placeholder="např. Dodávka Ford Transit, Airless Graco" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor={`${id}-kind`}>Druh</label>
          <select className="field" id={`${id}-kind`} name="kind" defaultValue={asset?.kind ?? "vehicle"}>
            <option value="vehicle">Auto / dodávka</option><option value="machine">Stroj</option><option value="tool">Nářadí</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`${id}-unit`}>Počítat cenu za</label>
          <select className="field" id={`${id}-unit`} name="unit" value={v.unit} onChange={set("unit")}>
            <option value="km">1 km</option><option value="hod">1 hodinu</option><option value="den">1 den</option>
          </select>
        </div>
        {field("purchase", "Pořizovací cena (Kč)", "900000", "purchase_price")}
        {field("residual", "Prodám na konci za (Kč)", "0", "residual_value")}
        {field("life", h.life, v.unit === "km" ? "250000" : v.unit === "hod" ? "1500" : "1000", "lifetime_units")}
        {field("running", h.run, "0", "running_cost")}
        {field("annual", "Roční náklady (Kč) – pojištění, STK, servis", "0", "annual_costs")}
        {field("perYear", h.year, v.unit === "km" ? "40000" : "400", "units_per_year")}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor={`${id}-date`}>Koupeno</label>
          <input className="field" id={`${id}-date`} name="purchased_on" type="date" defaultValue={asset?.purchased_on ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-note`}>Poznámka</label>
          <input className="field" id={`${id}-note`} name="note" maxLength={500} defaultValue={asset?.note ?? ""} />
        </div>
      </div>
      {preview && <p className={`rounded-xl px-3 py-2.5 text-[14px] ${preview.bad ? "bg-warn-soft text-warn" : "bg-ok-soft text-ok"}`} role="status">{preview.text}</p>}
      <button className="btn-primary min-h-11 w-full" disabled={pending}>{pending ? "Ukládám…" : asset ? "Uložit změny" : "Přidat"}</button>
      {state.error && <p className="text-[13px] font-medium text-warn" role="alert">{state.error}</p>}
      {state.ok && <p className="text-[13px] font-medium text-ok" role="status">{state.message}</p>}
    </form>
  );
}

export function DeleteAssetButton({ id, name }: { id: string; name: string }) {
  return (
    <form action={deleteAsset} onSubmit={(e) => { if (!confirm(`Smazat „${name}“? Ve starých zakázkách náklad zůstane.`)) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <button className="min-h-11 text-[13px] text-muted underline hover:text-warn sm:min-h-0">Smazat</button>
    </form>
  );
}
