import { tradeKindLabel, TRADES_DISCLAIMER, type TradeKind } from "@iremeslo/core";
import type { TradesResult } from "@/lib/ares-trades";

const ORDER: TradeKind[] = ["R", "V", "K", "L"];

/** Přehled živností firmy z živnostenského rejstříku (ARES). Jen pro čtení – mění se na živnostenském úřadě. */
export function TradesSection({ result, ico }: { result: TradesResult; ico: string | null }) {
  const trades = [...result.trades].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.name.localeCompare(b.name, "cs"));
  return (
    <section id="zivnosti" data-testid="zivnosti" className="card scroll-mt-20 p-4">
      <h2 className="font-display text-[17px] font-bold">Živnosti podle ARES</h2>
      <p className="text-[13px] text-muted">
        Podle nich u faktury a zakázky poradíme, jestli danou práci smíte fakturovat a jak získat další živnost.
      </p>
      {result.status === "ok" && trades.length > 0 && (
        <ul className="mt-3 space-y-2">
          {trades.map((t, i) => (
            <li key={`${t.kind}-${t.name}-${i}`} className="rounded-xl border border-line bg-paper/60 px-3 py-2">
              <span className="block text-[12px] font-medium uppercase tracking-wide text-muted">{t.kind === "L" ? "volná živnost" : tradeKindLabel(t.kind)}</span>
              <span className="block text-[14px] font-medium">{t.name}</span>
              {t.fields.length > 0 && (
                <details className="mt-1 text-[13px]">
                  <summary className="cursor-pointer text-accent-ink">Obory ({t.fields.length})</summary>
                  <ul className="mt-1 list-disc pl-5 text-muted">{t.fields.map((f) => <li key={f}>{f}</li>)}</ul>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
      {result.status === "ok" && trades.length === 0 && (
        <p className="mt-3 rounded-xl bg-warn-soft px-3 py-2 text-[14px] text-warn">V živnostenském rejstříku nemáte žádnou platnou živnost.</p>
      )}
      {result.status === "none" && (
        <p className="mt-3 rounded-xl bg-warn-soft px-3 py-2 text-[14px] text-warn">
          {ico ? `IČO ${ico} jsme v živnostenském rejstříku nenašli.` : "Firma nemá vyplněné IČO."} Rady u faktury pak ukážou, jakou živnost daná práce potřebuje.
        </p>
      )}
      {result.status === "unavailable" && (
        <p className="mt-3 rounded-xl bg-accent-soft px-3 py-2 text-[14px]">ARES teď neodpovídá – živnosti zkusíme načíst příště.</p>
      )}
      <p className="mt-3 text-[12px] text-muted">
        Novou živnost ohlásíte na kterémkoli živnostenském úřadě nebo elektronicky přes jednotný registrační formulář. Poplatek je 1 000 Kč za první
        a 500 Kč za každou další ohlášenou živnost; přidání oboru k volné živnosti je zdarma. {TRADES_DISCLAIMER}
      </p>
    </section>
  );
}
