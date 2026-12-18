-- Celkový test: úklid po běhu. Smaže VŠECHNY zkušební firmy a účty z testů:
--   firmy s názvem „TEST e2e (smazat)“ nebo „… (TEST, smazat)“, jejichž všichni členové mají e-mail test-e2e-*@example.com,
--   účty test-e2e-*@example.com a delivered+e2e-*@resend.dev a poptávky od delivered+e2e-*@resend.dev,
--   SVJ „TEST e2e SVJ (smazat)“, jejichž všichni členové jsou zkušební účty (soubory SVJ smaže už test přes úložiště).
-- Skutečných uživatelů se nedotkne (firma se smaže, jen když v ní není nikdo jiný než zkušební účet).
do $$
declare
  c uuid;
  t record;
  n_firm int := 0;
begin
  set local session_replication_role = replica;  -- bez triggerů (zámky dokladů, číselné řady) – mažeme celou firmu najednou
  for c in
    select co.id from public.companies co
    where (co.name = 'TEST e2e (smazat)' or co.name like '%(TEST, smazat)')
      and not exists (select 1 from public.memberships m join auth.users u on u.id = m.user_id
                      where m.company_id = co.id and u.email not like 'test-e2e-%@example.com'
                        and u.email not like 'delivered+%@resend.dev')
  loop
    for t in
      select table_schema, table_name from information_schema.columns
      where column_name = 'company_id' and table_schema in ('public', 'app')
        and table_name in (select table_name from information_schema.tables where table_type = 'BASE TABLE' and table_schema in ('public', 'app'))
    loop
      execute format('delete from %I.%I where company_id = $1', t.table_schema, t.table_name) using c;
    end loop;
    delete from public.companies where id = c;
    n_firm := n_firm + 1;
  end loop;
  -- Zbytek zase s triggery a cizími klíči (smazání účtu smaže i jeho přihlášení, relace atd.).
  set local session_replication_role = origin;
  delete from public.svj s where s.name = 'TEST e2e SVJ (smazat)'
    and not exists (select 1 from public.svj_members m join auth.users u on u.id = m.user_id
                    where m.svj_id = s.id and u.email not like 'test-e2e-%@example.com' and u.email not like 'delivered+%@resend.dev');
  -- přečtení a upozornění komunikátoru u smazaných zakázek (při mazání firmy výše cizí klíče nekaskádovaly)
  delete from public.job_message_reads r where not exists (select 1 from public.jobs j where j.id = r.job_id);
  delete from app.job_message_notified n where not exists (select 1 from public.jobs j where j.id = n.job_id);
  delete from app.inquiries where contact_email like 'delivered+e2e-%@resend.dev';
  delete from auth.users where (email like 'test-e2e-%@example.com' or email like 'delivered+e2e-%@resend.dev')
    and not exists (select 1 from public.memberships m where m.user_id = auth.users.id);
  delete from public.category_redirects where old_path = 'e2e-test-presmerovani';
  delete from app.catalog_audit where table_name = 'category_redirects'
    and coalesce(after ->> 'old_path', before ->> 'old_path') = 'e2e-test-presmerovani';
  delete from public.firm_directory where ico = '00000019' and name = 'TEST e2e (smazat)';
  delete from app.directory_hide_log where ico = '00000019';  -- záznam skrytí zkušební firmy (113)
  perform public.app_directory_recount();  -- skrytí zkušební firmy v testu ubralo 1 z počtu v okrese
  raise notice 'smazáno firem: %', n_firm;
end $$;

select
  (select count(*) from public.companies where name = 'TEST e2e (smazat)' or name like '%(TEST, smazat)') as zbyle_firmy,
  (select count(*) from auth.users where email like 'test-e2e-%@example.com' or email like 'delivered+e2e-%@resend.dev') as zbyle_ucty,
  (select count(*) from app.inquiries where contact_email like 'delivered+e2e-%@resend.dev') as zbyle_poptavky,
  (select count(*) from public.svj where name = 'TEST e2e SVJ (smazat)') as zbyla_svj,
  (select count(*) from public.firm_directory where name = 'TEST e2e (smazat)') as zbyle_v_adresari,
  (select count(*) from storage.objects where bucket_id in ('svj-files', 'svj-photos')
     and split_part(name, '/', 1) not in (select id::text from public.svj union all select photos_folder::text from public.svj_defects where photos_folder is not null)) as sirotci_soubory_svj,
  (select count(*) from storage.objects where bucket_id = 'company-profiles'
     and split_part(name, '/', 1) not in (select id::text from public.companies)) as sirotci_soubory_profilu;
