"use client";

import { useActionState, useState } from "react";
import { assetRate, formatCzk, fuelCostPerKm, fuelPriceWithoutVat, type AssetUnit } from "@iremeslo/core";
import { parseInput } from "@/lib/money";
import { FUEL_LABEL, FUEL_SHORT, FUEL_TYPES, fuelWeek, type AssetRow, type FuelPrice, type FuelType } from "@/lib/assets";
import { deleteAsset, saveAsset, type AssetState } from "./actions";

const UNIT_HELP: Record<AssetUnit, { life: string; year: string; run: string; per: string }> = {
  km: { life: "Životnost (km)", year: "Najetých km za rok", run: "Palivo na 1 km (Kč)", per: "km" },
  hod: { life: "Životnost (hodin práce)", year: "Hodin práce za rok", run: "Provoz na 1 hodinu (Kč) – palivo, filtry, trysky", per: "hod" },
  den: { life: "Životnost (pracovních dnů)", year: "Pracovních dnů za rok", run: "Provoz na 1 den (Kč)", per: "den" },
};
const show = (v?: string | number | null) => (v === undefined || v === null || v === "" || Number(v) === 0 ? "" : String(Number(v)).replace(".", ","));

/** Přidání i úprava stroje/auta s živým výpočtem ceny za jednotku. */
export function AssetForm({ asset, fuel = [], vatPayer = false }: { asset?: AssetRow; fuel?: FuelPrice[]; vatPayer?: boolean }) {
  const initial = {
    unit: (asset?.unit ?? "km") as AssetUnit, purchase: show(asset?.purchase_price), residual: show(asset?.residual_value),
    life: asset ? String(asset.lifetime_units) : "", running: show(asset?.running_cost), annual: show(asset?.annual_costs),
    perYear: asset?.units_per_year ? String(asset.units_per_year) : "",
    fuelPrice: show(asset?.fuel_price), fuelUse: show(asset?.fuel_consumption),
    // Nové auto: nafta s automatickou cenou; dřívější auto bez druhu paliva = vlastní cena („“).
    fuelType: (asset ? asset.fuel_type ?? "" : "diesel") as FuelType | "",
    // Ojeté auto/stroj: najeto při koupi → odpis jen na zbývající životnost.
    condition: asset?.used_at_purchase ? "used" : "new", used: asset?.used_at_purchase ? String(asset.used_at_purchase) : "",
    yearMade: asset?.year_made ? String(asset.year_made) : "",
    // Textová pole jsou řízená stavem: React po odeslání formulář vyprázdní a po chybě by se ztratil název i poznámka.
    name: asset?.name ?? "", kind: asset?.kind ?? "vehicle", date: asset?.purchased_on ?? "", note: asset?.note ?? "",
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
  let preview: { text: string; bad?: boolean; note?: string } | null = null;
  const [thisYear] = useState(() => new Date().getFullYear());
  const life = Number(v.life.replace(/\s/g, ""));
  const usedAt = v.condition === "used" ? Number(v.used.replace(/\s/g, "")) || 0 : 0;
  const per = { km: "km", hod: "hodin", den: "dní" }[v.unit];
  // Auto: palivo na 1 km z ceny za litr a spotřeby. Bez nich zůstane dřív ručně zadaná částka (starší záznamy).
  const auto = v.fuelType ? fuel.find((x) => x.fuel === v.fuelType) ?? null : null;
  // ČSÚ uvádí ceny s DPH; plátce DPH si daň odečte, proto mu počítáme cenu bez DPH (stejně jako databáze).
  const autoGross = auto ? parseInput(auto.price) : 0;
  const autoPrice = vatPayer ? fuelPriceWithoutVat(autoGross) : autoGross;
  const fuelPrice = auto ? autoPrice : parseInput(v.fuelPrice), fuelUse = parseInput(v.fuelUse);
  const fuelKm = v.unit === "km" && fuelPrice > 0 && fuelUse > 0 ? fuelCostPerKm(fuelPrice, fuelUse) : null;
  const running = v.unit === "km" ? (fuelKm ?? (fuelPrice > 0 || fuelUse > 0 ? 0 : parseInput(v.running))) : parseInput(v.running);
  if (v.purchase && Number.isInteger(life) && life > 0) {
    try {
      const r = assetRate({ purchasePrice: parseInput(v.purchase), residualValue: parseInput(v.residual), lifetimeUnits: life, usedAtPurchase: usedAt, unit: v.unit,
        runningCostPerUnit: running, annualCosts: parseInput(v.annual), unitsPerYear: Number(v.perYear.replace(/\s/g, "")) || undefined });
      preview = { text: `${formatCzk(r.total)} za ${h.per} (odpis ${formatCzk(r.depreciation)} + ${v.unit === "km" ? "palivo" : "provoz"} ${formatCzk(r.running)} + roční náklady ${formatCzk(r.fixed)})`
        + (usedAt ? `. Odpis rozpočítáme na zbývajících ${r.remainingUnits.toLocaleString("cs-CZ")} ${per}.` : "") };
      // Rok výroby: kolik let bude mít na konci odpisu (kontrola, že životnost dává smysl).
      const ym = Number(v.yearMade);
      if (r.years !== null && Number.isInteger(ym) && ym >= 1950 && ym <= thisYear + 1) {
        const endAge = Math.round(thisYear - ym + r.years);
        preview.text += ` Odepíše se zhruba za ${String(r.years).replace(".", ",")} let – ${v.kind === "vehicle" ? "auto" : "stroj"} pak bude mít ${endAge} let.`;
        if (endAge > 25) preview.note = "To je hodně – zvažte nižší životnost nebo vyšší částku, za kterou ho na konci prodáte.";
      }
    } catch (e) { preview = { text: e instanceof Error ? e.message : "Zkontrolujte údaje.", bad: true }; }
  }
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  // Pole ve dvojici zarovnaná dolů: když se na úzkém displeji zalomí popisek, políčka zůstanou v jedné řadě.
  const field = (k: keyof typeof v, label: string, ph?: string, name?: string) => (
    <div className="flex flex-col justify-end">
      <label className="label" htmlFor={`${id}-${k}`}>{label}</label>
      <input className="field num" id={`${id}-${k}`} name={name ?? k} inputMode="decimal" value={v[k]} onChange={set(k)} placeholder={ph} />
    </div>
  );

  return (
    <form action={action} className="space-y-3">
      {asset && <input type="hidden" name="id" value={asset.id} />}
      <div>
        <label className="label" htmlFor={`${id}-name`}>Název</label>
        <input className="field" id={`${id}-name`} name="name" required maxLength={120} value={v.name} onChange={set("name")} placeholder="např. Dodávka Ford Transit, Airless Graco" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor={`${id}-kind`}>Druh</label>
          <select className="field" id={`${id}-kind`} name="kind" value={v.kind} onChange={set("kind")}>
            <option value="vehicle">Auto / dodávka</option><option value="machine">Stroj</option><option value="tool">Nářadí</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`${id}-unit`}>Počítat cenu za</label>
          <select className="field" id={`${id}-unit`} name="unit" value={v.unit} onChange={set("unit")}>
            <option value="km">1 km</option><option value="hod">1 hodinu</option><option value="den">1 den</option>
          </select>
        </div>
        <fieldset className="col-span-2">
          <legend className="label">Koupeno</legend>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-paper p-1 text-[14px] font-semibold">
            {([["new", "Nové"], ["used", "Ojeté"]] as const).map(([k, l]) => (
              <label key={k} className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg sm:min-h-9 ${v.condition === k ? "bg-white shadow-sm" : "text-muted"}`}>
                <input type="radio" name="condition" value={k} className="sr-only" checked={v.condition === k} onChange={set("condition")} />{l}
              </label>
            ))}
          </div>
        </fieldset>
        {field("purchase", v.condition === "used" ? "Kupní cena (Kč)" : "Pořizovací cena (Kč)", "900000", "purchase_price")}
        {field("residual", "Prodám na konci za (Kč)", "0", "residual_value")}
        {field("yearMade", "Rok výroby", String(thisYear - 5), "year_made")}
        <div aria-hidden="true" />
        {v.condition === "used" && (
          <div className="col-span-2">
            {field("used", v.unit === "km" ? "Najeto při koupi (km)" : v.unit === "hod" ? "Odpracováno při koupi (motohodin)" : "Odpracováno při koupi (dní)", v.unit === "km" ? "120000" : "500", "used_at_purchase")}
            <p className="mt-1 text-[13px] text-muted">
              {usedAt > 0 && life > usedAt ? <>Zbývá <strong className="num text-ink">{(life - usedAt).toLocaleString("cs-CZ")} {per}</strong> – na ně rozpočítáme odpis, proto vyjde na {h.per} víc než u nového.</>
                : "Odpis rozpočítáme jen na to, co ještě zbývá do konce životnosti."}
            </p>
          </div>
        )}
        {field("life", v.condition === "used" ? h.life.replace("Životnost", "Celková životnost") : h.life, v.unit === "km" ? (v.condition === "used" ? "300000" : "250000") : v.unit === "hod" ? "1500" : "1000", "lifetime_units")}
        {field("perYear", h.year, v.unit === "km" ? "40000" : "400", "units_per_year")}
        {v.unit === "km" ? (
          <>
            <div className="flex flex-col justify-end">
              <label className="label" htmlFor={`${id}-fuelType`}>Palivo</label>
              <select className="field" id={`${id}-fuelType`} name="fuel_type" value={v.fuelType} onChange={set("fuelType")}>
                {FUEL_TYPES.map((f) => <option key={f} value={f}>{FUEL_SHORT[f]}</option>)}
                <option value="">Vlastní cena</option>
              </select>
            </div>
            {field("fuelUse", "Spotřeba (l na 100 km)", "9,5", "fuel_consumption")}
            {!v.fuelType && field("fuelPrice", vatPayer ? "Cena paliva bez DPH (Kč/l)" : "Cena paliva (Kč/l)", vatPayer ? "32,15" : "38,90", "fuel_price")}
            <input type="hidden" name="running_cost" value={v.running} />
            <p className="col-span-2 -mt-1 text-[13px] text-muted" role="status">
              {v.fuelType && auto ? (
                <>
                  {FUEL_LABEL[v.fuelType]} teď stojí <strong className="num text-ink">{formatCzk(autoGross)}</strong> za litr{vatPayer ? " s DPH" : ""} (průměr ČR podle ČSÚ, {fuelWeek(auto.week)}).
                  {vatPayer && <> Jako plátce DPH si daň odečtete, proto počítáme <strong className="num text-ink">{formatCzk(autoPrice)}</strong> bez DPH.</>}
                  {fuelKm !== null ? <> Palivo na 1 km: <strong className="num text-ink">{formatCzk(fuelKm)}</strong>.</> : " Zadejte spotřebu a spočítáme cenu na 1 km."}
                  {" "}Cenu hlídáme každý týden a u auta ji upravíme sami.
                </>
              ) : v.fuelType ? "Aktuální cenu paliva se nepodařilo načíst – zvolte vlastní cenu za litr."
              : fuelKm !== null ? <>Palivo na 1 km: <strong className="num text-ink">{formatCzk(fuelKm)}</strong> ({v.fuelPrice} Kč × {v.fuelUse} l ÷ 100 km)</>
                : !v.fuelPrice && !v.fuelUse && parseInput(v.running) > 0 ? <>Dosud zadáno palivo {formatCzk(parseInput(v.running))} na 1 km. Vyplňte cenu paliva a spotřebu a spočítáme ho přesně.</>
                : "Z ceny paliva a spotřeby spočítáme cenu paliva na 1 km."}
            </p>
          </>
        ) : field("running", h.run, "0", "running_cost")}
        <div className={v.unit === "km" ? "col-span-2" : undefined}>{field("annual", "Roční náklady (Kč) – pojištění, STK, servis", "0", "annual_costs")}</div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor={`${id}-date`}>Koupeno</label>
          <input className="field" id={`${id}-date`} name="purchased_on" type="date" value={v.date} onChange={set("date")} />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-note`}>Poznámka</label>
          <input className="field" id={`${id}-note`} name="note" maxLength={500} value={v.note} onChange={set("note")} />
        </div>
      </div>
      {preview && <p className={`rounded-xl px-3 py-2.5 text-[14px] ${preview.bad ? "bg-warn-soft text-warn" : "bg-ok-soft text-ok"}`} role="status">{preview.text}</p>}
      {preview?.note && <p className="rounded-xl bg-warn-soft px-3 py-2.5 text-[14px] text-warn" role="status">{preview.note}</p>}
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
