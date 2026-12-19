import { serveProfileImage } from "@/lib/profile-image";

/** Fotka z galerie zveřejněného profilu: /firma/IČO/foto/1 … 12. */
export async function GET(_req: Request, ctx: RouteContext<"/firma/[ico]/foto/[n]">) {
  const { ico, n } = await ctx.params;
  const i = Number(n);
  if (!/^\d{8}$/.test(ico) || !Number.isInteger(i) || i < 1 || i > 50) return new Response("Obrázek nenalezen", { status: 404 });
  return serveProfileImage(ico, i);
}
