import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = { title: "Stránka nenalezena", robots: { index: false } };

/** Neexistující adresa (HTTP 404): česky, s cestou dál – úvod, poptávka, obory, adresář. */
export default function NotFound() {
  return (
    <main>
      <SiteHeader />
      <section className="mx-auto max-w-2xl px-5 py-16 text-center" data-testid="stranka-404">
        <p className="text-[13px] font-bold uppercase tracking-wider text-accent-ink">Chyba 404</p>
        <h1 className="mt-2 font-display text-[30px] font-extrabold">Tuto stránku jsme nenašli</h1>
        <p className="mt-3 text-[16px] text-muted">Adresa je možná překlepnutá, nebo stránka už neexistuje (například skončená poptávka).</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/poptavky/nova" className="btn-primary">Zadat poptávku zdarma</Link>
          <Link href="/" className="btn-ghost">Na úvodní stránku</Link>
        </div>
        <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-[15px] font-semibold text-accent-ink">
          <li><Link href="/poptavky" className="hover:underline">Poptávky</Link></li>
          <li><Link href="/obory" className="hover:underline">Obory a služby</Link></li>
          <li><Link href="/adresar" className="hover:underline">Adresář firem</Link></li>
          <li><Link href="/kontakt" className="hover:underline">Kontakt</Link></li>
        </ul>
      </section>
      <SiteFooter />
    </main>
  );
}
