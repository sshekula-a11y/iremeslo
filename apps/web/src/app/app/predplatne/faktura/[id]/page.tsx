import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/data";
import { invoiceDate, invoiceItem, invoiceMoney, invoiceQr, loadBillingInvoice } from "@/lib/billing-invoice";
import { Logo } from "@/components/Logo";
import { CancelOrderButton } from "../../PlanPicker";

export const metadata: Metadata = { title: "Faktura za předplatné" };

/** Zálohová faktura za předplatné: náhled s QR platbou a stažení PDF (stejné PDF chodí e-mailem). */
export default async function BillingInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const company = await requireStaff();
  const inv = await loadBillingInvoice(company.id, Number(id));
  if (!inv) notFound();
  const qr = inv.status === "pending" ? await invoiceQr(inv) : null;
  const c = inv.customer;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/app/predplatne" className="text-[14px] text-muted hover:text-ink">← Předplatné a platby</Link>
        <a className="btn-primary min-h-11" href={`/app/predplatne/faktura/${inv.id}/pdf`} target="_blank" rel="noopener">Stáhnout PDF</a>
      </div>
      {inv.status === "paid" && <p className="rounded-xl bg-ok-soft px-3 py-2.5 text-[14px] text-ok">Zaplaceno – daňový doklad najdete v Předplatné a platby.</p>}
      {inv.status === "canceled" && <p className="rounded-xl bg-warn-soft px-3 py-2.5 text-[14px] text-warn">Tato faktura byla zrušena – neplaťte ji.</p>}
      <article className="card overflow-hidden">
        <div className="h-1.5 bg-accent" />
        <div className="space-y-5 p-5 sm:p-6">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <Logo height={28} />
            <div className="text-right">
              <h1 className="font-display text-[22px] font-extrabold uppercase">Zálohová faktura</h1>
              <p className="num font-semibold">č. {inv.vs}</p>
              <p className="text-[12px] text-muted">není daňový doklad</p>
            </div>
          </header>
          <div className="grid gap-3 sm:grid-cols-2">
            <section className="rounded-xl p-3 ring-1 ring-line">
              <h2 className="text-[12px] font-bold uppercase tracking-wide text-muted">Dodavatel</h2>
              <p className="font-semibold">{inv.operator.name}</p>
              <p className="text-[14px] text-muted">{inv.operator.address}</p>
              <p className="text-[14px] text-muted">IČO {inv.operator.ico} · DIČ {inv.operator.dic}</p>
            </section>
            <section className="rounded-xl p-3 ring-1 ring-line">
              <h2 className="text-[12px] font-bold uppercase tracking-wide text-muted">Odběratel</h2>
              <p className="font-semibold">{c.name}</p>
              {(c.street || c.city) && <p className="text-[14px] text-muted">{[c.street, [c.zip, c.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")}</p>}
              <p className="text-[14px] text-muted">{[c.ico ? `IČO ${c.ico}` : "", c.dic ? `DIČ ${c.dic}` : ""].filter(Boolean).join(" · ")}</p>
            </section>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl p-3 text-[14px] ring-1 ring-line sm:grid-cols-3">
            {([["Datum vystavení", invoiceDate(inv.issued_on)], ["Splatnost", invoiceDate(inv.due_date)], ["Variabilní symbol", inv.vs],
              ["Účet", inv.account], ["Úhrada", "převodem / QR platba"], ["Celkem k úhradě", invoiceMoney(inv.total)]] as const).map(([k, v]) => (
              <div key={k}><dt className="text-[12px] text-muted">{k}</dt><dd className="num font-semibold">{v}</dd></div>
            ))}
          </dl>
          <div className="space-y-1 text-[14px]">
            <div className="flex justify-between gap-3 border-b border-line pb-2"><span>{invoiceItem(inv)}</span><span className="num">{invoiceMoney(inv.price)}</span></div>
            {inv.credit > 0 && <div className="flex justify-between gap-3 text-ok"><span>Zápočet nevyčerpaných dnů dosavadního tarifu</span><span className="num">−{invoiceMoney(inv.credit)}</span></div>}
            <div className="flex justify-between gap-3 text-muted"><span>Základ daně {inv.vat_pct} %</span><span className="num">{invoiceMoney(inv.base)}</span></div>
            <div className="flex justify-between gap-3 text-muted"><span>DPH {inv.vat_pct} %</span><span className="num">{invoiceMoney(inv.vat)}</span></div>
            <div className="flex justify-between gap-3 border-t border-ink pt-2 text-[18px] font-extrabold"><span>Celkem k úhradě</span><span className="num">{invoiceMoney(inv.total)}</span></div>
          </div>
          {qr && (
            <div className="grid items-center gap-4 rounded-xl bg-paper p-4 sm:grid-cols-[auto_1fr]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt="QR platba" width={180} height={180} className="mx-auto size-[180px] rounded-lg bg-white" />
              <div className="space-y-1 text-[14px]">
                <p className="text-[16px] font-bold">Zaplaťte QR platbou</p>
                <p className="text-muted">Naskenujte kód v bankovní aplikaci – vyplní se účet, částka i variabilní symbol.</p>
                <p className="text-muted">{inv.starts === "payment" ? "Tarif zapneme hned po připsání platby." : `Tarif bude platit od ${invoiceDate(inv.start_date)}.`} Po přijetí platby pošleme daňový doklad.</p>
              </div>
            </div>
          )}
        </div>
      </article>
      {inv.status === "pending" && <div className="flex justify-end"><CancelOrderButton /></div>}
    </div>
  );
}
