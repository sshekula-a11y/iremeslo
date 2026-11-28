import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { czk, formatDate } from "@/lib/format";
import { toHundredths } from "@/lib/money";
import { formatCzk } from "@iremeslo/core";
import { AddStockForm, EditStockForm, MoveForm, type StockItem } from "./StockForms";
import { DeleteStockButton } from "./DeleteButton";
import { BarcodeScanner } from "./BarcodeScanner";
import { getPlan } from "@/lib/plan";
import { PlanUpsell } from "@/components/PlanUpsell";

export const metadata: Metadata = { title: "Sklad" };

interface Movement { id: string; item_id: string; kind: "in" | "out" | "count"; delta: string; qty_after: string; note: string | null; created_at: string; jobs: { title: string } | null }

const q = (v: string | number) => String(Number(v)).replace(".", ",");
const KIND = { in: "Příjem", out: "Výdej", count: "Inventura" };

export default async function StockPage({ searchParams }: PageProps<"/app/sklad">) {
  const company = await requireStaff();
  const sp = await searchParams;
  const search = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const lowOnly = sp.nizky === "1";
  const supabase = await createClient();
  const allowed = (await getPlan(company.id)).has("stock");
  const [{ data: items }, { data: moves }, { data: jobs }] = await Promise.all([
    supabase.from("stock_items").select("id, name, unit, qty, min_qty, purchase_price, location, code, note").eq("company_id", company.id).order("name"),
    supabase.from("stock_movements").select("id, item_id, kind, delta, qty_after, note, created_at, jobs(title)").eq("company_id", company.id).order("created_at", { ascending: false }).limit(300),
    supabase.from("jobs").select("id, title").eq("company_id", company.id).in("status", ["approved", "in_progress", "quote_sent", "inquiry"]).order("created_at", { ascending: false }).limit(50),
  ]);
  const all = (items ?? []) as StockItem[];
  const low = (i: StockItem) => i.min_qty !== null && Number(i.qty) <= Number(i.min_qty);
  const list = all.filter((i) => (!lowOnly || low(i)) && (!search || `${i.name} ${i.code ?? ""} ${i.location ?? ""}`.toLowerCase().includes(search.toLowerCase())));
  const value = all.reduce((s, i) => s + Math.round((toHundredths(i.qty) * toHundredths(i.purchase_price)) / 100), 0);
  const lowCount = all.filter(low).length;
  if (!allowed && all.length === 0) {
    return <PlanUpsell feature="stock" text="Evidujte materiál, příjem, výdej na zakázku a inventuru. Aplikace upozorní, když zásoba klesne pod minimum." />;
  }
  const byItem = new Map<string, Movement[]>();
  for (const m of (moves ?? []) as unknown as Movement[]) { const a = byItem.get(m.item_id) ?? []; if (a.length < 8) a.push(m); byItem.set(m.item_id, a); }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
      <section className="min-w-0 space-y-4">
        <div>
          <h1 className="font-display text-[26px] font-extrabold">Sklad</h1>
          {!allowed && <div className="mb-3"><PlanUpsell feature="stock" text="" compact /></div>}
          <p className="text-[14px] text-muted">Množství měníte příjmem, výdejem (i na zakázku) nebo inventurou – historie zůstane.</p>
          {allowed && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
              <BarcodeScanner jobs={(jobs ?? []) as { id: string; title: string }[]} />
              <span className="text-[13px] text-muted">Kamerou telefonu nebo ruční čtečkou – známý kód rovnou přijmete či vydáte, nový přidáte.</span>
            </div>
          )}
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="card min-w-0 px-3 py-2.5"><p className="text-[12px] text-muted">Položek</p><p className="num font-display text-[20px] font-extrabold">{all.length}</p></div>
          <div className="card min-w-0 px-3 py-2.5"><p className="text-[12px] text-muted">Hodnota (nákup)</p><p className="num truncate font-display text-[20px] font-extrabold">{formatCzk(value).replace(/,00(?= Kč)/, "")}</p></div>
          <Link href={lowOnly ? "/app/sklad" : "/app/sklad?nizky=1"} className={`card min-w-0 px-3 py-2.5 hover:border-ink/30 ${lowCount ? "ring-1 ring-warn" : ""}`}>
            <p className="text-[12px] text-muted">Pod minimem</p><p className={`num font-display text-[20px] font-extrabold ${lowCount ? "text-warn" : ""}`}>{lowCount}</p>
          </Link>
        </div>
        <form className="flex gap-2" role="search">
          <input className="field" name="q" defaultValue={search} placeholder="Hledat název, kód, umístění" aria-label="Hledat ve skladu" />
          {lowOnly && <input type="hidden" name="nizky" value="1" />}
          <button className="btn-ghost min-h-11 shrink-0">Hledat</button>
        </form>
        {lowOnly && <p className="text-[14px]">Zobrazeny jen položky pod minimem. <Link href="/app/sklad" className="font-semibold text-accent-ink underline">Zobrazit vše</Link></p>}

        <div className="card divide-y divide-line">
          {list.length === 0 && (
            <p className="px-4 py-8 text-center text-muted">{all.length === 0 ? "Sklad je prázdný. Přidejte první položku vpravo (na telefonu níže)." : "Nic nenalezeno."}</p>
          )}
          {list.map((i) => (
            <details key={i.id} className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0">
                  <span className="block font-semibold">{i.name}</span>
                  <span className="block truncate text-[13px] text-muted">{[i.location, i.code, `${czk(i.purchase_price)} / ${i.unit}`].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className={`num block font-display text-[18px] font-extrabold ${low(i) ? "text-warn" : ""}`}>{q(i.qty)} {i.unit}</span>
                  {low(i) && <span className="block text-[12px] font-semibold text-warn">pod minimem {q(i.min_qty!)}</span>}
                  <span className="block text-[12px] font-semibold text-accent-ink group-open:hidden">Pohyb / upravit</span>
                </span>
              </summary>
              <div className="grid gap-5 border-t border-line bg-paper/60 p-4 md:grid-cols-2">
                <div className="space-y-4">
                  <MoveForm item={i} jobs={(jobs ?? []) as { id: string; title: string }[]} />
                  <div>
                    <h3 className="text-[13px] font-bold uppercase tracking-wide text-muted">Poslední pohyby</h3>
                    {(byItem.get(i.id) ?? []).length === 0 ? <p className="mt-1 text-[14px] text-muted">Zatím žádné.</p> : (
                      <ul className="mt-1 space-y-1 text-[14px]">
                        {(byItem.get(i.id) ?? []).map((m) => (
                          <li key={m.id} className="flex flex-wrap justify-between gap-x-3">
                            <span>{KIND[m.kind]} <strong className={`num ${Number(m.delta) < 0 ? "text-warn" : "text-ok"}`}>{Number(m.delta) > 0 ? "+" : ""}{q(m.delta)}</strong>{m.jobs ? ` · ${m.jobs.title}` : ""}{m.note ? ` · ${m.note}` : ""}</span>
                            <span className="text-muted">{formatDate(m.created_at.slice(0, 10))} · stav {q(m.qty_after)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
                <div className="space-y-3">
                  <h3 className="text-[13px] font-bold uppercase tracking-wide text-muted">Upravit položku</h3>
                  <EditStockForm item={i} />
                  <DeleteStockButton id={i.id} name={i.name} />
                </div>
              </div>
            </details>
          ))}
        </div>
      </section>
      {allowed && <aside>
        <section className="card p-4" aria-labelledby="pridat">
          <h2 id="pridat" className="mb-3 font-display text-[17px] font-bold">Přidat položku</h2>
          <AddStockForm />
        </section>
      </aside>}
    </div>
  );
}
