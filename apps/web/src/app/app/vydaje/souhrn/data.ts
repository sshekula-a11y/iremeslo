import "server-only";
import { expenseNet, expensePeriod, summarizeExpenses } from "@iremeslo/core";
import { createClient } from "@/lib/supabase/server";
import { CATEGORY_LABEL, PAID_METHODS } from "@/lib/expenses";

const PAID = Object.fromEntries(PAID_METHODS) as Record<string, string>;

export interface ExportRow {
  id: string;
  date: string;
  number: string;
  kind: string;
  supplier: string;
  supplierIco: string;
  buyer: string;
  category: string;
  paid: string;
  job: string;
  description: string;
  currency: string;
  /** haléře */
  base: number; vat: number; gross: number;
  rates: string;
  /** cesta v úložišti a název souboru v ZIPu */
  file: { path: string; name: string } | null;
}

/** Bezpečný název souboru: bez diakritiky a zvláštních znaků. */
const safe = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9.-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "doklad";

/** Výdaje za období pro souhrn účetní: řádky, součty a názvy souborů účtenek. */
export async function expenseExportData(companyId: string, periodKey: string | null, today: string) {
  const period = expensePeriod(periodKey, today);
  const supabase = await createClient();
  const { data } = await supabase
    .from("expenses")
    .select("id, kind, supplier_name, supplier_ico, doc_number, issue_date, total, currency, category, description, paid_method, file_path, vat_base, vat, vat_rows, buyer_name, buyer_ico, jobs(number, title)")
    .eq("company_id", companyId)
    .gte("issue_date", period.from).lte("issue_date", period.to)
    .order("issue_date").order("created_at")
    .limit(2000);
  type Db = {
    id: string; kind: string; supplier_name: string; supplier_ico: string | null; doc_number: string | null; issue_date: string; total: string;
    currency: string; category: string; description: string | null; paid_method: string; file_path: string | null; vat_base: string | null;
    vat: string | null; vat_rows: { rate: number; base: number; vat: number }[] | null; buyer_name: string | null; buyer_ico: string | null;
    jobs: { number: string | null; title: string | null } | null;
  };
  const list = (data ?? []) as unknown as Db[];
  const used = new Set<string>();
  const rows: ExportRow[] = list.map((r) => {
    const n = expenseNet(r);
    let file: ExportRow["file"] = null;
    if (r.file_path) {
      const ext = r.file_path.split(".").pop() ?? "jpg";
      let name = `${r.issue_date}_${safe(r.supplier_name)}${r.doc_number ? `_${safe(r.doc_number)}` : ""}`;
      for (let i = 2; used.has(name); i++) name = `${r.issue_date}_${safe(r.supplier_name)}_${i}`;
      used.add(name);
      file = { path: r.file_path, name: `${name}.${ext}` };
    }
    return {
      id: r.id, date: r.issue_date, number: r.doc_number ?? "", kind: r.kind === "invoice" ? "Přijatá faktura" : "Účtenka",
      supplier: r.supplier_name, supplierIco: r.supplier_ico ?? "",
      buyer: [r.buyer_name, r.buyer_ico ? `IČO ${r.buyer_ico}` : ""].filter(Boolean).join(", "),
      category: CATEGORY_LABEL[r.category] ?? r.category, paid: PAID[r.paid_method] ?? r.paid_method,
      job: [r.jobs?.number, r.jobs?.title].filter(Boolean).join(" · "), description: r.description ?? "", currency: r.currency,
      base: n.base, vat: n.vat, gross: n.gross,
      rates: n.rows.map((x) => `${x.rate} %`).join(", "),
      file,
    };
  });
  return { period, rows, summary: summarizeExpenses(list) };
}
