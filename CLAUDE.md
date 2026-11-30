# iŘemeslo – pravidla pro práci na projektu

## Hotovo = otestováno dohromady (pravidlo majitele)

Žádnou práci nehlásit jako hotovou, dokud neprojde **celý** test – jednotlivé funkce mohou fungovat zvlášť
a dohromady ne. Po každé dokončené úpravě (před nahráním na `main`) a znovu po nasazení:

1. `npm test` (jádro) a `npm run typecheck`; při změně databáze i `npm run test:db`.
2. Sestavení a lokální server proti produkční databázi:
   `cd apps/web && npx next build && npx next start -p 3155`
3. Celkový test `e2e/celek.mjs` (popis fází je v hlavičce souboru):
   - `node e2e/celek.mjs verejne http://localhost:3155`
   - `node e2e/celek.mjs priprava http://localhost:3155` → `e2e/sql/priprava.sql` (dosadit run/token z výstupu)
   - `node e2e/celek.mjs testy http://localhost:3155` → `e2e/sql/kontrola.sql` (e-maily z běhu, vše HTTP 200)
   - `e2e/sql/uklid.sql` – vždy, i když test selže; ověřit, že zbylo 0 firem/účtů/poptávek.
4. Novou funkci nebo opravu **přidat do `e2e/celek.mjs`** (krok, který by chybu chytil), ať se už nevrátí.
5. Po nasazení: `node e2e/celek.mjs verejne https://www.iremeslo.cz` + ruční ověření změněné funkce na webu.

Výsledek hlásit poctivě: co prošlo, co selhalo, co se netestovalo a proč.

## Zkušební data v produkci

- Účty jen `delivered+e2e-…@resend.dev` (e-mail se odešle, nikomu nepřijde) nebo `test-e2e-…@example.com`.
- Firma „TEST e2e (smazat)“ se zkušebním IČO `00000019` – nikdy skutečné IČO cizí firmy (spotřebovalo by jí zkušební období).
- Zkušební poptávky vždy `is_demo = true` dřív, než se potvrdí – jinak by šla upozornění skutečným řemeslníkům.
- Předplatné v testu neobjednávat (spotřebuje variabilní symbol a pošle fakturu), jen zobrazit.
- Skutečných uživatelů ani jejich dat se nedotýkat; po testu vše smazat (`e2e/sql/uklid.sql`).

## Souhlas majitele

Majitel dal trvalé „ANO“ pro běžné kroky: spouštění testů, přípravu a úklid zkušebních dat, nahrání a nasazení
otestovaných oprav. Zvlášť se dál ptát jen u: změn nebo mazání skutečných dat uživatelů, cen a obchodních podmínek,
akcí v administraci za uživatele a nevratných změn mimo projekt (účty, domény, DNS, klíče).

## Ostatní

- Klíče a tajné údaje nikdy do kódu, proměnných ani chatu – jen přes administraci /ssh nebo nastavení poskytovatele.
- E-maily uživatelů jsou osobní údaje – v hlášeních je maskovat.
- Next.js v `apps/web` má odlišné API než obvykle – viz `apps/web/AGENTS.md` a `node_modules/next/dist/docs/`.
