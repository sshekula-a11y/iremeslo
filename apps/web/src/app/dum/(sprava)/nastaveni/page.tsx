import type { Metadata } from "next";
import { requireSvj, svjBuildings } from "@/lib/svj";
import { SITE_URL } from "@/lib/site";
import { newReportLink, saveBuilding, saveSvj, toggleReport } from "../../actions";
import { DangerButton, Field, SvjForm } from "../../SvjForm";

export const metadata: Metadata = { title: "Dům a nastavení" };

export default async function SettingsPage() {
  const svj = await requireSvj();
  const buildings = await svjBuildings(svj.id);
  return (
    <div className="max-w-3xl space-y-5">
      <h1 className="font-display text-[26px] font-extrabold">Dům a nastavení</h1>
      <section className="card p-4">
        <h2 className="mb-3 font-display text-[18px] font-extrabold">Společenství</h2>
        <SvjForm action={saveSvj} submit="Uložit">
          <Field label="Název" name="name" defaultValue={svj.name} required minLength={2} maxLength={200} />
          <Field label="IČO" name="ico" defaultValue={svj.ico ?? ""} inputMode="numeric" maxLength={10} />
        </SvjForm>
      </section>
      {buildings.map((b) => (
        <section key={b.id} className="card space-y-4 p-4">
          <h2 className="font-display text-[18px] font-extrabold">{b.name}</h2>
          <SvjForm action={saveBuilding} submit="Uložit dům">
            <input type="hidden" name="id" value={b.id} />
            <Field label="Název (vchod, dům)" name="name" defaultValue={b.name} maxLength={120} />
            <div className="grid gap-2 sm:grid-cols-[1fr_1fr_7rem]">
              <Field label="Ulice a číslo" name="street" defaultValue={b.street} required />
              <Field label="Obec" name="city" defaultValue={b.city} required />
              <Field label="PSČ" name="zip" defaultValue={b.zip ?? ""} />
            </div>
          </SvjForm>
          <div className="border-t border-line pt-3 text-[14px]">
            <p className="font-semibold">Odkaz pro hlášení závad {b.report_enabled ? "" : "(vypnuto)"}</p>
            <p className="break-all text-muted">{SITE_URL}/zavada/{b.report_token}</p>
            <div className="mt-2 flex flex-wrap gap-3">
              <form action={newReportLink}><input type="hidden" name="id" value={b.id} />
                <DangerButton label="Vydat nový odkaz" confirm="Starý odkaz i QR kód přestanou fungovat – bude potřeba vytisknout nový plakát. Pokračovat?" className="btn-ghost h-10 text-[14px]" /></form>
              <form action={toggleReport}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="on" value={b.report_enabled ? "0" : "1"} />
                <button className="btn-ghost h-10 text-[14px]">{b.report_enabled ? "Vypnout hlášení odkazem" : "Zapnout hlášení odkazem"}</button></form>
            </div>
          </div>
        </section>
      ))}
      <section className="card p-4">
        <h2 className="mb-3 font-display text-[18px] font-extrabold">Přidat další dům nebo vchod</h2>
        <SvjForm action={saveBuilding} submit="Přidat dům" reset>
          <Field label="Název" name="name" maxLength={120} placeholder="Vchod B" />
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_7rem]">
            <Field label="Ulice a číslo" name="street" required />
            <Field label="Obec" name="city" required />
            <Field label="PSČ" name="zip" />
          </div>
        </SvjForm>
      </section>
      <p className="text-[13px] text-muted">Pozvání dalších členů výboru a rozpočet domu připravujeme v další fázi. Napište nám, co vám chybí: info@iremeslo.cz.</p>
    </div>
  );
}
