import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { AuditList, type AuditEntry } from "../AuditList";

export const metadata: Metadata = { title: { absolute: "Historie katalogu · Administrace iRemeslo" } };

export default async function CatalogAudit() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_catalog_audit", { p_limit: 300 });
  if (error) throw new Error("Historii se nepodařilo načíst.");
  return (
    <div className="space-y-4">
      <Link href="/ssh/katalog" className="text-[14px] text-muted hover:text-ink">← Katalog</Link>
      <h1 className="font-display text-[26px] font-extrabold">Historie změn katalogu</h1>
      <div className="card p-4"><AuditList entries={(data ?? []) as AuditEntry[]} /></div>
    </div>
  );
}
