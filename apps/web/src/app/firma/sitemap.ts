import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { directoryIcos, directorySitemapCount } from "@/lib/directory";

// Počítá se při každém dotazu z databáze (adresář se mění importem dat; mezipaměť Next.js by držela stará IČO).
export const dynamic = "force-dynamic";

export async function generateSitemaps() {
  const n = await directorySitemapCount();
  return Array.from({ length: n }, (_, id) => ({ id }));
}

export default async function sitemap(props: { id: Promise<string> }): Promise<MetadataRoute.Sitemap> {
  const id = Number(await props.id) || 0;
  const icos = await directoryIcos(id);
  return icos.map((ico) => ({ url: `${SITE_URL}/firma/${ico}`, changeFrequency: "monthly" as const, priority: 0.4 }));
}
