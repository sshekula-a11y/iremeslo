import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { PrintButton } from "./PrintButton";

export const metadata: Metadata = { title: "Daňový doklad – předplatné" };

interface Doc {
  doc_number: string; paid_on: string; issued_on: string; amount: number; base: number; vat: number; vat_pct: number;
  plan_name: string; billing_interval: "month" | "year"; period_start: string; period_end: string; vs: string | null; credit: number | null;
  operator: { name: string; ico: string; dic: string; address: string }; account: string;
  customer: { name: string; ico: string | null; dic: string | null; street: string | null; city: string | null; zip: string | null };
}
/** Na daňovém dokladu vždy s haléři: 499 → „499,00 Kč“. */
const money = (n: number) => `${Number(n).toLocaleString("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\s/g, "\u00a0")} Kč`;

/** Daňový doklad provozovatele za předplatné (DUZP = den přijetí platby). */
export default async function BillingDocPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const company = await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase.rpc("billing_document", { p_company: company.id, p_payment: Number(id) });
  if (!data) notFound();
  const d = data as Doc;
  const c = d.customer;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/app/predplatne" className="text-[14px] text-muted hover:text-ink">← Předplatné a platby</Link>
        <PrintButton />
      </div>
      <article className="card space-y-6 p-6 print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-[24px] font-extrabold">Faktura – daňový doklad</h1>
            <p className="num text-[16px] font-semibold">č. {d.doc_number}</p>
          </div>
          <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 text-[14px]">
            <dt className="text-muted">Datum vystavení</dt><dd>{formatDate(d.issued_on)}</dd>
            <dt className="text-muted">Datum uskutečnění plnění</dt><dd>{formatDate(d.paid_on)}</dd>
            <dt className="text-muted">Uhrazeno</dt><dd>{formatDate(d.paid_on)} převodem</dd>
            {d.vs && <><dt className="text-muted">Variabilní symbol</dt><dd className="num">{d.vs}</dd></>}
          </dl>
        </header>
        <div className="grid gap-4 sm:grid-cols-2">
          <section>
            <h2 className="text-[13px] font-bold uppercase tracking-wide text-muted">Dodavatel</h2>
            <p className="font-semibold">{d.operator.name}</p>
            <p className="text-[14px]">{d.operator.address}</p>
            <p className="text-[14px]">IČO {d.operator.ico} · DIČ {d.operator.dic}</p>
            <p className="text-[14px] text-muted">Účet {d.account}</p>
          </section>
          <section>
            <h2 className="text-[13px] font-bold uppercase tracking-wide text-muted">Odběratel</h2>
            <p className="font-semibold">{c.name}</p>
            {(c.street || c.city) && <p className="text-[14px]">{[c.street, [c.zip, c.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")}</p>}
            <p className="text-[14px]">{c.ico ? `IČO ${c.ico}` : ""}{c.dic ? ` · DIČ ${c.dic}` : ""}</p>
          </section>
        </div>
        <table className="w-full text-[14px]">
          <thead className="border-b border-line text-left text-[12px] text-muted">
            <tr><th className="py-2 font-medium">Položka</th><th className="py-2 text-right font-medium">Základ</th><th className="py-2 text-right font-medium">DPH {d.vat_pct} %</th><th className="py-2 text-right font-medium">Celkem</th></tr>
          </thead>
          <tbody>
            <tr className="border-b border-line">
              <td className="py-2 pr-2">Předplatné iRemeslo.cz – tarif {d.plan_name} ({d.billing_interval === "year" ? "roční" : "měsíční"}), období {formatDate(d.period_start)} – {formatDate(d.period_end)}
                {d.credit ? <span className="block text-[12px] text-muted">Po odečtení {money(d.credit)} bez DPH za nevyčerpané dny předchozího tarifu.</span> : null}</td>
              <td className="num py-2 text-right">{money(d.base)}</td>
              <td className="num py-2 text-right">{money(d.vat)}</td>
              <td className="num py-2 text-right font-semibold">{money(d.amount)}</td>
            </tr>
          </tbody>
        </table>
        <div className="flex justify-end">
          <dl className="grid grid-cols-[auto_auto] gap-x-6 gap-y-1 text-[15px]">
            <dt className="text-muted">Základ daně {d.vat_pct} %</dt><dd className="num text-right">{money(d.base)}</dd>
            <dt className="text-muted">DPH {d.vat_pct} %</dt><dd className="num text-right">{money(d.vat)}</dd>
            <dt className="font-semibold">Celkem uhrazeno</dt><dd className="num text-right text-[18px] font-extrabold">{money(d.amount)}</dd>
          </dl>
        </div>
        <p className="text-[12px] text-muted">Nehraďte – doklad je již uhrazen. Vystaveno elektronicky v aplikaci iRemeslo.cz.</p>
      </article>
    </div>
  );
}
