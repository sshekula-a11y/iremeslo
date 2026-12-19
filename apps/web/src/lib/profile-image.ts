import { getPublicProfile, profileImageUrl } from "@/lib/profile";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

/**
 * Obrázek zveřejněného profilu na čitelné adrese (/firma/IČO/logo, /firma/IČO/foto/N).
 * Zobrazí se v prohlížeči (inline), ne ke stažení; mezipaměť CDN den, při výměně fotky mění adresu ?v=.
 */
export async function serveProfileImage(ico: string, pick: "logo" | "cover" | number): Promise<Response> {
  const notFound = () => new Response("Obrázek nenalezen", { status: 404, headers: { "cache-control": "public, max-age=300" } });
  const p = await getPublicProfile(ico).catch(() => null);
  if (!p) return notFound();
  const file = pick === "logo" ? p.logo : pick === "cover" ? p.cover : p.gallery[pick - 1];
  if (!file) return notFound();
  const r = await fetch(profileImageUrl(file), { cache: "no-store" });
  if (!r.ok || !r.body) return notFound();
  const type = r.headers.get("content-type") ?? "image/jpeg";
  if (!type.startsWith("image/")) return notFound();
  const name = `${ico}-${typeof pick === "number" ? `foto-${pick}` : pick === "cover" ? "titulni" : "logo"}.${EXT[type] ?? "jpg"}`;
  return new Response(r.body, {
    headers: {
      "content-type": type,
      "content-disposition": `inline; filename="${name}"`,
      "cache-control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
      "x-content-type-options": "nosniff",
    },
  });
}
