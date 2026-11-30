"use client";

import Link from "next/link";
import { useSignedIn } from "@/lib/use-signed-in";

/**
 * Pravá část hlavičky veřejného webu. Přihlášený řemeslník (třeba z menu aplikace → Veřejné poptávky)
 * místo „Přihlášení“ a „Vyzkoušet zdarma“ vidí „Do aplikace“ – jinak by to vypadalo, že ho web odhlásil.
 */
export function SiteAccountLinks() {
  const signedIn = useSignedIn();
  if (signedIn) {
    return (
      <>
        <Link href="/poptavky/nova" className="btn-ghost hidden min-h-10 whitespace-nowrap px-4 text-[15px] md:inline-flex">Zadat poptávku</Link>
        <Link href="/app" className="btn-dark min-h-10 whitespace-nowrap px-3 text-[14px] sm:px-4 sm:text-[15px]">
          <span aria-hidden="true">←&nbsp;</span>Do aplikace
        </Link>
      </>
    );
  }
  return (
    <>
      <Link href="/prihlaseni" className="hidden rounded-lg px-2.5 py-2 text-[15px] font-semibold text-ink hover:text-accent-ink xl:inline-flex">Přihlášení</Link>
      <Link href="/poptavky/nova" className="btn-primary min-h-10 whitespace-nowrap px-2.5 text-[14px] min-[390px]:px-3 sm:px-4 sm:text-[15px]">
        Zadat poptávku
      </Link>
      <Link href="/prihlaseni?rezim=registrace" className="btn-dark hidden min-h-10 whitespace-nowrap px-4 text-[15px] md:inline-flex">
        Vyzkoušet zdarma
      </Link>
    </>
  );
}
