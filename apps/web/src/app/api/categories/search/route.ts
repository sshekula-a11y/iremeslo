import { NextResponse, type NextRequest } from "next/server";
import { catalogSearch } from "@/lib/catalog/server";

/** GET /api/categories/search?q=…&limit=10 – našeptávač: názvy, synonyma, klíčová slova, bez diakritiky a s překlepy. */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  const limit = Math.min(Math.max(Number(req.nextUrl.searchParams.get("limit")) || 10, 1), 30);
  if (q.length < 2) return NextResponse.json([]);
  return NextResponse.json(await catalogSearch(q, limit), { headers: { "cache-control": "public, max-age=60, s-maxage=300" } });
}
