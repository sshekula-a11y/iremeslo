import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { lookupSvjAtAddress, suggestAddresses } from "@/lib/ruian";

/**
 * Adresy z RÚIAN pro formuláře (jen pro přihlášené, aby se služba nedala zneužít).
 * `?q=Údolní 5 Br` → našeptání adres; `?svj=<celá adresa>` → rozpad adresy + SVJ se sídlem v domě (ARES).
 */
export async function GET(req: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return NextResponse.json({ error: "Nejste přihlášeni." }, { status: 401 });

  const params = new URL(req.url).searchParams;
  const svj = params.get("svj");
  if (svj !== null) {
    const r = await lookupSvjAtAddress(svj);
    if (r.ok) return NextResponse.json(r, { headers: { "cache-control": "private, max-age=3600" } });
    if (r.reason === "not_found") return NextResponse.json({ error: "Adresu jsme v registru nenašli. Vyberte ji z nabídky nebo ji vyplňte ručně." }, { status: 404 });
    return NextResponse.json({ error: "Registr adres teď neodpovídá. Údaje vyplňte ručně." }, { status: 502 });
  }

  const r = await suggestAddresses(params.get("q") ?? "");
  if (!r.ok) return NextResponse.json({ error: "Registr adres teď neodpovídá." }, { status: 502 });
  return NextResponse.json(r.items, { headers: { "cache-control": "private, max-age=600" } });
}
