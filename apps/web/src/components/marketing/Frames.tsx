import Image from "next/image";

/** Skutečný snímek aplikace (testovací firma se smyšlenými údaji). */
export type Shot = { src: string; alt: string; width: number; height: number };

export const SHOT = {
  prehled: { src: "/jak-to-funguje/prehled-pocitac.webp", alt: "Přehled po přihlášení: zakázky, co čeká na platbu a kolik tento měsíc vyděláváte", width: 1600, height: 1113 },
  zakazka: { src: "/jak-to-funguje/zakazka-pocitac.webp", alt: "Zakázka na počítači: práce, materiál a souhrn s náklady a marží", width: 1600, height: 1112 },
  zakazkaTelefon: { src: "/jak-to-funguje/zakazka-telefon.webp", alt: "Zakázka na telefonu: materiál s přirážkou a cena s výdělkem dole na obrazovce", width: 780, height: 1688 },
  nabidka: { src: "/jak-to-funguje/nabidka.webp", alt: "Cenová nabídka v PDF s položkami a součtem s DPH", width: 1240, height: 1753 },
  faktura: { src: "/jak-to-funguje/faktura.webp", alt: "Faktura s QR Platbou", width: 1120, height: 994 },
  kalendar: { src: "/jak-to-funguje/kalendar-pocitac.webp", alt: "Měsíční kalendář zakázek s barvami podle stavu", width: 1600, height: 1112 },
  kalendarTelefon: { src: "/jak-to-funguje/kalendar-telefon.webp", alt: "Kalendář zakázek na telefonu", width: 780, height: 1688 },
} satisfies Record<string, Shot>;

/** Okno prohlížeče se snímkem aplikace. */
export function BrowserFrame({ shot, sizes, priority, className = "" }: { shot: Shot; sizes: string; priority?: boolean; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-2xl border border-line bg-white shadow-[0_24px_60px_rgba(5,38,76,0.18)] ${className}`}>
      <div className="flex items-center gap-3 border-b border-line bg-paper px-3 py-2" aria-hidden="true">
        <span className="flex gap-1.5"><i className="size-2.5 rounded-full bg-line" /><i className="size-2.5 rounded-full bg-line" /><i className="size-2.5 rounded-full bg-line" /></span>
        <span className="mx-auto truncate rounded-md bg-white px-3 py-0.5 text-[11px] text-muted sm:px-10">www.iremeslo.cz/app</span>
      </div>
      <Image src={shot.src} alt={shot.alt} width={shot.width} height={shot.height} sizes={sizes} priority={priority} className="block h-auto w-full" />
    </div>
  );
}

/** Telefon se snímkem aplikace (výřez horní části obrazovky). */
export function PhoneFrame({ shot, sizes, priority, className = "" }: { shot: Shot; sizes: string; priority?: boolean; className?: string }) {
  return (
    <div className={`rounded-[1.6rem] bg-ink p-1.5 shadow-[0_24px_60px_rgba(5,38,76,0.3)] ${className}`}>
      <div className="relative aspect-[9/17] overflow-hidden rounded-[1.25rem] bg-white">
        <Image src={shot.src} alt={shot.alt} width={shot.width} height={shot.height} sizes={sizes} priority={priority} className="h-full w-full object-cover object-top" />
      </div>
    </div>
  );
}

/** Úvodní ukázka: počítač a přes něj telefon – na první pohled je vidět, jak aplikace vypadá. */
export function HeroDevices() {
  return (
    <div className="relative pb-6 pr-6 sm:pb-10 sm:pr-10" data-testid="hero-zarizeni">
      <BrowserFrame shot={SHOT.prehled} priority sizes="(min-width: 1024px) 560px, 92vw" />
      <PhoneFrame shot={SHOT.zakazkaTelefon} sizes="(min-width: 1024px) 170px, 30vw" className="absolute bottom-0 right-0 w-[30%] max-w-[190px]" />
      <p className="mt-3 max-w-[64%] text-[12px] text-white/60">Skutečné obrazovky · ukázková firma se smyšlenými údaji</p>
    </div>
  );
}
