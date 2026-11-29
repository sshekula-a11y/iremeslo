import type { Metadata } from "next";
import { formatCzk } from "@iremeslo/core";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { ASSET_KIND, FUEL_GENITIVE, FUEL_LABEL, fuelWeek, rateOf, type AssetRow, type FuelPrice } from "@/lib/assets";
import { AssetForm, DeleteAssetButton } from "./AssetForm";
import { getPlan } from "@/lib/plan";
import { PlanUpsell } from "@/components/PlanUpsell";

export const metadata: Metadata = { title: "Stroje, auta a nářadí" };

const EXAMPLE = { km: [100, "100 km"], hod: [8, "8 hodin"], den: [5, "5 dní"] } as const;
/** „38.90“ → „38,9“ (údaj z databáze pro text). */
const czNum = (v: string) => String(Number(v)).replace(".", ",");

export default async function AssetsPage() {
  const company = await requireStaff();
  const supabase = await createClient();
  const [{ data }, { data: fp }] = await Promise.all([
    supabase.from("assets").select("*").eq("company_id", company.id).order("name"),
    supabase.from("fuel_prices").select("fuel, price, week"),
  ]);
  const list = (data ?? []) as AssetRow[];
  const fuel = (fp ?? []) as FuelPrice[];
  const allowed = (await getPlan(company.id)).has("assets");
  if (!allowed && list.length === 0) {
    return <PlanUpsell feature="assets" text="Zadejte cenu dodávky nebo stroje a jak dlouho vydrží – spočítáme cenu za 1 km, hodinu nebo den a započítáme ji do kalkulace zakázky." />;
  }
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_24rem]">
      <section className="min-w-0 space-y-4">
        <div>
          <h1 className="font-display text-[26px] font-extrabold">Stroje, auta a nářadí</h1>
          {!allowed && <div className="my-3"><PlanUpsell feature="assets" text="" compact /></div>}
          <p className="text-[14px] text-muted">
            Zadejte cenu stroje nebo auta a jak dlouho vydrží – spočítáme, kolik stojí 1 km, 1 hodina nebo 1 den práce (amortizace + provoz).
            V kalkulaci zakázky je vyberete mezi výdaji a náklad se započítá do ceny i zisku.
          </p>
        </div>
        <div className="card divide-y divide-line">
          {list.length === 0 && <p className="px-4 py-8 text-center text-muted">Zatím nic. Přidejte dodávku, stříkací stroj nebo jiné vybavení vpravo (na telefonu níže).</p>}
          {list.map((a) => {
            let r: ReturnType<typeof rateOf> | null = null;
            try { r = rateOf(a); } catch { r = null; }
            const [n, label] = EXAMPLE[a.unit];
            return (
              <details key={a.id} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0">
                    <span className="block font-semibold">{a.name}</span>
                    <span className="block text-[13px] text-muted">{ASSET_KIND[a.kind]}{a.year_made ? ` · r. v. ${a.year_made}` : ""}{a.used_at_purchase ? " · ojeté" : ""} · pořízení {formatCzk(Math.round(Number(a.purchase_price) * 100))}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="num block font-display text-[18px] font-extrabold">{r ? formatCzk(r.total) : "–"}<span className="text-[13px] font-semibold text-muted"> / {a.unit}</span></span>
                    {r && <span className="num block text-[12px] text-muted">{label} = {formatCzk(r.total * n)}</span>}
                    <span className="block text-[12px] font-semibold text-accent-ink group-open:hidden">Upravit</span>
                  </span>
                </summary>
                <div className="grid gap-5 border-t border-line bg-paper/60 p-4 md:grid-cols-[1fr_1fr]">
                  {r && (
                    <dl className="space-y-1.5 text-[14px]">
                      <div className="flex justify-between gap-3"><dt className="text-muted">Odpis (amortizace)</dt><dd className="num">{formatCzk(r.depreciation)} / {a.unit}</dd></div>
                      <div className="flex justify-between gap-3"><dt className="text-muted">{a.unit === "km" ? (a.fuel_price && a.fuel_consumption
                        ? `Palivo (${a.fuel_type ? `${FUEL_LABEL[a.fuel_type].toLowerCase()} ` : ""}${czNum(a.fuel_price)} Kč/l${company.vatPayer ? " bez DPH" : ""} × ${czNum(a.fuel_consumption)} l/100 km)` : "Palivo") : "Provoz (palivo, spotřeba)"}</dt><dd className="num">{formatCzk(r.running)} / {a.unit}</dd></div>
                      <div className="flex justify-between gap-3"><dt className="text-muted">Roční náklady rozpočítané</dt><dd className="num">{formatCzk(r.fixed)} / {a.unit}</dd></div>
                      <div className="flex justify-between gap-3 border-t border-line pt-1.5 font-semibold"><dt>Celkem</dt><dd className="num">{formatCzk(r.total)} / {a.unit}</dd></div>
                      {a.unit === "km" && a.fuel_type && (() => {
                        const cur = fuel.find((x) => x.fuel === a.fuel_type);
                        return <p className="pt-1 text-[13px] text-muted">Cenu {FUEL_GENITIVE[a.fuel_type]} hlídáme automaticky podle ČSÚ{cur ? ` (${fuelWeek(cur.week)})` : ""}.</p>;
                      })()}
                      {a.used_at_purchase ? (
                        <p className="pt-1 text-[13px] text-muted">
                          Koupeno ojeté s {a.used_at_purchase.toLocaleString("cs-CZ")} {a.unit === "km" ? "km" : a.unit === "hod" ? "motohodinami" : "dny"} – odpis je rozpočítaný na zbývajících {r.remainingUnits.toLocaleString("cs-CZ")} {a.unit === "km" ? "km" : a.unit === "hod" ? "hodin" : "dní"}.
                        </p>
                      ) : null}
                      {r.years !== null && <p className="pt-1 text-[13px] text-muted">Při tomto využití se odepíše zhruba za {String(r.years).replace(".", ",")} let.</p>}
                    </dl>
                  )}
                  <div className="space-y-2">
                    <AssetForm asset={a} fuel={fuel} vatPayer={company.vatPayer} />
                    <DeleteAssetButton id={a.id} name={a.name} />
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      </section>
      {allowed && <aside>
        <section className="card p-4" aria-labelledby="pridat-stroj">
          <h2 id="pridat-stroj" className="mb-3 font-display text-[17px] font-bold">Přidat stroj nebo auto</h2>
          <AssetForm fuel={fuel} vatPayer={company.vatPayer} />
        </section>
      </aside>}
    </div>
  );
}
