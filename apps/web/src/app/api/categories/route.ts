import { NextResponse } from "next/server";
import { catalogTree } from "@/lib/catalog/server";

/** GET /api/categories – celý veřejný katalog jako plochý seznam (parent_id, path, level, type…). */
export async function GET() {
  return NextResponse.json(await catalogTree(), { headers: { "cache-control": "public, max-age=300, s-maxage=300" } });
}
