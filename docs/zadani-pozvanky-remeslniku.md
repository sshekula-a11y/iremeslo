# Zadání pro Claude: aby poptávky docházely k řemeslníkům

> Vlož celý tento text do nové konverzace s Claude (Claude Code nad repozitářem `sshekula-a11y/iremeslo`).
> Před prací si přečti `CLAUDE.md` – pravidla testování, zkušebních dat a souhlasu majitele platí beze změny.

## Problém

Na iŘemeslo je zatím málo registrovaných řemeslníků. Zákazník zadá poptávku, ale upozornění dostanou jen
registrované firmy, takže poptávka často zůstane bez nabídky. V databázi už máme stovky tisíc firem
z registrů (ČSÚ/ARES, tabulka `firm_registry`, funkce `search_registry`) a výpis z Mapy.com (`lib/mapy.ts`),
ale tyto firmy o poptávkách nevědí.

## Cíl

Dostat řemeslníky na platformu a zajistit, aby poptávky ve městě a oboru někdo dostal a odpověděl na ni.

## Návrh majitele (k rozpracování, ne k okamžitému nasazení)

1. **Řemeslníci zdarma** – nový řemeslník dostane přístup k platformě zdarma (např. na 12 měsíců),
   aby mohl posílat nabídky na poptávky bez platby.
2. **Případně celá platforma zdarma na rok pro všechny.**

## Co od tebe chci

1. **Nejdřív plán, žádný kód.** Připrav krátký návrh (česky nebo rusky) se 2–3 variantami:
   - jak udělat „zdarma na rok“ v současném modelu předplatného (`plans`, `subscriptions`,
     `admin_set_subscription`, ceník Start 249 / Profi 499 / Firma 990 Kč bez DPH, zkušební období),
   - jak se o tom řemeslníci dozvědí (pozvánka z poptávky, datová schránka, ruční oslovení v jednom
     městě, profil „převzít firmu“ na `/firma/[ičo]`),
   - co z toho je právně v pořádku (GDPR u OSVČ, zákon 480/2004 Sb. o obchodních sděleních –
     nevyžádané e-maily bez souhlasu ne), a kolik co stojí (datová zpráva PDZ je placená).
2. U každé varianty uveď: co se změní pro zákazníka, pro řemeslníka, v administraci `/ssh`, náklady a rizika.
3. **Doporuč jednu variantu** a navrhni pilot na jednom městě a oboru (např. Brno, autoservisy nebo
   úklid/čištění fasád).
4. Počkej na moje rozhodnutí. **Ceny, obchodní podmínky a zdarma období jsou změna cen – bez mého
   výslovného „ANO“ nic nenasazuj.**

## Po schválení

- Implementace podle `CLAUDE.md`: migrace + testy `db/test`, úprava `e2e/celek.mjs`, celý test, úklid
  zkušebních dat, nasazení, kontrola na www.iremeslo.cz.
- Zkušební firma jen „TEST e2e (smazat)“ s IČO 00000019; žádné pozvánky skutečným firmám z testu.
- Žádné hromadné rozesílání skutečným firmám bez mého samostatného souhlasu s konkrétním textem a seznamem.

## Mimo rozsah

- Sbírání e-mailů z webů firem (scraping).
- Změny u skutečných uživatelů a jejich předplatného.
