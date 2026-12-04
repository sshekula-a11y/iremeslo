"use client";

import Link from "next/link";
import { checkWork, howToGet, tradeKindLabel, TRADES_DISCLAIMER, type Trade } from "@iremeslo/core";

export type TradesStatus = "ok" | "none" | "unavailable";
export interface TradesInfo { status: TradesStatus; trades: Trade[] }

/**
 * Rada u položek faktury nebo zakázky: smí firma danou práci fakturovat podle svých živností (ARES),
 * a když ne, jak potřebnou živnost získat.
 */
export function TradeHints({ descriptions, info }: { descriptions: string[]; info: TradesInfo }) {
  const checks = checkWork(descriptions, info.trades);
  if (checks.length === 0) return null;
  const missing = checks.filter((c) => !c.coveredBy);
  const covered = checks.filter((c) => c.coveredBy);
  const verified = info.status === "ok";

  return (
    <div data-testid="zivnosti-rada" className="space-y-2" role="status">
      {missing.map(({ rule }) => {
        const main = rule.anyOf[0]!;
        const others = rule.anyOf.slice(1);
        return (
          <div key={rule.id} className={`rounded-xl px-3 py-2.5 text-[14px] ${verified || info.status === "none" ? "bg-warn-soft text-warn" : "bg-accent-soft"}`}>
            <p>
              {verified
                ? <>Na <strong>{rule.work}</strong> nemáte podle živnostenského rejstříku živnost. </>
                : info.status === "none"
                  ? <>Vaše IČO jsme v živnostenském rejstříku nenašli. Na <strong>{rule.work}</strong> </>
                  : <>Živnosti v ARES teď nejdou ověřit. Na <strong>{rule.work}</strong> </>}
              {verified ? "Potřebná je " : "je potřeba "}
              {tradeKindLabel(main.kind)} <strong>„{main.name}“</strong>
              {others.length > 0 && <> (nebo {others.map((o, i) => <span key={o.name}>{i > 0 && ", "}{tradeKindLabel(o.kind)} „{o.name}“</span>)})</>}.
            </p>
            <details className="mt-1 text-ink">
              <summary className="cursor-pointer text-[13px] font-semibold text-accent-ink">Jak živnost získat</summary>
              <p className="mt-1 text-[13px]">{howToGet(main, info.trades)}</p>
              <p className="mt-1 text-[12px] text-muted">{TRADES_DISCLAIMER} Přehled vašich živností je v <Link href="/app/nastaveni#zivnosti" className="underline">nastavení</Link>.</p>
            </details>
          </div>
        );
      })}
      {covered.length > 0 && (
        <p className="text-[13px] text-ok">
          {covered.map(({ rule, coveredBy }) => `✓ ${rule.work}: ${coveredBy!.name}`).join(" · ")}
        </p>
      )}
    </div>
  );
}
