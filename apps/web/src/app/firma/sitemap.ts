import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { directoryIcos } from "@/lib/directory";

// Mapa adresáře řemeslníků (po 50 000 adresách), obnovuje se jednou denně.
export const revalidate = 86400;

export async function generateSitemaps() {
  return [{ id: 0 }];
}

export default async function sitemap(props: { id: Promise<string> }): Promise<MetadataRoute.Sitemap> {
  const id = Number(await props.id) || 0;
  const icos = await directoryIcos(id);
  return icos.map((ico) => ({ url: `${SITE_URL}/firma/${ico}`, changeFrequency: "monthly" as const, priority: 0.4 }));
}
