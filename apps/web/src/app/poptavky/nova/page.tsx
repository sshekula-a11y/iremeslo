import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { todayInPrague } from "@/lib/calendar";
import { InquiryForm } from "./InquiryForm";
import { CATEGORY_LABEL, REGION_LABEL, regionFromZip } from "@/lib/inquiries";
import { catalogNode, categoryByPath, categoryForLegacy } from "@/lib/catalog/server";

export const metadata: Metadata = {
  alternates: { canonical: "/poptavky/nova" },
  title: "Zadat poptávku zdarma",
  description: "Zadejte poptávku řemeslných prací zdarma a bez registrace. Ozvou se vám řemeslníci z iRemeslo.cz.",
};

export default async function NewInquiryPage({ searchParams }: PageProps<"/poptavky/nova">) {
  const { obor, sluzba, obec, psc, kraj } = await searchParams;
  // ?sluzba=auto-moto/automaticke-prevodovky předvybere službu z katalogu, ?obor=malovani (starší odkazy) nejbližší obor
  const c = typeof sluzba === "string" ? await categoryByPath(sluzba)
    : typeof obor === "string" && CATEGORY_LABEL[obor] ? await categoryForLegacy(obor) : null;
  const node = c ? await catalogNode(c.path) : null;
  const initialPick = c ? { id: c.id, name: c.name, path: c.path,
    breadcrumb: node && !("redirect" in node) ? node.breadcrumbs.map((b) => b.name).join(" › ") : c.name } : null;
  // ?obec=Brno&psc=602 00&kraj=jihomoravsky – místo z hledání „služba + místo“
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const zip = str(psc, 6);
  const initialPlace = obec || psc || kraj ? {
    city: str(obec, 60), zip: /^\d{3} ?\d{2}$/.test(zip) ? zip : "",
    region: typeof kraj === "string" && REGION_LABEL[kraj] ? kraj : (zip && regionFromZip(zip)) || "",
  } : null;
  return (
    <main>
      <SiteHeader current="poptavky" />
      <div className="mx-auto max-w-2xl space-y-5 px-5 py-8">
        <Link href="/poptavky" className="text-[14px] text-muted hover:text-ink">← Poptávky</Link>
        <div>
          <h1 className="font-display text-[28px] font-extrabold leading-tight sm:text-[34px]">Zadat poptávku</h1>
          <p className="mt-1 text-[16px] text-muted">Zdarma a bez registrace. Napište, co potřebujete, a kolik zhruba chcete zaplatit – po potvrzení e-mailem ji hned pošleme firmám a řemeslníkům, kteří se na danou službu specializují ve vašem kraji.</p>
        </div>
        <InquiryForm today={todayInPrague()} initialPick={initialPick} initialPlace={initialPlace} />
      </div>
      <SiteFooter />
    </main>
  );
}
