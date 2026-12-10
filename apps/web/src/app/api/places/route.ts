import { NextResponse, type NextRequest } from "next/server";
import { placeSuggest } from "@/lib/places";

/** GET /api/places?q=brn – našeptávač obcí (bez diakritiky) pro hledání „služba + místo“. */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return NextResponse.json([]);
  return NextResponse.json(await placeSuggest(q, 8), { headers: { "cache-control": "public, max-age=300, s-maxage=3600" } });
}
