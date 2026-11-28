import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SiteMenu } from "@/components/SiteMenu";
import { SITE_LINKS, type SiteSection } from "@/lib/site-links";

/**
 * Horní lišta veřejného webu. Na širokém počítači odkazy v řádku, jinak tlačítko „Menu“.
 * „Zadat poptávku“ (cesta zákazníka) je vidět vždy, „Vyzkoušet zdarma“ (registrace firmy) od tabletu.
 */
export function SiteHeader({ current }: { current?: SiteSection }) {
  return (
    <header data-place="hlavicka" className="relative border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3">
        <Link href="/" aria-label="iRemeslo.cz – úvod" className="shrink-0">
          {/* Stejné logo se sloganem jako na počítači, na telefonu jen menší. */}
          <Logo variant="full" height={44} priority className="h-6 min-[360px]:h-7 min-[390px]:h-8 sm:h-10 xl:h-11" />
        </Link>
        <nav className="hidden items-center whitespace-nowrap text-[15px] font-semibold xl:flex" aria-label="Web">
          {SITE_LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={current === l.id ? "page" : undefined}
              className={`rounded-lg px-2.5 py-2 ${current === l.id ? "text-accent-ink" : "text-ink hover:text-accent-ink"}`}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Link href="/prihlaseni" className="hidden rounded-lg px-2.5 py-2 text-[15px] font-semibold text-ink hover:text-accent-ink xl:inline-flex">Přihlášení</Link>
          <Link href="/poptavky/nova" className="btn-primary min-h-10 whitespace-nowrap px-2.5 text-[14px] min-[390px]:px-3 sm:px-4 sm:text-[15px]">
            Zadat poptávku
          </Link>
          <Link href="/prihlaseni?rezim=registrace" className="btn-dark hidden min-h-10 whitespace-nowrap px-4 text-[15px] md:inline-flex">
            Vyzkoušet zdarma
          </Link>
          <SiteMenu current={current} />
        </div>
      </div>
    </header>
  );
}
