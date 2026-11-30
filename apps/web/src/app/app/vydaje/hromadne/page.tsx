import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/data";
import { todayInPrague } from "@/lib/calendar";
import { formContext } from "../load";
import { BatchUpload } from "./BatchUpload";

export const metadata: Metadata = { title: "Nahrát víc účtenek" };

export default async function BatchExpensesPage() {
  const company = await requireStaff();
  const ctx = await formContext(company.id);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <Link href="/app/vydaje" className="text-[14px] text-muted hover:text-ink">← Výdaje</Link>
        <h1 className="font-display text-[24px] font-extrabold">Nahrát víc účtenek</h1>
      </div>
      <BatchUpload companyId={company.id} jobs={ctx.jobs} ai={ctx.ai} today={todayInPrague()} ownIco={company.ico ?? null} />
    </div>
  );
}
