-- Celkový test, krok mezi „priprava“ a „testy“. Místo {{run}} a {{token}} dosaďte hodnoty, které vypíše `node e2e/celek.mjs priprava`.
-- 1) zkušební účet řemeslníka označí jako ověřený (jako by klikl na odkaz v e-mailu),
-- 2) zkušební poptávku označí jako ukázkovou (žádná upozornění skutečným firmám) a nastaví známý token pro potvrzení.
-- Mění jen data zkušebního běhu (účet delivered+e2e-r-<run>@resend.dev, poptávka od delivered+e2e-<run>@resend.dev).
with u as (
  delete from app.unverified_users
  where email = 'delivered+e2e-r-' || '{{run}}' || '@resend.dev'
  returning 1
), i as (
  update app.inquiries
  set is_demo = true, token_hash = encode(extensions.digest('{{token}}', 'sha256'), 'hex')
  where contact_email = 'delivered+e2e-' || '{{run}}' || '@resend.dev' and status = 'pending'
  returning 1
)
select (select count(*) from u) as overeno_uctu, (select count(*) from i) as pripraveno_poptavek;

-- 3) zkušební přesměrování staré adresy oboru (test 301 v katalogu); smaže ho e2e/sql/uklid.sql
insert into public.category_redirects (old_path, category_id)
select 'e2e-test-presmerovani', id from public.categories where path = 'remeslne-prace/maliri-naterace/malovani-interieru'
on conflict (old_path) do nothing;

-- 4) zkušební firma v adresáři řemeslníků (test skrytí stránky); smaže ji e2e/sql/uklid.sql
insert into public.firm_directory (ico, name, obec, okres, nace, person)
values ('00000019', 'TEST e2e (smazat)', 'Brno', 'CZ0642', '4321', false)
on conflict (ico) do update set name = excluded.name, hidden_at = null, updated_at = now();
