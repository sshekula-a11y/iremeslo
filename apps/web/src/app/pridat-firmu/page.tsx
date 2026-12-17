import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ADD_FIRM_BENEFITS } from "@/components/AddFirmCta";
import { createClient } from "@/lib/supabase/server";
import { AddFirmForm } from "./AddFirmForm";
import { previewFirm } from "./actions";

export const metadata: Metadata = {
  title: "Přidat firmu zdarma",
  description: "Přidejte svoji firmu na iRemeslo.cz zdarma a bez registrace: stačí IČO a e-mail. Veřejný profil s logem a fotkami, poptávky z oboru a kraje, statistiky.",
  alternates: { canonical: "/pridat-firmu" },
};

/** „Přidat firmu zdarma“ bez registrace – IČO a e-mail, účet se založí automaticky. */
export default async function AddFirmPage({ searchParams }: PageProps<"/pridat-firmu">) {
  const { ico: rawIco } = await searchParams;
  const ico = typeof rawIco === "string" && /^\d{8}$/.test(rawIco) ? rawIco : "";
  // Přihlášený firmu přidá v aplikaci (účet už má).
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.sub) redirect("/registrace-firmy");
  // Z adresáře (/firma/IČO) přichází s IČO – firmu z ARES ukážeme hned.
  const initialPreview = ico ? await previewFirm(ico) : null;

  return (
    <main>
      <SiteHeader />
      <div className="mx-auto grid max-w-5xl gap-8 px-5 py-10 lg:grid-cols-[minmax(0,1fr)_26rem] lg:py-14">
        <div>
          <p className="text-[13px] font-bold uppercase tracking-wider text-accent-ink">Zdarma natrvalo</p>
          <h1 className="mt-2 font-display text-[32px] font-extrabold leading-[1.1] sm:text-[40px]">Přidejte svoji firmu</h1>
          <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-muted">
            Stačí IČO a e-mail – bez registrace a bez hesla. Název a sídlo načteme z ARES a hned potom vyplníte profil: logo, popis činnosti a fotky prací.
          </p>
          <ul className="mt-6 grid gap-2.5">
            {ADD_FIRM_BENEFITS.map(([t, d]) => (
              <li key={t} className="flex gap-2 text-[15px]">
                <span aria-hidden="true" className="font-bold text-accent-ink">✓</span>
                <span><strong>{t}</strong> <span className="text-muted">– {d}</span></span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-[14px] text-muted">
            Už máte účet? <Link href="/prihlaseni?next=/registrace-firmy" className="font-semibold text-accent-ink underline">Přihlaste se</Link>.
          </p>
        </div>
        {/* na mobilu formulář hned nahoře, výhody pod ním */}
        <div className="order-first lg:order-none">
          <AddFirmForm initialIco={ico} initialPreview={initialPreview} />
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
