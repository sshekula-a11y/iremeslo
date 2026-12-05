import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Příloha SVJ: ověří členství (RLS) a přesměruje na krátkodobý podepsaný odkaz. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Nenalezeno", { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase.from("svj_files").select("path, name").eq("id", id).maybeSingle();
  if (!data) return new NextResponse("Nenalezeno", { status: 404 });
  const { data: s } = await supabase.storage.from("svj-files").createSignedUrl(data.path, 300, { download: data.name });
  if (!s?.signedUrl) return new NextResponse("Nenalezeno", { status: 404 });
  return NextResponse.redirect(s.signedUrl, { headers: { "cache-control": "no-store" } });
}
