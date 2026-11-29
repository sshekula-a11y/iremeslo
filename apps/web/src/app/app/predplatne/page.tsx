import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { buildSpayd } from "@iremeslo/core";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { kc } from "@/lib/pricing";
import { toHundredths } from "@/lib/money";
import { CancelOrderButton, PlanPicker, RenewalToggle } from "./PlanPicker";
import type { BillingInfo } from "./types";

export const metadata: Metadata = { title: "Předplatné a platby" };

const money = (n: number) => `${kc(Number(n))} Kč`;
const STATUS: Record<string, string> = { trialing: "Zkušební období", active: "Aktivní", past_due: "Po splatnosti", read_only: "Jen pro čtení", canceled: "Zrušeno" };

export default async function BillingPage() {
  const company = await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billing_info", { p_company: company.id });
  if (error || !data) throw new Error("Předplatné se nepodařilo načíst.");
  const info = data as BillingInfo;
  const sub = info.subscription;
  const p = info.pending;

  let qr: string | null = null;
  if (p && info.iban) {
    try {
      qr = await QRCode.toDataURL(buildSpayd({ iban: info.iban, amount: toHundredths(String(p.total)), variableSymbol: p.vs, dueDate: p.due_date,
        message: `iRemeslo ${p.plan_name} ${company.name}`.slice(0, 60), recipientName: "ESTI INTERNATIONAL s.r.o." }),
        { errorCorrectionLevel: "M", margin: 1, width: 360 });
    } catch { qr = null; }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="font-display text-[26px] font-extrabold">Předplatné a platby</h1>
        <p className="text-[15px] text-muted">Tarif si vyberete a zaplatíte převodem nebo QR platbou v bankovní aplikaci. Bez karty a bez automatického strhávání.</p>
      </div>

      {sub && (
        <section className="card grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:items-center" aria-label="Současný stav">
          <div className="space-y-1">
            <p className="text-[13px] text-muted">Současný tarif</p>
            <p className="font-display text-[20px] font-extrabold">{sub.plan_name ?? sub.plan_id} <span className="text-[14px] font-semibold text-muted">· {STATUS[sub.status] ?? sub.status}</span></p>
            <p className="text-[14px]">
              {sub.status === "trialing" ? <>Zkušební období do <strong>{formatDate(sub.pending_from ? prevDay(sub.pending_from) : sub.period_end)}</strong>.</>
                : sub.period_end ? <>Zaplaceno do <strong>{formatDate(sub.period_end)}</strong>{sub.billing_interval ? ` (${sub.billing_interval === "year" ? "ročně" : "měsíčně"})` : ""}.</> : null}
              {!sub.ok && <strong className="text-warn"> Aplikace je teď jen pro čtení – po zaplacení se hned odemkne.</strong>}
            </p>
            {sub.pending_plan_name && sub.pending_from && (
              <p className="text-[14px] text-ok">Zaplaceno: tarif <strong>{sub.pending_plan_name}</strong> začne platit {formatDate(sub.pending_from)} a poběží do {formatDate(sub.period_end)}.</p>
            )}
          </div>
          {info.is_owner && sub.paid && sub.period_end && <RenewalToggle cancel={sub.cancel_at_period_end} end={sub.period_end} />}
        </section>
      )}

      {p && (
        <section className="card overflow-hidden border-accent" aria-labelledby="platba">
          <div className="bg-accent-soft px-4 py-3">
            <h2 id="platba" className="font-display text-[19px] font-extrabold">Zaplaťte převodem – {p.plan_name}, {p.billing_interval === "year" ? "rok" : "měsíc"}</h2>
            <p className="text-[14px]">Naskenujte QR kód v bankovní aplikaci, nebo zadejte platbu ručně. Po připsání platby tarif zapneme a pošleme daňový doklad e-mailem.</p>
          </div>
          <div className="grid gap-5 p-4 sm:grid-cols-[auto_1fr] sm:items-center">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qr} alt="QR platba" width={200} height={200} className="mx-auto size-[200px] rounded-xl ring-1 ring-line" />
            ) : <p className="text-[14px] text-muted">QR kód se nepodařilo vytvořit – zadejte platbu ručně.</p>}
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[15px]">
              <dt className="text-muted">Částka</dt><dd className="num text-[20px] font-extrabold">{money(p.total)}</dd>
              <dt className="text-muted">Účet</dt><dd className="num font-semibold">{info.account}</dd>
              <dt className="text-muted">Variabilní symbol</dt><dd className="num font-semibold">{p.vs}</dd>
              <dt className="text-muted">Splatnost</dt><dd>{formatDate(p.due_date)}</dd>
              <dt className="text-muted">Z toho DPH</dt><dd className="num text-muted">{money(p.vat)} ({info.vat_pct} %)</dd>
              {p.credit > 0 && <><dt className="text-muted">Zápočet</dt><dd className="text-ok">−{money(p.credit)} bez DPH za nevyčerpané dny</dd></>}
            </dl>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-muted">
            <span>Zálohová faktura není daňový doklad. Platbu obvykle zapíšeme do 1–2 pracovních dnů od připsání.</span>
            <span className="flex flex-wrap items-center gap-4">
              <Link className="font-semibold text-accent-ink hover:underline" href={`/app/predplatne/faktura/${p.id}`}>Zobrazit fakturu</Link>
              <a className="font-semibold text-accent-ink hover:underline" href={`/app/predplatne/faktura/${p.id}/pdf`} target="_blank" rel="noopener">Stáhnout PDF</a>
              {info.is_owner && <CancelOrderButton />}
            </span>
          </div>
        </section>
      )}

      {!info.iban && <p className="rounded-xl bg-warn-soft px-3 py-2.5 text-[14px] text-warn">Platby převodem právě nastavujeme. Pro objednání napište na <a className="underline" href="mailto:info@iremeslo.cz">info@iremeslo.cz</a>.</p>}

      <PlanPicker info={info} />

      <section className="card" aria-labelledby="platby">
        <h2 id="platby" className="border-b border-line px-4 py-3 font-display text-[17px] font-bold">Zaplacené předplatné a doklady</h2>
        {info.payments.length ? (
          <ul className="divide-y divide-line text-[14px]">
            {info.payments.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <span><strong>{x.plan_name}</strong> <span className="text-muted">· {formatDate(x.period_start)} – {formatDate(x.period_end)} · zaplaceno {formatDate(x.paid_on)}</span></span>
                <span className="flex items-center gap-3">
                  <span className="num font-semibold">{money(x.amount)}</span>
                  {x.doc_number && <Link className="font-semibold text-accent-ink hover:underline" href={`/app/predplatne/doklad/${x.id}`}>Doklad {x.doc_number}</Link>}
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="px-4 py-6 text-center text-muted">Zatím žádné platby.</p>}
      </section>
      <p className="text-[13px] text-muted">Podrobnosti v <Link className="underline" href="/obchodni-podminky">obchodních podmínkách</Link> (čl. 4). Dotazy k platbám: <a className="underline" href="mailto:info@iremeslo.cz">info@iremeslo.cz</a>.</p>
    </div>
  );
}

function prevDay(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
