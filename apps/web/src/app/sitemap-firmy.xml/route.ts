import { SITE_URL } from "@/lib/site";
import { directorySitemapIds } from "@/lib/directory";

// Souhrnný soubor map adresáře firem (sitemap index): v Search Console stačí odeslat tuto jednu adresu,
// Google z ní najde mapy všech okresů (/firma/sitemap/<okres>-<část>.xml).
export const dynamic = "force-dynamic";

export async function GET() {
  const ids = await directorySitemapIds();
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
    + ids.map((id) => `<sitemap><loc>${SITE_URL}/firma/sitemap/${id}.xml</loc></sitemap>`).join("\n")
    + `\n</sitemapindex>\n`;
  return new Response(body, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
