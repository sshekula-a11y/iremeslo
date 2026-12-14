import type { Metadata } from "next";
import Link from "next/link";
import { adminDate, requireAdmin, SUB_STATUS_LABELS } from "@/lib/admin";
import { ROLE_LABELS } from "@/lib/labels";
import { BanForm } from "../BanForm";
import { ActionForm } from "../ActionForm";
import { setSubscription, verifyUserEmail } from "../actions";

export const metadata: Metadata = { title: "Uživatelé" };

interface Row {
  id: string; email: string; created_at: string | null; last_sign_in_at: string | null; banned: boolean; is_admin: boolean;
  unverified: boolean;
  companies: { id: string; name: string; role: "owner" | "office" | "worker"; plan: string | null; plan_id: string | null; status: string | null; period_end: string | null; read_only: boolean }[];
}

export default async function AdminUsers({ searchParams }: PageProps<"/ssh/uzivatele">) {
  const { supabase, user } = await requireAdmin();
  const { q } = await searchParams;
  const search = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const [{ data, error }, { data: plans }] = await Promise.all([
    supabase.rpc("admin_users", { p_search: search }),
    supabase.from("plans").select("id, name").order("sort"),
  ]);
  if (error) throw new Error("Uživatele se nepodařilo načíst.");
  const rows = (data ?? []) as Row[];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-[26px] font-extrabold">Uživatelé <span className="text-muted">({rows.length})</span></h1>
        <form className="flex gap-2" role="search">
          <input name="q" defaultValue={search} className="field w-64" placeholder="E-mail" aria-label="Hledat uživatele" />
          <button className="btn-dark">Hledat</button>
        </form>
      </div>
      <p className="text-[13px] text-muted">
        Nepotvrzený účet aktivujete tlačítkem „Aktivovat účet“ (jako by klikl na odkaz v e-mailu). Tarif (např. Profi zdarma do určitého data) nastavíte tlačítkem „Tarif“ u firmy uživatele.
        Uživatel bez firmy tarif mít nemůže – nejdřív si musí firmu založit (dokončit registraci).
        Zablokovaný uživatel se nepřihlásí a jeho aktivní přihlášení se ukončí (již otevřená stránka mu může fungovat nejvýše hodinu).</p>
      <ul className="card divide-y divide-line">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="font-semibold">
                {r.email}
                {r.is_admin && <span className="ml-2 rounded-full bg-ink px-2 py-0.5 text-[11px] font-semibold text-white">provozovatel</span>}
                {r.banned && <span className="ml-2 rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">zablokovaný</span>}
                {r.unverified && <span className="ml-2 rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn" data-testid="uzivatel-neaktivni">nepotvrzený e-mail</span>}
              </p>
              <p className="text-[13px] text-muted">
                registrace {adminDate(r.created_at)} · poslední přihlášení {adminDate(r.last_sign_in_at, true)}
              </p>
              {r.companies.length > 0 ? (
                <p className="text-[13px]">
                  {r.companies.map((c) => (
                    <span key={c.id} className="block">
                      <Link className="text-accent-ink hover:underline" href={`/ssh/firmy/${c.id}`}>{c.name}</Link> <span className="text-muted">({ROLE_LABELS[c.role]})</span>
                      {" · "}<span data-testid="uzivatel-tarif">{c.plan ?? "bez tarifu"}{c.status && <> · {SUB_STATUS_LABELS[c.status] ?? c.status}</>}{c.period_end && <> do {adminDate(c.period_end)}</>}{c.read_only && " · jen pro čtení"}</span>
                      <details className="mt-1" data-testid="uzivatel-tarif-formular">
                        <summary className="cursor-pointer font-semibold text-accent-ink">Tarif – {c.name}</summary>
                        <div className="mt-2 max-w-md rounded-xl border border-line p-3">
                          <ActionForm action={setSubscription} submit="Uložit tarif" tone="primary">
                            <input type="hidden" name="company" value={c.id} />
                            <input type="hidden" name="interval" value="" />
                            <div className="grid gap-2 sm:grid-cols-2">
                              <label className="text-[13px]">Tarif
                                <select name="plan" className="field" defaultValue={c.plan_id ?? "beta"}>
                                  {(plans ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                                </select>
                              </label>
                              <label className="text-[13px]">Stav
                                <select name="status" className="field" defaultValue={c.status && c.status !== "read_only" ? c.status : "active"}>
                                  <option value="active">Aktivní</option><option value="trialing">Zkušební</option>
                                  <option value="past_due">Po splatnosti</option><option value="canceled">Zrušené</option>
                                </select>
                              </label>
                              <label className="text-[13px]">Platí do
                                <input name="period_end" type="date" className="field" defaultValue={c.period_end ?? ""} />
                              </label>
                              <label className="text-[13px]">Poznámka
                                <input name="note" className="field" maxLength={300} placeholder="např. zdarma na rok" />
                              </label>
                            </div>
                          </ActionForm>
                          <Link className="mt-2 inline-block text-[13px] text-accent-ink underline" href={`/ssh/firmy/${c.id}#tarif`}>detail firmy a platby</Link>
                        </div>
                      </details>
                    </span>
                  ))}
                </p>
              ) : <p className="text-[13px] text-muted">Bez firmy (nedokončená registrace) – tarif nelze nastavit, dokud si nezaloží firmu</p>}
            </div>
            <div className="flex flex-wrap items-start gap-2">
              {r.unverified && (
                <ActionForm action={verifyUserEmail} submit="Aktivovat účet" tone="ghost">
                  <input type="hidden" name="user" value={r.id} />
                </ActionForm>
              )}
              {!r.is_admin && r.id !== user.id && <BanForm userId={r.id} banned={r.banned} />}
            </div>
          </li>
        ))}
        {rows.length === 0 && <li className="px-4 py-8 text-center text-muted">Nic nenalezeno.</li>}
      </ul>
    </div>
  );
}
