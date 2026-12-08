import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SiteMenu } from "@/components/SiteMenu";
import { SiteAccountLinks } from "@/components/SiteAccountLinks";
import { SITE_LINKS, type SiteSection } from "@/lib/site-links";

/**
 * Horní lišta veřejného webu. Na širokém počítači odkazy v řádku, jinak tlačítko „Menu“.
 * „Zadat poptávku“ (cesta zákazníka) je vidět vždy, „Vyzkoušet zdarma“ (registrace firmy) od tabletu;
 * přihlášený vidí místo toho „Do aplikace“ (SiteAccountLinks).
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
              className={`rounded-lg px-2 py-2 2xl:px-2.5 ${current === l.id ? "text-accent-ink" : "text-ink hover:text-accent-ink"}`}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <SiteAccountLinks />
          <SiteMenu current={current} />
        </div>
      </div>
    </header>
  );
}
