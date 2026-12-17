import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";
import { SITE_URL } from "@/lib/site";
import { LANDINGS } from "@/lib/landings";
import { inquiryHref, inquiryListHref, type InquiryList } from "@/lib/inquiries";
import { catalogSitemap } from "@/lib/catalog/server";
import { catalogHref } from "@/lib/catalog";
import { OKRESY } from "@/lib/directory";
import { listPublicProfiles } from "@/lib/profile";

// Mapa webu se obnovuje každou hodinu (nové poptávky), ne při každém dotazu robota.
export const revalidate = 3600;

/** Veřejné stránky a aktivní skutečné poptávky (ukázky ne – mají noindex). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/poptavky`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${SITE_URL}/poptavky/nova`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/pro-remeslniky`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/firmy`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/svj`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/funkce`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/o-nas`, changeFrequency: "yearly", priority: 0.4 },
    { url: `${SITE_URL}/caste-otazky`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/cenik`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/pridat-firmu`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/jak-to-funguje`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/overit-ico`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/adresar`, changeFrequency: "monthly", priority: 0.6 },
    ...OKRESY.map((o) => ({ url: `${SITE_URL}/adresar/${o.slug}`, changeFrequency: "weekly" as const, priority: 0.5 })),
    { url: `${SITE_URL}/kontakt`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/bezpecnost-dat`, changeFrequency: "yearly", priority: 0.4 },
    { url: `${SITE_URL}/obchodni-podminky`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/ochrana-osobnich-udaju`, changeFrequency: "yearly", priority: 0.2 },
    ...LANDINGS.map((l) => ({ url: `${SITE_URL}/${l.slug}`, changeFrequency: "monthly" as const, priority: 0.7 })),
  ];

  try {
    const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
    const items: MetadataRoute.Sitemap = [];
    const lists = new Map<string, string>();
    for (let offset = 0; offset < 1000; offset += 50) {
      const { data, error } = await db.rpc("list_inquiries", { p_limit: 50, p_offset: offset });
      if (error || !data) break;
      const list = data as InquiryList;
      for (const q of list.items) {
        items.push({ url: `${SITE_URL}${inquiryHref(q)}`, lastModified: q.created_at, changeFrequency: "weekly", priority: 0.6 });
        // čitelné stránky oboru / kraje / oboru v kraji – jen ty, kde je aspoň jedna skutečná poptávka
        for (const h of [inquiryListHref(q.category, null), ...(q.region ? [inquiryListHref(null, q.region), inquiryListHref(q.category, q.region)] : [])]) {
          const prev = lists.get(h);
          if (!prev || q.created_at > prev) lists.set(h, q.created_at);
        }
      }
      if (list.items.length < 50) break;
    }
    // katalog oborů: jen stránky s obsahem (tenké mají noindex)
    const catalog = (await catalogSitemap()).map((c) => ({
      url: `${SITE_URL}${catalogHref(c.path)}`, lastModified: c.updated_at, changeFrequency: "weekly" as const, priority: c.level === 1 ? 0.8 : 0.6,
    }));
    // zveřejněné profily registrovaných firem (adresář z registrů má vlastní sitemap-firmy.xml)
    const profiles = (await listPublicProfiles()).map((f) => ({
      url: `${SITE_URL}/firma/${f.ico}`, lastModified: f.updated_at, changeFrequency: "weekly" as const, priority: 0.6,
    }));
    const listPages = [...lists].map(([h, at]) => ({ url: `${SITE_URL}${h}`, lastModified: at, changeFrequency: "daily" as const, priority: 0.7 }));
    return [...pages,
      { url: `${SITE_URL}/obory`, changeFrequency: "weekly", priority: 0.8 }, ...catalog, ...listPages, ...items, ...profiles];
  } catch {
    return pages;
  }
}
