import { serveProfileImage } from "@/lib/profile-image";

/** Titulní fotka zveřejněného profilu: /firma/IČO/titulni. */
export async function GET(_req: Request, ctx: RouteContext<"/firma/[ico]/titulni">) {
  const { ico } = await ctx.params;
  if (!/^\d{8}$/.test(ico)) return new Response("Obrázek nenalezen", { status: 404 });
  return serveProfileImage(ico, "cover");
}
