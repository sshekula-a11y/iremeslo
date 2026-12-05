import { NextResponse } from "next/server";
import { catalogNode, catalogTree, categoryForm } from "@/lib/catalog/server";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const cache = { "cache-control": "public, max-age=300, s-maxage=300" };

/**
 * GET /api/categories/:id/children – přímé podkategorie
 * GET /api/categories/:id/form      – pole poptávkového formuláře (zděděná + vlastní)
 * GET /api/categories/:cesta        – detail podle cesty (např. auto-moto/automaticke-prevodovky); stará cesta → 301
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/categories/[...key]">) {
  const { key } = await ctx.params;
  if (key.length === 2 && ID.test(key[0]!) && key[1] === "children") {
    return NextResponse.json((await catalogTree()).filter((n) => n.parent_id === key[0]), { headers: cache });
  }
  if (key.length === 2 && ID.test(key[0]!) && key[1] === "form") {
    return NextResponse.json(await categoryForm(key[0]!), { headers: cache });
  }
  const node = await catalogNode(key.join("/"));
  if (!node) return NextResponse.json({ error: "Kategorie neexistuje." }, { status: 404 });
  if ("redirect" in node) return NextResponse.redirect(new URL(`/api/categories/${node.redirect}`, _req.url), 301);
  return NextResponse.json(node, { headers: cache });
}
