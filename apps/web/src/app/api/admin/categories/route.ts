import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { categoryInput } from "@/lib/catalog/admin";

/** POST /api/admin/categories – nová kategorie (jen provozovatel; hlídá i RLS v databázi). */
export async function POST(req: Request) {
  const parsed = categoryInput(await req.json().catch(() => null), true);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const supabase = await createClient();
  const { data, error } = await supabase.from("categories").insert(parsed.value).select("id, path").single();
  if (error) return NextResponse.json({ error: error.message }, { status: error.code === "42501" ? 403 : 400 });
  return NextResponse.json(data, { status: 201 });
}
