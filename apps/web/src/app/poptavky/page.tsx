import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { CATEGORY_LABEL, REGION_LABEL, inquiryListHref } from "@/lib/inquiries";
import { InquiryListView } from "./list-view";

const META = {
  title: "Poptávky řemeslných prací",
  description: "Aktuální poptávky malování, fasád, střech, rekonstrukcí a dalších řemeslných prací. Zadejte poptávku zdarma, řemeslníci se vám ozvou.",
};

/** Filtrované výsledky do vyhledávačů nepatří (stejný obsah pod mnoha adresami) – obor a kraj mají vlastní čitelné stránky. */
export async function generateMetadata({ searchParams }: PageProps<"/poptavky">): Promise<Metadata> {
  const sp = await searchParams;
  const filtered = ["kategorie", "kraj", "misto", "stari", "moje"].some((k) => typeof sp[k] === "string" && sp[k] !== "");
  return { ...META, alternates: { canonical: "/poptavky" }, ...(filtered ? { robots: { index: false, follow: true } } : {}) };
}

export default async function InquiriesPage({ searchParams }: PageProps<"/poptavky">) {
  const sp = await searchParams;
  const category = typeof sp.kategorie === "string" && CATEGORY_LABEL[sp.kategorie] ? sp.kategorie : "";
  const region = typeof sp.kraj === "string" && REGION_LABEL[sp.kraj] ? sp.kraj : "";
  const extra = ["misto", "stari", "moje"].some((k) => typeof sp[k] === "string" && sp[k] !== "");
  // Jen obor a/nebo kraj → čitelná adresa (/poptavky/malovani-a-naterarstvi/jihomoravsky-kraj)
  if ((category || region) && !extra) {
    const p = Number(sp.strana) > 1 ? `?strana=${Number(sp.strana)}` : "";
    permanentRedirect(`${inquiryListHref(category, region)}${p}`);
  }
  return <InquiryListView sp={sp} />;
}
