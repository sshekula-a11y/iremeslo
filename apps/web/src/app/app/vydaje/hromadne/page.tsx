import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/data";
import { todayInPrague } from "@/lib/calendar";
import { formContext } from "../load";
import { BatchUpload } from "./BatchUpload";

export const metadata: Metadata = { title: "Nahrát víc účtenek" };

export default async function BatchExpensesPage({ searchParams }: PageProps<"/app/vydaje/hromadne">) {
  const company = await requireStaff();
  const ctx = await formContext(company.id);
  const z = (await searchParams).zakazka;
  const jobId = typeof z === "string" && ctx.jobs.some((j) => j.id === z) ? z : "";
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <Link href="/app/vydaje" className="text-[14px] text-muted hover:text-ink">← Výdaje</Link>
        <h1 className="font-display text-[24px] font-extrabold">Nahrát víc účtenek</h1>
      </div>
      <BatchUpload companyId={company.id} jobs={ctx.jobs} ai={ctx.ai} today={todayInPrague()} ownIco={company.ico ?? null} jobId={jobId} />
    </div>
  );
}
