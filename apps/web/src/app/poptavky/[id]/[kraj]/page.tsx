import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { categoryFromSlug, regionFromSlug } from "@/lib/inquiries";
import { InquiryListView, listMetadata } from "../../list-view";

/** /poptavky/<obor>/<kraj> a /poptavky/kraj/<kraj> – čitelné stránky poptávek oboru v kraji a celého kraje. */
function resolve(first: string, second: string): { category: string | null; region: string } | null {
  const region = regionFromSlug(second);
  if (!region) return null;
  if (first === "kraj") return { category: null, region };
  const category = categoryFromSlug(first);
  return category ? { category, region } : null;
}

export async function generateMetadata({ params, searchParams }: PageProps<"/poptavky/[id]/[kraj]">): Promise<Metadata> {
  const { id, kraj } = await params;
  const r = resolve(id, kraj);
  if (!r) return { title: "Stránka nenalezena" };
  return listMetadata(r.category, r.region, await searchParams);
}

export default async function InquiriesByRegionPage({ params, searchParams }: PageProps<"/poptavky/[id]/[kraj]">) {
  const { id, kraj } = await params;
  const r = resolve(id, kraj);
  if (!r) notFound();
  return <InquiryListView sp={await searchParams} fixed={r} />;
}
