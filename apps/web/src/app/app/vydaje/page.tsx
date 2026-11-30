import type { Metadata } from "next";
import Link from "next/link";
import { expensePeriod, formatCzk, summarizeExpenses, expenseNet } from "@iremeslo/core";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { todayInPrague } from "@/lib/calendar";
import { CATEGORY_LABEL, EXPENSE_CATEGORIES } from "@/lib/expenses";
import { FileLink } from "./FileLink";

export const metadata: Metadata = { title: "Výdaje a účtenky" };

type Row = {
  id: string; supplier_name: string; supplier_ico: string | null; doc_number: string | null; issue_date: string; total: string; currency: string;
  category: string; description: string | null; file_path: string | null; vat_base: string | null; vat: string | null;
  vat_rows: { rate: number; base: number; vat: number }[] | null; buyer_ico: string | null; job_id: string | null; jobs: { number: string | null } | null;
};

const MONTHS = ["leden", "únor", "březen", "duben", "květen", "červen", "červenec", "srpen", "září", "říjen", "listopad", "prosinec"];
const plural = (n: number) => (n === 1 ? "doklad" : n >= 2 && n <= 4 ? "doklady" : "dokladů");

/** Archiv účtenek: období (měsíc / čtvrtletí / rok), kategorie, zakázka, hledání; náhledy, součty s DPH i bez. */
export default async function ExpensesPage({ searchParams }: PageProps<"/app/vydaje">) {
  const company = await requireStaff();
  const sp = await searchParams;
  const today = todayInPrague();
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  // starší odkazy ?rok=2026
  const period = expensePeriod(str("obdobi") || str("rok") || null, today);
  const category = CATEGORY_LABEL[str("kategorie")] ? str("kategorie") : "";
  const jobId = /^[0-9a-f-]{36}$/.test(str("zakazka")) ? str("zakazka") : "";
  const q = str("q").trim().slice(0, 60);

  const supabase = await createClient();
  let query = supabase
    .from("expenses")
    .select("id, supplier_name, supplier_ico, doc_number, issue_date, total, currency, category, description, file_path, vat_base, vat, vat_rows, buyer_ico, job_id, jobs(number)")
    .eq("company_id", company.id)
    .gte("issue_date", period.from).lte("issue_date", period.to);
  if (category) query = query.eq("category", category);
  if (jobId) query = query.eq("job_id", jobId);
  if (q) {
    const like = `%${q.replace(/[%_,()\\]/g, " ")}%`;
    query = query.or(`supplier_name.ilike.${like},doc_number.ilike.${like},description.ilike.${like},supplier_ico.ilike.${like}`);
  }
  const [{ data }, { data: jobs }] = await Promise.all([
    query.order("issue_date", { ascending: false }).order("created_at", { ascending: false }).limit(1000),
    supabase.from("jobs").select("id, number, title").eq("company_id", company.id).order("created_at", { ascending: false }).limit(200),
  ]);
  const rows = (data ?? []) as unknown as Row[];
  const sum = summarizeExpenses(rows);

  // Náhledy fotek: dočasné odkazy do soukromého úložiště (načtou se až při posunutí k nim)
  const imgPaths = rows.map((r) => r.file_path).filter((p): p is string => !!p && /\.(jpg|png|webp)$/.test(p));
  const thumbs = new Map<string, string>();
  if (imgPaths.length) {
    const { data: signed } = await supabase.storage.from("files").createSignedUrls(imgPaths, 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) thumbs.set(s.path, s.signedUrl);
  }

  // Výběr období: posledních 12 měsíců, čtvrtletí letos a loni, roky
  const y = Number(today.slice(0, 4)), mo = Number(today.slice(5, 7));
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(y, mo - 1 - i, 1));
    return { key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`, label: `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` };
  });
  const quarters = [y, y - 1].flatMap((yy) => [4, 3, 2, 1].filter((qq) => yy < y || qq <= Math.ceil(mo / 3)).map((qq) => ({ key: `${yy}-Q${qq}`, label: `${qq}. čtvrtletí ${yy}` })));
  const years = [y, y - 1, y - 2].map((yy) => ({ key: String(yy), label: `celý rok ${yy}` }));
  const known = [...months, ...quarters, ...years].some((o) => o.key === period.key);
  const filtered = !!(category || jobId || q);
  const exportHref = `/app/vydaje/souhrn?obdobi=${period.key}`;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[24px] font-extrabold">Výdaje a účtenky</h1>
          <p className="text-[14px] text-muted">Archiv účtenek a přijatých faktur. Vyfoťte účtenku nebo nahrajte PDF – údaje se přečtou samy.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/app/vydaje/hromadne" className="btn-ghost">Nahrát víc účtenek</Link>
          <Link href="/app/vydaje/novy" className="btn-primary">Přidat výdaj</Link>
        </div>
      </div>

      <form className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_1.2fr_auto] lg:items-end" role="search" aria-label="Filtr výdajů">
        <div>
          <label className="label" htmlFor="obdobi">Období</label>
          <select id="obdobi" name="obdobi" className="field" defaultValue={period.key}>
            {!known && <option value={period.key}>{period.label}</option>}
            <optgroup label="Měsíc">{months.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</optgroup>
            <optgroup label="Čtvrtletí">{quarters.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</optgroup>
            <optgroup label="Rok">{years.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</optgroup>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="kategorie">Kategorie</label>
          <select id="kategorie" name="kategorie" className="field" defaultValue={category}>
            <option value="">Všechny</option>
            {EXPENSE_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="zakazka">Zakázka</label>
          <select id="zakazka" name="zakazka" className="field" defaultValue={jobId}>
            <option value="">Všechny</option>
            {(jobs ?? []).map((j) => <option key={j.id} value={j.id}>{[j.number, j.title].filter(Boolean).join(" · ")}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="q">Hledat</label>
          <input id="q" name="q" className="field" defaultValue={q} placeholder="Dodavatel, číslo dokladu…" />
        </div>
        <button className="btn-dark">Zobrazit</button>
      </form>

      <section className="card space-y-3 p-4" aria-label="Souhrn">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[13px] text-muted">Výdaje – {period.label}{filtered ? " (filtr)" : ""}</p>
            <p className="num font-display text-[26px] font-extrabold">{formatCzk(sum.gross)}</p>
            <p className="text-[13px] text-muted">{rows.length} {plural(rows.length)} · bez DPH <span className="num">{formatCzk(sum.base)}</span> · DPH <span className="num">{formatCzk(sum.vat)}</span></p>
          </div>
          {rows.length > 0 && <Link href={exportHref} className="btn-ghost">Souhrn pro účetní</Link>}
        </div>
        {sum.byCategory.length > 0 && (
          <ul className="grid gap-1 text-[14px] sm:grid-cols-2 sm:gap-x-6" aria-label="Podle kategorií">
            {sum.byCategory.map((c) => <li key={c.category} className="flex justify-between gap-3"><span className="text-muted">{CATEGORY_LABEL[c.category] ?? c.category}</span><span className="num font-semibold">{formatCzk(c.gross)}</span></li>)}
          </ul>
        )}
        {sum.byRate.length > 0 && (
          <ul className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-2 text-[13px] text-muted" aria-label="DPH po sazbách">
            {sum.byRate.map((r) => <li key={r.rate} className="num">DPH {r.rate} %: základ {formatCzk(r.base)}, daň {formatCzk(r.vat)}</li>)}
            {sum.withoutBreakdown > 0 && <li className="num">bez rozpisu DPH: {formatCzk(sum.withoutBreakdown)}</li>}
          </ul>
        )}
      </section>

      {rows.length === 0 ? (
        <div className="card p-6 text-center">
          <p className="font-semibold">{filtered ? "Žádný výdaj neodpovídá filtru." : `Za ${period.label} zatím nemáte žádné výdaje.`}</p>
          <p className="mt-1 text-[14px] text-muted">Vyfoťte účtenku – přečteme z ní dodavatele, datum, částku i DPH.</p>
          <Link href="/app/vydaje/novy" className="btn-primary mt-4 inline-flex">Přidat výdaj</Link>
        </div>
      ) : (
        <ul className="card divide-y divide-line" aria-label="Účtenky">
          {rows.map((r) => {
            const n = expenseNet(r);
            const thumb = r.file_path ? thumbs.get(r.file_path) : undefined;
            const foreign = !!r.buyer_ico && !!company.ico && r.buyer_ico !== company.ico;
            return (
              <li key={r.id} className="flex items-center gap-3 px-3 py-3 sm:px-4">
                <Link href={`/app/vydaje/${r.id}`} className="shrink-0" aria-hidden="true" tabIndex={-1}>
                  {thumb
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={thumb} alt="" loading="lazy" className="size-12 rounded-lg object-cover ring-1 ring-line" />
                    : <span className="flex size-12 items-center justify-center rounded-lg bg-paper text-[20px] ring-1 ring-line">{r.file_path ? "📄" : "🧾"}</span>}
                </Link>
                <Link href={`/app/vydaje/${r.id}`} className="min-w-0 flex-1 hover:underline">
                  <span className="block truncate font-semibold">{r.supplier_name}</span>
                  <span className="block truncate text-[13px] text-muted">
                    {formatDate(r.issue_date)} · {CATEGORY_LABEL[r.category] ?? r.category}{r.jobs?.number ? ` · ${r.jobs.number}` : ""}{r.doc_number ? ` · č. ${r.doc_number}` : ""}{r.description ? ` · ${r.description}` : ""}
                  </span>
                  {foreign && <span className="mt-0.5 inline-block rounded bg-warn-soft px-1.5 text-[12px] font-semibold text-warn">na cizí IČO</span>}
                </Link>
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                  <span className="num font-semibold">{r.currency === "CZK" ? formatCzk(n.gross) : `${Number(r.total).toFixed(2).replace(".", ",")} ${r.currency}`}</span>
                  {r.currency === "CZK" && n.vat > 0 && <span className="num text-[12px] text-muted">bez DPH {formatCzk(n.base)}</span>}
                  {r.file_path && <FileLink id={r.id} />}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
