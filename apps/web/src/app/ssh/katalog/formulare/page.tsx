import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: { absolute: "Formuláře a synonyma · Administrace iRemeslo" } };

type Row = { id: string; name: string; path: string; level: number; is_active: boolean };
type Stats = Record<string, { fields: number; synonyms: number; providers: number; inquiries: number }>;

/** Přehled formulářů a synonym: které položky mají vlastní pole poptávky a kolik výrazů pro hledání; odkaz na úpravu. */
export default async function CatalogForms({ searchParams }: PageProps<"/ssh/katalog/formulare">) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const [{ data }, { data: stats }] = await Promise.all([
    supabase.from("categories").select("id, name, path, level, is_active").order("path").limit(10000),
    supabase.rpc("admin_catalog_stats"),
  ]);
  const st = (stats ?? {}) as Stats;
  const rows = (data ?? []) as Row[];
  const filter = sp.bez === "synonym" ? "synonym" : sp.bez === "poli" ? "poli" : "";
  const withForm = rows.filter((r) => (st[r.id]?.fields ?? 0) > 0);
  const list = filter === "synonym" ? rows.filter((r) => (st[r.id]?.synonyms ?? 0) === 0 && r.level >= 2)
    : filter === "poli" ? rows.filter((r) => (st[r.id]?.fields ?? 0) === 0 && r.level >= 2) : withForm;
  return (
    <div className="space-y-4">
      <Link href="/ssh/katalog" className="text-[14px] text-muted hover:text-ink">← Katalog</Link>
      <h1 className="font-display text-[26px] font-extrabold">Formuláře a synonyma</h1>
      <p className="max-w-3xl text-[14px] text-muted">
        Pole poptávkového formuláře se dědí: služba přebírá pole nadřazených položek (vlastní pole se stejným klíčem je přepíše).
        Synonyma a klíčová slova určují, co zákazník najde v našeptávači a podle čeho se poptávka zařadí.
      </p>
      <nav className="flex flex-wrap gap-2 text-[14px]" aria-label="Filtr">
        <Link href="/ssh/katalog/formulare" className={filter === "" ? "btn-dark min-h-10" : "btn-ghost min-h-10"}>S vlastním formulářem ({withForm.length})</Link>
        <Link href="/ssh/katalog/formulare?bez=synonym" className={filter === "synonym" ? "btn-dark min-h-10" : "btn-ghost min-h-10"}>Bez synonym</Link>
        <Link href="/ssh/katalog/formulare?bez=poli" className={filter === "poli" ? "btn-dark min-h-10" : "btn-ghost min-h-10"}>Bez vlastních polí</Link>
      </nav>
      <div className="card overflow-x-auto">
        <table className="w-full text-[14px]" data-testid="formulare-tabulka">
          <thead><tr className="border-b border-line text-left text-[12px] text-muted">
            <th className="px-3 py-2">Položka</th><th className="px-3 py-2 text-right">Polí</th><th className="px-3 py-2 text-right">Synonym</th><th className="px-3 py-2"></th>
          </tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id} className={`border-b border-line last:border-0 ${r.is_active ? "" : "opacity-55"}`}>
                <td className="px-3 py-2"><span className="font-semibold">{r.name}</span><span className="block text-[12px] text-muted">{r.path}</span></td>
                <td className="px-3 py-2 text-right num">{st[r.id]?.fields ?? 0}</td>
                <td className="px-3 py-2 text-right num">{st[r.id]?.synonyms ?? 0}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  <Link href={`/ssh/katalog/${r.id}#formular`} className="font-semibold text-accent-ink underline">Formulář</Link>{" · "}
                  <Link href={`/ssh/katalog/${r.id}#vyrazy`} className="font-semibold text-accent-ink underline">Synonyma</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.length === 0 && <p className="p-4 text-[14px] text-muted">Nic k zobrazení.</p>}
      </div>
    </div>
  );
}
