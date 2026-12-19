import Link from "next/link";

/** Co firma dostane, když se přidá (blok „Přidat svoji firmu zdarma“ na úvodu, u oborů a v adresáři). */
export const ADD_FIRM_BENEFITS: [string, string][] = [
  ["Na prvních místech ve vyhledávání", "přidané firmy ukazujeme zákazníkům jako první – před firmami z veřejných registrů"],
  ["Statistiky", "kolik lidí si profil prohlédlo a kliklo na web nebo telefon"],
  ["Poptávky zdarma", "prohlížejte nové poptávky z oboru a kraje a reagujte na ně nabídkou"],
  ["Vlastní logo a fotogalerie", "logo, popis činnosti a až 12 fotek vašich prací"],
  ["Odkaz na váš web", "přímo z profilu firmy"],
  ["Kontakt", "telefon a e-mail na profilu, zákazník vám zavolá rovnou"],
  ["Reference", "ověřená hodnocení zákazníků po dokončené zakázce"],
];

/** Pozvánka pro řemeslníky a firmy: veřejný profil zdarma. `ico` = předvyplnit IČO ve formuláři (stránka firmy z adresáře). */
export function AddFirmCta({ ico, title = "Přidat svoji firmu zdarma", className = "" }: { ico?: string; title?: string; className?: string }) {
  return (
    <section className={`card border-t-4 border-t-accent p-5 sm:p-6 ${className}`} aria-labelledby="pridat-firmu" data-testid="pridat-firmu">
      <h2 id="pridat-firmu" className="font-display text-[22px] font-extrabold">
        {title} <span aria-hidden="true" className="text-accent-ink">+</span>
      </h2>
      <p className="mt-1 text-[15px] text-muted">
        Veřejný profil firmy na iRemeslo – zákazníci vás najdou podle oboru a místa a ve výsledcích hledání budete nahoře. Profil je zdarma, stačí IČO a e-mail – bez registrace.
      </p>
      <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {ADD_FIRM_BENEFITS.map(([t, d]) => (
          <li key={t} className="flex gap-2 text-[15px]">
            <span aria-hidden="true" className="font-bold text-accent-ink">✓</span>
            <span><strong>{t}</strong> <span className="text-muted">– {d}</span></span>
          </li>
        ))}
      </ul>
      <Link href={ico ? `/pridat-firmu?ico=${ico}` : "/pridat-firmu"} className="btn-primary mt-5 inline-flex">Přidat firmu zdarma</Link>
    </section>
  );
}
