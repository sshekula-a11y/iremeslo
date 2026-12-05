import { NextResponse } from "next/server";
import { classify } from "@/lib/catalog/server";

/** POST /api/categories/classify { text } – návrh oboru z textu poptávky s mírou jistoty (0–1). */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null) as { text?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text : "";
  if (text.trim().length < 3) return NextResponse.json([]);
  return NextResponse.json(await classify(text));
}
