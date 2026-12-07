import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { NewClientForm } from "./NewClientForm";

export const metadata: Metadata = { title: "Zákazníci" };

export default async function ClientsPage() {
  const company = await requireStaff();
  const supabase = await createClient();
  const { data: clients } = await supabase
    .from("clients")
    .select("id, kind, name, ico, email, phone, city, bank_account")
    .eq("company_id", company.id)
    .order("name");

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
      <section>
        <h1 className="mb-4 font-display text-[26px] font-extrabold">Zákazníci</h1>
        <div className="card divide-y divide-line">
          {clients && clients.length > 0 ? (
            clients.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-[13px] text-muted">
                    {[c.kind === "company" ? (c.ico ? `IČO ${c.ico}` : "Firma") : "Soukromá osoba", c.city].filter(Boolean).join(" · ")}
                    {c.bank_account && <span className="num block" data-testid="zakaznik-ucet">Účet {c.bank_account}</span>}
                  </p>
                </div>
                <div className="flex min-w-0 flex-wrap gap-x-3 text-[14px]">
                  {c.phone && <a className="text-accent-ink inline-flex min-h-11 items-center whitespace-nowrap sm:min-h-0" href={`tel:${c.phone}`}>{c.phone}</a>}
                  {c.email && <a className="text-accent-ink inline-flex min-h-11 min-w-0 items-center break-all sm:min-h-0" href={`mailto:${c.email}`}>{c.email}</a>}
                </div>
              </div>
            ))
          ) : (
            <p className="px-4 py-8 text-center text-muted">Zatím žádní zákazníci. Přidejte prvního vpravo, nebo rovnou u zakázky.</p>
          )}
        </div>
      </section>

      <aside>
        <Link href="/app/zakaznici/import-export" className="btn-ghost mb-3 w-full">Import a export (vCard, Excel, ZIP)</Link>
        <NewClientForm />
      </aside>
    </div>
  );
}
