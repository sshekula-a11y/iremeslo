import { adminDate } from "@/lib/admin";

type Reach = Record<string, { all: number; d7: number }>;
export interface Activation {
  cohorts: { week: string; companies: number; reached: Reach }[];
  weekly: { week: string; events: Record<string, number>; subs: Record<string, number> }[];
  median_hours: Record<string, number> | null;
  totals: Record<string, number> | null;
  subscriptions: {
    by_plan: Record<string, number>; activations: number; cancels: number; upgrades: number; downgrades: number;
    trial_ended: number; trial_paid: number;
  };
  tracking_since: string | null;
}

/** Kroky aktivace firmy v pořadí, jak jimi firma obvykle projde. */
const STEPS: [string, string][] = [
  ["first_job", "1. zakázka"],
  ["first_quote", "1. nabídka"],
  ["first_quote_sent", "Nabídka odeslaná"],
  ["first_quote_accepted", "Nabídka přijatá"],
  ["first_invoice", "1. faktura"],
  ["first_payment", "Platba"],
];
type SubTotal = "activations" | "upgrades" | "downgrades" | "cancels";
/** [druh změny v app.subscription_log, součet v přehledu, popis] */
const SUBS: [string, SubTotal, string][] = [
  ["activation", "activations", "Aktivace"], ["upgrade", "upgrades", "Vyšší tarif"], ["downgrade", "downgrades", "Nižší tarif"], ["cancel", "cancels", "Zrušení"],
];
const STATUS: Record<string, string> = {
  trialing: "zkušební", trial_expired: "zkušební – vypršelo", active: "aktivní", past_due: "po splatnosti", read_only: "jen pro čtení", canceled: "zrušeno",
};
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)} %` : "–");
const hours = (h: number | undefined) => (h == null ? "–" : h < 1 ? "do hodiny" : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} dní`);

/** Aktivace firem po kohortách a změny předplatného (z databáze, nezávislé na cookies). */
export function ActivationReport({ a }: { a: Activation }) {
  const cohorts = [...a.cohorts].reverse();
  const sumCompanies = a.cohorts.reduce((s, c) => s + c.companies, 0);
  const sumReach = (k: string, f: "all" | "d7") => a.cohorts.reduce((s, c) => s + (c.reached[k]?.[f] ?? 0), 0);
  const plans = Object.entries(a.subscriptions.by_plan).sort((x, y) => y[1] - x[1]);
  const subsSum = (k: string) => a.weekly.reduce((s, w) => s + (w.subs[k] ?? 0), 0);

  return (
    <>
      <section className="card" aria-labelledby="aktivace">
        <div className="border-b border-line px-4 py-3">
          <h2 id="aktivace" className="font-display text-[17px] font-bold">Aktivace nových firem (podle týdne založení)</h2>
          <p className="text-[13px] text-muted">
            Kolik firem založených v daném týdnu už udělalo daný krok; menší číslo = do 7 dnů od založení. Bez cookies, bez osobních údajů.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[14px]">
            <thead className="text-left text-[12px] text-muted">
              <tr className="border-b border-line">
                <th className="px-3 py-2 font-medium">Týden</th>
                <th className="px-3 py-2 text-right font-medium">Nové firmy</th>
                {STEPS.map(([k, l]) => <th key={k} className="px-3 py-2 text-right font-medium">{l}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {cohorts.map((c) => (
                <tr key={c.week}>
                  <td className="whitespace-nowrap px-3 py-2">{adminDate(c.week)}</td>
                  <td className="num px-3 py-2 text-right font-semibold">{c.companies}</td>
                  {STEPS.map(([k]) => {
                    const r = c.reached[k];
                    return (
                      <td key={k} className="num px-3 py-2 text-right">
                        {r?.all ? <>{r.all} <span className="text-muted">({pct(r.all, c.companies)})</span><br /><span className="text-[12px] text-muted">7 dní: {r.d7}</span></> : <span className="text-muted">0</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="bg-paper font-semibold">
                <td className="px-3 py-2">12 týdnů</td>
                <td className="num px-3 py-2 text-right">{sumCompanies}</td>
                {STEPS.map(([k]) => (
                  <td key={k} className="num px-3 py-2 text-right">
                    {sumReach(k, "all")} <span className="font-normal text-muted">({pct(sumReach(k, "all"), sumCompanies)})</span>
                    <br /><span className="text-[12px] font-normal text-muted">7 dní: {pct(sumReach(k, "d7"), sumCompanies)}</span>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-3 py-2 text-muted" colSpan={2}>Medián doby od založení</td>
                {STEPS.map(([k]) => <td key={k} className="num px-3 py-2 text-right text-muted">{hours(a.median_hours?.[k])}</td>)}
              </tr>
              <tr>
                <td className="px-3 py-2 text-muted" colSpan={2}>Celkem od začátku</td>
                {STEPS.map(([k]) => <td key={k} className="num px-3 py-2 text-right text-muted">{a.totals?.[k] ?? 0} z {a.totals?.company_created ?? 0}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" aria-labelledby="predplatne">
        <div className="border-b border-line px-4 py-3">
          <h2 id="predplatne" className="font-display text-[17px] font-bold">Předplatné</h2>
          <p className="text-[13px] text-muted">
            Změny tarifů zapisujeme {a.tracking_since ? `od ${adminDate(a.tracking_since)}` : "od nasazení měření"}. Aktivace = přechod na placený aktivní tarif, zrušení = konec placeného tarifu.
          </p>
        </div>
        <ul className="grid gap-px bg-line sm:grid-cols-3 lg:grid-cols-6">
          {SUBS.map(([k, total, l]) => (
            <li key={k} className="bg-white px-4 py-3">
              <p className="text-[13px] text-muted">{l}</p>
              <p className="num font-display text-[22px] font-extrabold">{a.subscriptions[total] ?? 0}</p>
              <p className="num text-[12px] text-muted">{subsSum(k)} za 12 týdnů</p>
            </li>
          ))}
          <li className="bg-white px-4 py-3">
            <p className="text-[13px] text-muted">Zkušební doba vypršela bez platby</p>
            <p className="num font-display text-[22px] font-extrabold">{a.subscriptions.trial_ended}</p>
          </li>
          <li className="bg-white px-4 py-3">
            <p className="text-[13px] text-muted">Firmy s první platbou</p>
            <p className="num font-display text-[22px] font-extrabold">{a.subscriptions.trial_paid}</p>
            <p className="num text-[12px] text-muted">{pct(a.subscriptions.trial_paid, a.totals?.company_created ?? 0)} všech firem</p>
          </li>
        </ul>
        <div className="border-t border-line px-4 py-3">
          <p className="mb-1 text-[13px] text-muted">Firmy podle tarifu a stavu</p>
          <ul className="flex flex-wrap gap-2 text-[14px]">
            {plans.map(([k, n]) => {
              const [plan, status] = k.split(":");
              return <li key={k} className="rounded-lg bg-paper px-2.5 py-1 ring-1 ring-line"><strong>{plan}</strong> · {STATUS[status!] ?? status}: <span className="num font-semibold">{n}</span></li>;
            })}
          </ul>
        </div>
      </section>
    </>
  );
}
