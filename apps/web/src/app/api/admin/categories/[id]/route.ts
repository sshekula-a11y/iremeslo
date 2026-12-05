import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { categoryInput } from "@/lib/catalog/admin";

const ID = /^[0-9a-f-]{36}$/;

/** PATCH /api/admin/categories/:id – úprava (název, slug, rodič = přesun, popis, SEO, aktivní…). */
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/categories/[id]">) {
  const { id } = await ctx.params;
  if (!ID.test(id)) return NextResponse.json({ error: "Neplatné ID." }, { status: 400 });
  const parsed = categoryInput(await req.json().catch(() => null), false);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const supabase = await createClient();
  const { data, error } = await supabase.from("categories").update(parsed.value).eq("id", id).select("id, path").maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!data) return NextResponse.json({ error: "Kategorie neexistuje nebo nemáte oprávnění." }, { status: 404 });
  return NextResponse.json(data);
}

/** DELETE /api/admin/categories/:id – jen bez podkategorií, dodavatelů a poptávek (jinak deaktivovat). */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/admin/categories/[id]">) {
  const { id } = await ctx.params;
  if (!ID.test(id)) return NextResponse.json({ error: "Neplatné ID." }, { status: 400 });
  const supabase = await createClient();
  const { data, error } = await supabase.from("categories").delete().eq("id", id).select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 409 });
  if (!data?.length) return NextResponse.json({ error: "Kategorie neexistuje nebo nemáte oprávnění." }, { status: 404 });
  return new NextResponse(null, { status: 204 });
}
