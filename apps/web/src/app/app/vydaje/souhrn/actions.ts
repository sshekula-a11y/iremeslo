"use server";

import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { todayInPrague } from "@/lib/calendar";
import { expenseExportData } from "./data";

/** Data pro stažení (Excel, PDF, ZIP): řádky, součty a dočasné odkazy na soubory účtenek (10 minut). */
export async function expenseExport(periodKey: string) {
  const company = await requireStaff();
  const d = await expenseExportData(company.id, periodKey, todayInPrague());
  const paths = d.rows.map((r) => r.file?.path).filter((p): p is string => !!p).slice(0, 500);
  const urls: Record<string, string> = {};
  if (paths.length) {
    const supabase = await createClient();
    const { data } = await supabase.storage.from("files").createSignedUrls(paths, 600);
    for (const s of data ?? []) if (s.path && s.signedUrl) urls[s.path] = s.signedUrl;
  }
  return {
    company: { name: company.name, ico: company.ico ?? "", vatPayer: company.vatPayer },
    period: d.period, rows: d.rows, summary: d.summary, urls, tooMany: paths.length < d.rows.filter((r) => r.file).length,
  };
}
export type ExpenseExport = Awaited<ReturnType<typeof expenseExport>>;
