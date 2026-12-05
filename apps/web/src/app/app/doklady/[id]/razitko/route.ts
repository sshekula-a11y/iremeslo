import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Stažení časového razítka RFC 3161 k podpisu (token v DER). Ověření kdokoli:
 * openssl ts -verify -token_in -in razitko.tst -digest <otisk podpisu> -CAfile <certifikáty autority>
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireStaff();
  const side = new URL(req.url).searchParams.get("strana");
  if (!UUID.test(id) || (side !== "supplier" && side !== "customer")) return new Response("Nenalezeno", { status: 404 });
  const supabase = await createClient();
  const { data: sig } = await supabase.from("document_signatures").select("id, signature_hash, documents(number)").eq("document_id", id).eq("side", side).maybeSingle();
  if (!sig) return new Response("Nenalezeno", { status: 404 });
  const { data: ts } = await supabase.from("signature_timestamps").select("token").eq("signature_id", sig.id).maybeSingle();
  if (!ts) return new Response("Razítko zatím není", { status: 404 });
  const number = String((sig.documents as { number?: string } | null)?.number ?? "doklad").replace(/[^0-9A-Za-z-]/g, "-");
  return new Response(Buffer.from(ts.token, "base64"), {
    headers: {
      "content-type": "application/timestamp-reply",
      "content-disposition": `attachment; filename="razitko-${number}-${side === "supplier" ? "dodavatel" : "odberatel"}.tst"`,
      "x-signature-sha256": sig.signature_hash,
      "cache-control": "private, no-store",
    },
  });
}
