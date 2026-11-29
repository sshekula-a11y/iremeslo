import type { Metadata } from "next";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { czk } from "@/lib/format";
import { formatDate } from "@/lib/format";
import { addEmployee, cancelInvite } from "./actions";
import { InviteForm } from "./InviteForm";
import { EmployeeActions, type EmployeeCard } from "./EmployeeActions";
import { getPlan } from "@/lib/plan";
import { PlanUpsell } from "@/components/PlanUpsell";

export const metadata: Metadata = { title: "Zaměstnanci" };

export default async function EmployeesPage() {
  const company = await requireStaff();
  const supabase = await createClient();
  const { data: employees } = await supabase
    .from("employees")
    .select("id, name, phone, rate_hour, rate_day, active, user_id")
    .eq("company_id", company.id)
    .order("active", { ascending: false })
    .order("name");
  const isOwner = company.role === "owner";
  const canInvite = isOwner && (await getPlan(company.id)).has("workers");
  const { data: inv } = isOwner ? await supabase.rpc("company_invitations", { p_company: company.id }) : { data: null };
  const invitations = (inv ?? []) as { id: string; email: string; role: string; employee_id: string | null; employee: string | null; expires_at: string; expired: boolean }[];

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
      <section>
        <h1 className="mb-1 font-display text-[26px] font-extrabold">Zaměstnanci</h1>
        <p className="mb-4 text-[14px] text-muted">Nákladové sazby se v zakázce předvyplní a můžete je tam upravit. Vyřazení zaměstnanci se v nových zakázkách nenabízí.</p>
        <div className="card divide-y divide-line">
          {employees && employees.length > 0 ? (
            employees.map((e) => (
              <div key={e.id} className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 ${e.active ? "" : "bg-paper/70"}`}>
                <div>
                  <p className="font-semibold">{e.name}{!e.active && <span className="ml-2 rounded-full bg-paper px-2 py-0.5 text-[12px] font-semibold text-muted ring-1 ring-line">Vyřazený</span>}</p>
                  {e.phone && <a className="whitespace-nowrap text-[13px] text-accent-ink" href={`tel:${e.phone}`}>{e.phone}</a>}
                </div>
                <p className="num text-[14px] text-muted">
                  {czk(e.rate_hour)} / hod · {czk(e.rate_day)} / den
                </p>
                {e.user_id ? (
                  <p className="w-full text-[13px] font-semibold text-ok">✓ Má přístup do aplikace</p>
                ) : canInvite && e.active && (
                  <details className="w-full">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center text-[14px] font-semibold text-accent-ink sm:min-h-0">
                      {invitations.some((i) => i.employee_id === e.id && !i.expired) ? "Pozvánka odeslána – poslat znovu" : "Pozvat do aplikace"}
                    </summary>
                    <InviteForm employeeId={e.id} compact />
                  </details>
                )}
                <EmployeeActions e={e as EmployeeCard} isOwner={isOwner} />
              </div>
            ))
          ) : (
            <p className="px-4 py-8 text-center text-muted">Přidejte sebe i své kolegy – bez nich nelze spočítat náklady na práci.</p>
          )}
        </div>
      </section>
      <aside className="space-y-5">
        {isOwner && invitations.length > 0 && (
          <section className="card p-4" aria-labelledby="pozvanky">
            <h2 id="pozvanky" className="font-display text-[17px] font-bold">Odeslané pozvánky</h2>
            <ul className="mt-2 divide-y divide-line">
              {invitations.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[14px]">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{i.email}</span>
                    <span className="block text-[13px] text-muted">
                      {i.employee ? `${i.employee} · ` : ""}{i.role === "worker" ? "pracovník" : "kancelář"} · {i.expired ? "vypršela" : `platí do ${formatDate(i.expires_at.slice(0, 10))}`}
                    </span>
                  </span>
                  <form action={cancelInvite}>
                    <input type="hidden" name="id" value={i.id} />
                    <button className="min-h-11 text-[13px] text-muted underline hover:text-warn sm:min-h-0">Zrušit</button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        )}
        {isOwner && !canInvite && <PlanUpsell feature="workers" text="Pozvaný pracovník uvidí v telefonu své zakázky, termíny a adresy – ne ceny ani zisk. Tarif Start je pro jednoho uživatele." compact />}
        {canInvite && (
          <section className="card p-4" aria-labelledby="pozvat">
            <h2 id="pozvat" className="font-display text-[17px] font-bold">Pozvat kolegu do aplikace</h2>
            <p className="mb-3 mt-1 text-[13px] text-muted">Třeba kancelář nebo účetní. Pracovníka pozvete přímo u jeho karty vlevo – pak uvidí své zakázky.</p>
            <InviteForm />
          </section>
        )}
        <form action={addEmployee} className="card space-y-3 p-4">
          <h2 className="font-display text-[17px] font-bold">Přidat zaměstnance</h2>
          <div>
            <label className="label" htmlFor="e-name">Jméno</label>
            <input className="field" id="e-name" name="name" required />
          </div>
          <div>
            <label className="label" htmlFor="e-phone">Telefon</label>
            <input className="field" id="e-phone" name="phone" type="tel" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label" htmlFor="e-hour">Kč / hod</label>
              <input className="field num" id="e-hour" name="rate_hour" inputMode="decimal" />
            </div>
            <div>
              <label className="label" htmlFor="e-day">Kč / den</label>
              <input className="field num" id="e-day" name="rate_day" inputMode="decimal" />
            </div>
          </div>
          <button className="btn-primary w-full">Přidat zaměstnance</button>
        </form>
      </aside>
    </div>
  );
}
