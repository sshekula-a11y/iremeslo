import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { catalogToCsv, type ImportRow } from "@/lib/catalog/admin";

/** GET /ssh/katalog/export?format=json|csv – celý katalog (i neaktivní) pro zálohu nebo úpravy v Excelu. */
export async function GET(req: Request) {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_catalog_export");
  if (error) return NextResponse.json({ error: "Export se nepodařil." }, { status: 500 });
  const rows = (data ?? []) as ImportRow[];
  const day = new Date().toISOString().slice(0, 10);
  if (new URL(req.url).searchParams.get("format") === "csv") {
    return new NextResponse(catalogToCsv(rows), { headers: {
      "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="katalog-${day}.csv"`, "cache-control": "no-store" } });
  }
  return new NextResponse(JSON.stringify(rows, null, 2), { headers: {
    "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="katalog-${day}.json"`, "cache-control": "no-store" } });
}
