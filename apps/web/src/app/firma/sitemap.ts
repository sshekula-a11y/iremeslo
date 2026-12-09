import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { directoryIcos, directorySitemapIds } from "@/lib/directory";

// Počítá se při každém dotazu z databáze (adresář se mění importem dat; mezipaměť Next.js by držela stará IČO).
export const dynamic = "force-dynamic";

export async function generateSitemaps() {
  return (await directorySitemapIds()).map((id) => ({ id }));
}

export default async function sitemap(props: { id: Promise<string> }): Promise<MetadataRoute.Sitemap> {
  const icos = await directoryIcos(await props.id);
  return icos.map((ico) => ({ url: `${SITE_URL}/firma/${ico}`, changeFrequency: "monthly" as const, priority: 0.4 }));
}
