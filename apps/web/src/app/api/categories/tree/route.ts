import { NextResponse } from "next/server";
import { catalogTree } from "@/lib/catalog/server";
import type { TreeNode } from "@/lib/catalog";

type Nested = TreeNode & { children: Nested[] };

/** GET /api/categories/tree – katalog jako vnořený strom (libovolná hloubka). */
export async function GET() {
  const flat = await catalogTree();
  const byId = new Map<string, Nested>(flat.map((n) => [n.id, { ...n, children: [] }]));
  const roots: Nested[] = [];
  for (const n of byId.values()) (n.parent_id ? byId.get(n.parent_id)?.children : roots)?.push(n);
  return NextResponse.json(roots, { headers: { "cache-control": "public, max-age=300, s-maxage=300" } });
}
