import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { directorySitemapCount } from "@/lib/directory";

// Počítá se při každém dotazu z databáze (adresář se mění importem dat; mezipaměť Next.js by držela stará IČO).
export const dynamic = "force-dynamic";

/** Vyhledávače: veřejný web ano, aplikace, administrace a odkazy z e-mailů ne. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const n = await directorySitemapCount().catch(() => 1);
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/app", "/ssh", "/auth", "/overeni", "/podpis", "/nabidka", "/poptavky/sprava", "/poptavky/odeslano", "/registrace-firmy", "/api", "/dum", "/zavada", "/pozvanka", "/pozvanka-svj"],
    },
    sitemap: [`${SITE_URL}/sitemap.xml`, ...Array.from({ length: n }, (_, i) => `${SITE_URL}/firma/sitemap/${i}.xml`)],
    host: SITE_URL,
  };
}
