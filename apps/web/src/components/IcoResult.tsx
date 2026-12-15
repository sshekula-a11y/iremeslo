import Link from "next/link";
import { KIND_LABEL } from "@iremeslo/core";
import type { IcoCheck } from "@/lib/ico-check";

/** Výsledek ověření firmy z ARES (stránky /overit-ico a /firma/…). */
export const formatCzDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("cs-CZ") : null);
function years(iso: string | null) {
  if (!iso) return null;
  const y = Math.floor((Date.now() - new Date(iso).getTime()) / (365.25 * 24 * 3600 * 1000));
  return y < 1 ? "méně než rok" : y === 1 ? "1 rok" : y < 5 ? `${y} roky` : `${y} let`;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 py-2.5 sm:grid-cols-[11rem_1fr] sm:gap-4">
      <dt className="text-[14px] text-muted">{label}</dt>
      <dd className="text-[16px]">{children}</dd>
    </div>
  );
}

export function IcoResult({ c, heading, cta = true }: { c: IcoCheck; heading?: string; cta?: boolean }) {
  const strict = c.trades.filter((t) => t.kind !== "L");
  const free = c.trades.filter((t) => t.kind === "L");
  const freeFields = free.flatMap((t) => t.fields);
  return (
    <section className="card overflow-hidden" aria-labelledby="vysledek" data-testid="ico-vysledek">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-5">
        <div>
          <h2 id="vysledek" className="font-display text-[22px] font-extrabold leading-tight">{heading ?? c.name}</h2>
          <p className="num text-[14px] text-muted">IČO {c.ico}{c.person ? " · podnikající fyzická osoba" : ""}</p>
        </div>
        {c.ended
          ? <span className="rounded-full bg-warn-soft px-3 py-1 text-[14px] font-bold text-warn">Zaniklá {formatCzDate(c.ended)}</span>
          : c.insolvency
            ? <span className="rounded-full bg-warn-soft px-3 py-1 text-[14px] font-bold text-warn">⚠ V insolvenci</span>
            : <span className="rounded-full bg-ok-soft px-3 py-1 text-[14px] font-bold text-ok">✓ Existuje</span>}
      </div>
      <dl className="divide-y divide-line px-5">
        <Row label={c.person ? "Obec sídla" : "Sídlo"}>{c.address || "neuvedeno"}</Row>
        {c.founded && <Row label="Podniká od">{formatCzDate(c.founded)} <span className="text-muted">({years(c.founded)})</span></Row>}
        <Row label="DPH">{c.vatPayer ? <>Plátce DPH{c.dic ? <span className="num text-muted"> · {c.dic}</span> : null}</> : "Neplátce DPH"}</Row>
        <Row label="Insolvence">
          {c.insolvency
            ? <span className="font-semibold text-warn" data-testid="ico-insolvence">⚠ Má záznam v insolvenčním rejstříku – podrobnosti ověřte na <a href="https://isir.justice.cz/isir/common/index.do" target="_blank" rel="noopener" className="underline">isir.justice.cz</a></span>
            : <span><span className="text-ok" aria-hidden="true">✓ </span>Bez platného záznamu v insolvenčním rejstříku</span>}
        </Row>
        <Row label="Živnosti">
          {c.tradesStatus === "unavailable" && <span className="text-muted">Živnostenský rejstřík teď neodpovídá – zkuste to později.</span>}
          {c.tradesStatus === "none" && <span className="text-muted">V živnostenském rejstříku nemá žádnou živnost{c.person ? "." : " (firmy mohou podnikat i na základě jiného oprávnění)."}</span>}
          {c.tradesStatus === "ok" && c.trades.length === 0 && <span className="text-muted">Žádná aktivní živnost (všechny jsou zrušené nebo přerušené).</span>}
          {c.tradesStatus === "ok" && c.trades.length > 0 && (
            <div className="space-y-2" data-testid="ico-zivnosti">
              {strict.length > 0 && (
                <ul className="space-y-1">
                  {strict.map((t) => <li key={t.kind + t.name}><span className="font-semibold">{t.name}</span> <span className="text-[13px] text-muted">({KIND_LABEL[t.kind]})</span></li>)}
                </ul>
              )}
              {freeFields.length > 0 && (
                <details>
                  <summary className="cursor-pointer font-semibold">Volná živnost – {freeFields.length} {freeFields.length === 1 ? "obor" : freeFields.length < 5 ? "obory" : "oborů"}</summary>
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[14px] text-muted">{freeFields.map((f) => <li key={f}>{f}</li>)}</ul>
                </details>
              )}
            </div>
          )}
        </Row>
      </dl>
      <p className="border-t border-line bg-paper px-5 py-3 text-[13px] text-muted">
        Zdroj: ARES a živnostenský rejstřík k dnešnímu dni ·{" "}
        <a href={`https://ares.gov.cz/ekonomicke-subjekty?ico=${c.ico}`} target="_blank" rel="noopener" className="font-semibold text-accent-ink underline">Detail v ARES</a>
      </p>
      {cta && <p className="border-t border-line px-5 py-3 text-[14px]">
        Je to vaše firma? <Link href="/pro-remeslniky" className="font-semibold text-accent-ink underline">Získávejte zakázky přes iRemeslo – 3 měsíce zdarma →</Link>
      </p>}
    </section>
  );
}

