import Link from "next/link";
import { CookieSettingsLink } from "@/components/CookieSettingsLink";

const link = "inline-flex min-h-10 items-center hover:text-ink hover:underline sm:min-h-0";

/** Patička veřejného webu: pět sloupců (řešení, zákazníci, řemeslníci, podpora, právní); údaje o provozovateli jsou na stránce Kontakt. */
export function SiteFooter() {
  return (
    <footer data-place="paticka" className="mt-4 border-t border-line bg-white">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-7 px-5 py-8 text-[14px] text-muted md:grid-cols-3 lg:grid-cols-5">
        <Col title="Řešení iRemeslo">
          <Link href="/pro-remeslniky" className={link}>Pro řemeslníky</Link>
          <Link href="/firmy" className={link}>Pro firmy</Link>
          <Link href="/svj" className={link}>Pro SVJ (beta zdarma)</Link>
          <Link href="/funkce" className={link}>Přehled funkcí</Link>
          <Link href="/cenik" className={link}>Ceník</Link>
          <Link href="/o-nas" className={link}>O nás</Link>
        </Col>
        <Col title="Pro zákazníky">
          <Link href="/poptavky/nova" className={link}>Zadat poptávku zdarma</Link>
          <Link href="/poptavky" className={link}>Všechny poptávky</Link>
          <Link href="/overit-ico" className={link}>Ověřit řemeslníka (IČO)</Link>
          <Link href="/adresar" className={link}>Adresář řemeslníků</Link>
          <Link href="/obory" className={link}>Obory a služby</Link>
          <Link href="/obory/stavebnictvi" className={link}>Stavebnictví a rekonstrukce</Link>
          <Link href="/obory/remeslne-prace" className={link}>Řemeslné práce</Link>
          <Link href="/obory/elektro-energetika" className={link}>Elektro a energetika</Link>
          <Link href="/obory/auto-moto" className={link}>Auto-moto</Link>
        </Col>
        <Col title="Pro řemeslníky">
          <Link href="/program-pro-remeslniky" className={link}>Program pro řemeslníky</Link>
          <Link href="/fakturace-pro-remeslniky" className={link}>Fakturace</Link>
          <Link href="/kalkulace-zakazek" className={link}>Kalkulace zakázek</Link>
          <Link href="/evidence-zakazek" className={link}>Evidence zakázek</Link>
          <Link href="/poptavky" className={link}>Poptávky</Link>
          <Link href="/pridat-firmu" className={link} data-testid="paticka-pridat-firmu">Přidat firmu zdarma</Link>
          <Link href="/prihlaseni?rezim=registrace" className={link}>Vyzkoušet 3 měsíce zdarma</Link>
        </Col>
        <Col title="Podpora">
          <Link href="/caste-otazky" className={link}>Časté otázky</Link>
          <Link href="/jak-to-funguje" className={link}>Jak to funguje</Link>
          <Link href="/kontakt" className={link}>Napište nám</Link>
          <a href="mailto:info@iremeslo.cz" className={link} data-testid="paticka-email">info@iremeslo.cz</a>
        </Col>
        <Col title="Právní">
          <Link href="/obchodni-podminky" className={link}>Obchodní podmínky</Link>
          <Link href="/ochrana-osobnich-udaju" className={link}>Ochrana osobních údajů</Link>
          <Link href="/bezpecnost-dat" className={link}>Bezpečnost dat</Link>
          <CookieSettingsLink className={`text-left ${link}`} />
        </Col>
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-6xl px-5 py-4 text-[13px] text-muted">
          © 2026 iRemeslo.cz · <Link href="/kontakt" className={link}>Kontakt a provozovatel</Link>
        </p>
      </div>
    </footer>
  );
}

function Col({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="mb-2.5 font-display text-[14px] font-bold text-ink">{title}</h2>
      <div className="flex flex-col items-start gap-2">{children}</div>
    </div>
  );
}
