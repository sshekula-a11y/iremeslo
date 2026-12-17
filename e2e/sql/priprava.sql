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
on conflict (ico) do update set name = excluded.name, hidden_at = null, hidden_reason = null, updated_at = now();

-- 5) komunikátor u zakázky: zkušební pracovník (účet delivered+e2e-w-<run>, zaregistrovaný v kroku priprava) se přidá
--    do zkušební firmy jako Pracovník a dostane zakázku se zákazníkem; smaže je e2e/sql/uklid.sql spolu s firmou.
do $$
declare
  co uuid; w uuid; e uuid; cl uuid; j uuid;
begin
  delete from app.unverified_users where email = 'delivered+e2e-w-' || '{{run}}' || '@resend.dev';
  select m.company_id into co from public.memberships m join auth.users u on u.id = m.user_id
    join public.companies c on c.id = m.company_id
    where u.email = 'delivered+e2e-r-' || '{{run}}' || '@resend.dev' and m.role = 'owner' and c.name = 'TEST e2e (smazat)';
  select id into w from auth.users where email = 'delivered+e2e-w-' || '{{run}}' || '@resend.dev';
  if co is null or w is null then raise exception 'chybí zkušební firma nebo pracovník – spusťte znovu priprava'; end if;
  insert into public.memberships (company_id, user_id, role) values (co, w, 'worker') on conflict do nothing;
  insert into public.employees (company_id, name, user_id) values (co, 'TEST pracovník e2e', w) returning id into e;
  insert into public.clients (company_id, kind, name, phone) values (co, 'person', 'TEST zákazník e2e', '777 999 888') returning id into cl;
  insert into public.jobs (company_id, number, title, status, client_id, site_address, date_from, date_to)
    values (co, 'Z-TEST-E2E', 'TEST komunikátor e2e', 'approved', cl, 'Polní 8, Brno', current_date + 1, current_date + 3)
    returning id into j;
  insert into public.job_labor (company_id, job_id, employee_id, qty_planned, unit) values (co, j, e, 2, 'den');
  raise notice 'komunikátor připraven: zakázka %', j;
end $$;

-- 6) veřejný profil firmy (110): zkušební firma dostane ověřené IČO, aby šel profil zveřejnit na /firma/00000019.
--    Test profil sám vyplní, zveřejní, zkontroluje a zase skryje (fotky smaže); firmu smaže e2e/sql/uklid.sql.
--    Ověření smí zapsat jen kontrola ARES – příznak app.ares to dovolí jen v této transakci.
do $$
begin
  perform set_config('app.ares', 'on', true);  -- v jednom bloku s update, ať platí i při spuštění po příkazech
  update public.companies c set ico_verified_at = now(), ares_name = 'TEST e2e (smazat)'
  where c.name = 'TEST e2e (smazat)' and c.ico = '00000019'
    and exists (select 1 from public.memberships m join auth.users u on u.id = m.user_id
                where m.company_id = c.id and m.role = 'owner' and u.email = 'delivered+e2e-r-' || '{{run}}' || '@resend.dev');
  perform set_config('app.ares', 'off', true);
end $$;
select count(*) as overene_zkusebni_firmy from public.companies where name = 'TEST e2e (smazat)' and ico_verified_at is not null;
