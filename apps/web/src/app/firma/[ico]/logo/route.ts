import { serveProfileImage } from "@/lib/profile-image";

/** Logo zveřejněného profilu: /firma/IČO/logo. */
export async function GET(_req: Request, ctx: RouteContext<"/firma/[ico]/logo">) {
  const { ico } = await ctx.params;
  if (!/^\d{8}$/.test(ico)) return new Response("Obrázek nenalezen", { status: 404 });
  return serveProfileImage(ico, "logo");
}
