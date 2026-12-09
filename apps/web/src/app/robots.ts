import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { directorySitemapIds } from "@/lib/directory";

// Počítá se při každém dotazu z databáze (adresář se mění importem dat; mezipaměť Next.js by držela stará IČO).
export const dynamic = "force-dynamic";

/** Vyhledávače: veřejný web ano, aplikace, administrace a odkazy z e-mailů ne. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const ids = await directorySitemapIds().catch(() => [] as string[]);
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/app", "/ssh", "/auth", "/overeni", "/podpis", "/nabidka", "/poptavky/sprava", "/poptavky/odeslano", "/registrace-firmy", "/api", "/dum", "/zavada", "/pozvanka", "/pozvanka-svj"],
    },
    sitemap: [`${SITE_URL}/sitemap.xml`, ...ids.map((id) => `${SITE_URL}/firma/sitemap/${id}.xml`)],
    host: SITE_URL,
  };
}
