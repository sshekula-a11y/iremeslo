import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatCzk } from "@iremeslo/core";
import { requireSvj } from "@/lib/svj";
import { requireUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { toHundredths, toInput } from "@/lib/money";
import { formatDate } from "@/lib/format";
import { REPAIR_STATUS, repairTone, type RepairStatus } from "@/lib/svj-labels";
import { acceptOffer, deleteRepair, saveRepair } from "../../../actions";
import { DangerButton, Field, SvjForm } from "../../../SvjForm";
import { FileUpload } from "../../../FileBox";
import { FileList, type SvjFile } from "../../../FileList";
import { RepairInquiry } from "./RepairInquiry";

export const metadata: Metadata = { title: "Oprava" };

type Repair = Record<string, string | null> & { id: string; title: string; description: string; status: RepairStatus; defect_id: string | null; inquiry_id: string | null;
  svj_buildings: { street: string; city: string; zip: string | null } | null; svj_defects: { number: number; title: string } | null };
type Offer = { id: string; firm: string; ico: string | null; city: string | null; price: string; vat_note: string; start_date: string | null; duration: string | null;
  message: string; valid_until: string; status: string; rating: { avg: number; count: number } | null; phone: string | null; email: string | null };
type Inq = { inquiry: { status: string; created_at: string; contact_email: string; slug: string | null }; offers: Offer[] } | null;

const INQ_STATUS: Record<string, string> = {
  pending: "Čeká na potvrzení – otevřete odkaz v e-mailu, který jsme vám poslali", open: "Zveřejněná – firmy posílají nabídky",
  closed: "Uzavřená", hidden: "Skrytá", expired: "Vypršela",
};

export default async function RepairPage({ params }: { params: Promise<{ id: string }> }) {
  const svj = await requireSvj();
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("svj_repairs").select("*, svj_buildings(street, city, zip), svj_defects(number, title)").eq("id", id).eq("svj_id", svj.id).maybeSingle();
  const r = data as unknown as Repair | null;
  if (!r) notFound();
  const [{ data: inq }, { data: files }] = await Promise.all([
    r.inquiry_id ? supabase.rpc("svj_repair_offers", { p_repair: id }) : Promise.resolve({ data: null }),
    supabase.from("svj_files").select("id, name, size, created_at").eq("repair_id", id).order("created_at"),
  ]);
  const q = inq as Inq;
  const running = q && (q.inquiry.status === "pending" || q.inquiry.status === "open");
  const v = (k: string) => r[k] ?? "";
  const m = (k: string) => (r[k] ? toInput(toHundredths(r[k])) : "");
  return (
    <div className="space-y-5">
      <Link href="/dum/opravy" className="text-[14px] font-semibold text-accent-ink">← Opravy</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-extrabold leading-tight">{r.title}</h1>
          {r.svj_defects && <Link href={`/dum/zavady/${r.defect_id}`} className="text-[14px] text-accent-ink underline">Závada č. {r.svj_defects.number}: {r.svj_defects.title}</Link>}
        </div>
        <span className={`rounded-full px-3 py-1 text-[13px] font-bold ${repairTone(r.status)}`} data-testid="oprava-stav">{REPAIR_STATUS[r.status]}</span>
      </div>
      <div className="grid gap-5 lg:grid-cols-[1fr_24rem]">
        <section className="min-w-0 space-y-5">
          <div className="card p-4">
            <h2 className="mb-3 font-display text-[17px] font-extrabold">Poptávka dodavatelům přes iRemeslo</h2>
            {q ? (
              <div className="space-y-3" data-testid="oprava-nabidky">
                <p className="text-[14px]"><strong>Stav poptávky:</strong> {INQ_STATUS[q.inquiry.status] ?? q.inquiry.status}
                  {q.inquiry.status === "open" && q.inquiry.slug && <> · <Link href={`/poptavky/${q.inquiry.slug}`} className="underline">veřejná stránka</Link></>}</p>
                {q.offers.length === 0 && <p className="text-[14px] text-muted">Zatím žádná nabídka. Jakmile firma pošle nabídku, přijde vám e-mail.</p>}
                {q.offers.map((o) => (
                  <div key={o.id} className={`rounded-xl border p-3 ${o.status === "accepted" ? "border-[#1f7a4d] bg-[#e7f6ec]" : "border-line"}`}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-semibold">{o.firm}{o.city ? <span className="font-normal text-muted"> · {o.city}</span> : null}
                        {o.rating && o.rating.count > 0 && <span className="ml-1 text-[13px] text-muted">★ {o.rating.avg} ({o.rating.count})</span>}</p>
                      <p className="num font-display text-[18px] font-extrabold">{formatCzk(toHundredths(o.price))} <span className="text-[12px] font-semibold text-muted">{o.vat_note === "with_vat" ? "s DPH" : "neplátce DPH"}</span></p>
                    </div>
                    <p className="text-[13px] text-muted">{o.start_date ? `Začátek ${formatDate(o.start_date)} · ` : ""}{o.duration ? `${o.duration} · ` : ""}platí do {formatDate(o.valid_until)}</p>
                    <p className="mt-1 whitespace-pre-line text-[14px]">{o.message}</p>
                    {o.status === "accepted" && <p className="mt-1 text-[14px] font-semibold text-[#1f7a4d]">Vybraný dodavatel{o.phone ? ` · ${o.phone}` : ""}{o.email ? ` · ${o.email}` : ""}</p>}
                    {o.status === "sent" && q.inquiry.status === "open" && (
                      <SvjForm action={acceptOffer} submit="Vybrat tohoto dodavatele" className="mt-2 space-y-2" danger={`Vybrat ${o.firm}? Ostatní firmy dostanou zprávu, že jste vybrali jinou nabídku.`}>
                        <input type="hidden" name="repair" value={r.id} /><input type="hidden" name="offer" value={o.id} />
                      </SvjForm>
                    )}
                    {o.status === "declined" && <p className="mt-1 text-[13px] text-muted">Nevybráno</p>}
                  </div>
                ))}
              </div>
            ) : null}
            {!running && (
              <div className={q ? "mt-4 border-t border-line pt-4" : ""}>
                <RepairInquiry repair={r.id} title={r.title} description={r.description} street={r.svj_buildings?.street ?? ""} city={r.svj_buildings?.city ?? ""}
                  zip={r.svj_buildings?.zip ?? ""} email={user.email ?? ""} name={svj.name.slice(0, 100)} />
              </div>
            )}
          </div>
          <div className="card space-y-3 p-4">
            <h2 className="font-display text-[17px] font-extrabold">Přílohy</h2>
            <p className="text-[13px] text-muted">Faktura, předávací protokol, smlouva nebo fotky po opravě (PDF nebo obrázek do 10 MB).</p>
            <FileList files={(files ?? []) as SvjFile[]} />
            <FileUpload svj={svj.id} repair={r.id} />
          </div>
        </section>
        <aside className="card h-fit p-4">
          <SvjForm action={saveRepair} submit="Uložit opravu" testid="oprava-form">
            <input type="hidden" name="id" value={r.id} />
            <Field label="Název" name="title" defaultValue={r.title} required minLength={3} maxLength={120} />
            <label className="block"><span className="label">Stav</span>
              <select name="status" defaultValue={r.status} className="field">{Object.entries(REPAIR_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="block"><span className="label">Popis</span><textarea name="description" defaultValue={r.description} maxLength={4000} rows={3} className="field min-h-20 py-2" /></label>
            <fieldset className="space-y-3 border-t border-line pt-3"><legend className="label pt-3">Dodavatel</legend>
              <Field label="Firma / řemeslník" name="supplier_name" defaultValue={v("supplier_name")} maxLength={200} />
              <div className="grid grid-cols-2 gap-2">
                <Field label="IČO" name="supplier_ico" defaultValue={v("supplier_ico")} inputMode="numeric" maxLength={10} />
                <Field label="Telefon" name="supplier_phone" defaultValue={v("supplier_phone")} maxLength={30} />
              </div>
              <Field label="E-mail" name="supplier_email" type="email" defaultValue={v("supplier_email")} maxLength={254} />
            </fieldset>
            <fieldset className="grid grid-cols-2 gap-2 border-t border-line pt-3"><legend className="label pt-3">Cena a termíny</legend>
              <Field label="Cena podle nabídky (Kč)" name="price_estimate" defaultValue={m("price_estimate")} inputMode="decimal" />
              <Field label="Konečná cena (Kč)" name="price_final" defaultValue={m("price_final")} inputMode="decimal" />
              <Field label="Objednáno" name="ordered_on" type="date" defaultValue={v("ordered_on")} />
              <Field label="Plánovaný termín" name="planned_on" type="date" defaultValue={v("planned_on")} />
              <Field label="Předáno / převzato" name="handed_over_on" type="date" defaultValue={v("handed_over_on")} className="col-span-2" />
            </fieldset>
            <fieldset className="grid grid-cols-2 gap-2 border-t border-line pt-3"><legend className="label pt-3">Faktura</legend>
              <Field label="Číslo faktury" name="invoice_number" defaultValue={v("invoice_number")} maxLength={40} />
              <Field label="Vystavena" name="invoice_date" type="date" defaultValue={v("invoice_date")} />
              <Field label="Splatnost" name="invoice_due" type="date" defaultValue={v("invoice_due")} />
              <Field label="Zaplaceno" name="paid_on" type="date" defaultValue={v("paid_on")} />
            </fieldset>
            <label className="block"><span className="label">Poznámka</span><textarea name="note" defaultValue={v("note")} maxLength={2000} rows={2} className="field min-h-16 py-2" /></label>
            <p className="text-[12px] text-muted">Po zadání data předání se oprava přepne na „Předáno“, po zadání data zaplacení na „Zaplaceno“ a závada se uzavře.</p>
          </SvjForm>
          <form action={deleteRepair} className="mt-4"><input type="hidden" name="id" value={r.id} />
            <DangerButton label="Smazat opravu" confirm="Opravdu smazat opravu i s přílohami? Poptávka zůstane." /></form>
        </aside>
      </div>
    </div>
  );
}
