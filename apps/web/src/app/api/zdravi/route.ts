import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

/**
 * GET /api/zdravi – kontrola, že databáze odpovídá.
 * Volá ji denně plánovač Vercelu (vercel.json): skutečný dotaz přes API Supabase
 * drží projekt aktivní (bezplatný plán uspí projekt po týdnu bez dotazů zvenku).
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  const { error } = await db.from("categories").select("id", { head: true, count: "exact" }).limit(1);
  const headers = { "cache-control": "no-store" };
  if (error) return NextResponse.json({ ok: false }, { status: 503, headers });
  return NextResponse.json({ ok: true, cas: new Date().toISOString() }, { headers });
}
