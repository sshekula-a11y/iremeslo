import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { todayInPrague } from "@/lib/calendar";
import { ExpenseForm } from "../ExpenseForm";
import { formContext } from "../load";
import { FileLink } from "../FileLink";
import type { ExpenseFields } from "../actions";

export const metadata: Metadata = { title: "Výdaj" };

const t = (n: string | number | null) => (n == null ? "" : Number(n).toFixed(2).replace(".", ","));

export default async function ExpensePage({ params }: PageProps<"/app/vydaje/[id]">) {
  const { id } = await params;
  const company = await requireStaff();
  const supabase = await createClient();
  const { data: e } = await supabase.from("expenses").select("*").eq("company_id", company.id).eq("id", id).maybeSingle();
  if (!e) notFound();
  const ctx = await formContext(company.id);
  // Náhled účtenky (fotka) – dočasný odkaz do soukromého úložiště
  const isImage = !!e.file_path && /\.(jpg|png|webp)$/.test(e.file_path);
  const { data: signed } = isImage ? await supabase.storage.from("files").createSignedUrl(e.file_path, 3600) : { data: null };
  const initial: ExpenseFields = {
    kind: e.kind, supplierName: e.supplier_name, supplierIco: e.supplier_ico ?? "", docNumber: e.doc_number ?? "", issueDate: e.issue_date,
    total: t(e.total), vatBase: t(e.vat_base), vat: t(e.vat), currency: e.currency, category: e.category, description: e.description ?? "",
    paidMethod: e.paid_method, jobId: e.job_id ?? "",
    buyerName: e.buyer_name ?? "", buyerIco: e.buyer_ico ?? "",
    vatRows: ((e.vat_rows ?? []) as { rate: number; base: number; vat: number }[]).map((r) => ({ rate: String(r.rate), base: t(r.base), vat: t(r.vat) })),
  };
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <Link href="/app/vydaje" className="text-[14px] text-muted hover:text-ink">← Výdaje</Link>
        <h1 className="font-display text-[24px] font-extrabold">Výdaj – {e.supplier_name}</h1>
      </div>
      {signed?.signedUrl && (
        <a href={signed.signedUrl} target="_blank" rel="noopener" className="card block overflow-hidden p-2" aria-label="Účtenka – otevřít ve velkém">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={signed.signedUrl} alt="Účtenka" className="mx-auto max-h-[28rem] w-auto rounded-lg" />
        </a>
      )}
      {e.file_path && !isImage && <p className="card flex items-center justify-between gap-3 p-3 text-[14px]"><span>📄 Doklad v PDF</span><FileLink id={e.id} /></p>}
      <ExpenseForm companyId={company.id} expenseId={e.id} initial={initial} hasFile={!!e.file_path} jobs={ctx.jobs} ai={ctx.ai} today={todayInPrague()} vatPayer={company.vatPayer} ownIco={company.ico ?? null} />
    </div>
  );
}
