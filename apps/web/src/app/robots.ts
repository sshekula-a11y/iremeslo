import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Počítá se při každém dotazu z databáze (adresář se mění importem dat; mezipaměť Next.js by držela stará IČO).
export const dynamic = "force-dynamic";

/** Vyhledávače: veřejný web ano, aplikace, administrace a odkazy z e-mailů ne. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/app", "/ssh", "/auth", "/overeni", "/podpis", "/nabidka", "/poptavky/sprava", "/poptavky/odeslano", "/registrace-firmy", "/api", "/dum", "/zavada", "/pozvanka", "/pozvanka-svj"],
    },
    sitemap: [`${SITE_URL}/sitemap.xml`, `${SITE_URL}/sitemap-firmy.xml`], // mapy firem po okresech jsou v souhrnném souboru
    host: SITE_URL,
  };
}
