import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/data";
import { aiErrorMessage, AiError, reserveAi } from "@/lib/ai/claude";
import { businessContext, streamAnswer, validateTurns } from "@/lib/ai/chat";

export const maxDuration = 120;

/**
 * Dotaz na AI účetní. Vstup: { messages: [{ role, content }, …] } (historie z prohlížeče, končí dotazem).
 * Výstup: proud řádků JSON – {"t":"text","v":"…"} průběžně, na konci {"t":"done","used":n,"limit":m}
 * nebo {"t":"error","v":"zpráva"}. Chyby před začátkem odpovědi vrací JSON { error } se stavem 4xx/5xx.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return NextResponse.json({ error: "Nejste přihlášeni." }, { status: 401 });
  const company = await requireStaff();

  let body: unknown;
  try { body = await req.json(); } catch { body = null; }
  const turns = validateTurns((body as { messages?: unknown } | null)?.messages);
  if (!turns) return NextResponse.json({ error: "Dotaz je prázdný nebo příliš dlouhý (nejvýš 2 000 znaků)." }, { status: 400 });

  let finish: Awaited<ReturnType<typeof reserveAi>>;
  try {
    finish = await reserveAi(company.id, "chat");
  } catch (e) {
    const msg = aiErrorMessage(e) ?? "AI teď nejde použít.";
    return NextResponse.json({ error: msg }, { status: e instanceof AiError && msg.includes("limit") ? 429 : 503 });
  }

  let context: string;
  try {
    context = await businessContext(company);
  } catch {
    await finish(false);
    return NextResponse.json({ error: "Nepodařilo se načíst údaje firmy. Zkuste to znovu." }, { status: 500 });
  }

  const enc = new TextEncoder();
  const line = (o: object) => enc.encode(JSON.stringify(o) + "\n");
  const stream = streamAnswer(context, turns);
  req.signal.addEventListener("abort", () => stream.abort());

  const body$ = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      let done = false;
      try {
        for await (const ev of stream) {
          if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") ctrl.enqueue(line({ t: "text", v: ev.delta.text }));
        }
        const msg = await stream.finalMessage();
        if (msg.stop_reason === "refusal") {
          await finish(false);
          ctrl.enqueue(line({ t: "error", v: "Na tuto otázku AI účetní neodpoví. Zkuste ji položit jinak." }));
        } else {
          await finish(true, msg.usage, msg.model);
          done = true;
          const { data: q } = await supabase.rpc("ai_quota", { p_company: company.id });
          const quota = (q ?? {}) as { chat_used?: number; chat_limit?: number };
          ctrl.enqueue(line({ t: "done", cut: msg.stop_reason === "max_tokens", used: quota.chat_used ?? null, limit: quota.chat_limit ?? null }));
        }
      } catch (e) {
        if (!done) await finish(false).catch(() => {});
        if (!req.signal.aborted) ctrl.enqueue(line({ t: "error", v: aiErrorMessage(e) ?? "Odpověď se nepodařilo dokončit. Zkuste to znovu." }));
      } finally {
        try { ctrl.close(); } catch { /* prohlížeč už odešel */ }
      }
    },
  });
  return new Response(body$, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
