-- Automatický test oddělení firem a ochrany dokladů.
-- Akceptační kritérium MVP: „Uživatel firmy A nevidí žádná data firmy B ani přes přímou URL nebo API.“
-- Spouští se přes scripts/test-db.sh na čisté databázi.

\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
set client_min_messages = warning;

-- ---------- pomocníci ----------
create function public.t_login(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), false);
$$;
create function public.t_eq(actual bigint, expected bigint, label text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'TEST SELHAL: % (čekal jsem %, je %)', label, expected, actual;
  end if;
  raise notice 'ok – %', label;
end $$;
create function public.t_text(actual text, expected text, label text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'TEST SELHAL: % (čekal jsem %, je %)', label, expected, actual;
  end if;
  raise notice 'ok – %', label;
end $$;
create function public.t_fails(stmt text, label text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    raise notice 'ok – % (%)', label, sqlerrm;
    return;
  end;
  raise exception 'TEST SELHAL: % – příkaz měl skončit chybou: %', label, stmt;
end $$;
-- počet řádků, které UPDATE/DELETE zasáhl
create function public.t_affected(stmt text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute stmt;
  get diagnostics n = row_count;
  return n;
end $$;
-- Jen pomocné testovací funkce; práva aplikačních funkcí určují migrace (stejně jako v produkci).
grant execute on function public.t_login(uuid), public.t_eq(bigint, bigint, text), public.t_text(text, text, text), public.t_fails(text, text), public.t_affected(text) to authenticated, anon;

set client_min_messages = notice;
-- Přímé vkládání testovacích poptávek (bez formuláře): telefon je od 054 povinný, doplní ho výchozí hodnota.
alter table app.inquiries alter column contact_phone set default '777 000 000';

-- ---------- uživatelé ----------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'majitel-a@test.cz'),
  ('00000000-0000-0000-0000-00000000000b', 'majitel-b@test.cz'),
  ('00000000-0000-0000-0000-0000000000a1', 'kancelar-a@test.cz'),
  ('00000000-0000-0000-0000-0000000000a2', 'pracovnik-a@test.cz'),
  ('00000000-0000-0000-0000-0000000000ff', 'cizi@test.cz');

set role authenticated;

-- ---------- firma A ----------
select t_login('00000000-0000-0000-0000-00000000000a');
select register_company('Firma A s.r.o.', '25020137', 'CZ25020137', 'Hybernská 1', 'Praha', '11000', true) as company_a \gset

insert into clients (company_id, kind, name, email) values (:'company_a', 'person', 'Jan Novák', 'jan@novak.cz') returning id as client_a \gset
select t_eq(t_affected(format($q$update clients set bank_account = '2225294002/5500' where id = %L$q$, :'client_a')), 1, '082: číslo účtu zákazníka jde uložit');
select t_fails(format($q$update clients set bank_account = 'x' where id = %L$q$, :'client_a'), '082: nesmyslně krátké číslo účtu databáze odmítne');
insert into employees (company_id, name, rate_day, user_id) values (:'company_a', 'Petr Pracovník', 2500, '00000000-0000-0000-0000-0000000000a2') returning id as emp_a \gset
select t_fails(format($q$insert into memberships (company_id, user_id, role) values (%L, %L, 'office')$q$, :'company_a', '00000000-0000-0000-0000-0000000000a1'),
  'ani majitel nepřidá člena přímým zápisem (jen přes pozvánku)');
reset role;
insert into memberships (company_id, user_id, role) values
  (:'company_a', '00000000-0000-0000-0000-0000000000a1', 'office'),
  (:'company_a', '00000000-0000-0000-0000-0000000000a2', 'worker');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');

insert into jobs (company_id, title, client_id, date_from, date_to, vat_rate) values
  (:'company_a', 'Střecha Novák', :'client_a', '2026-12-01', '2026-12-03', 12) returning id as job_a, number as job_a_no \gset
insert into jobs (company_id, title, client_id) values (:'company_a', 'Fasáda bez pracovníka', :'client_a') returning id as job_a2 \gset
select t_text(:'job_a_no', 'Z-' || extract(year from current_date) || '-0001', 'zakázka dostala číslo automaticky');

insert into job_work_items (company_id, job_id, description, qty, unit, unit_price) values (:'company_a', :'job_a', 'Čištění + nátěr', 180, 'm²', 250);
insert into job_materials (company_id, job_id, description, qty_planned, unit, purchase_price, sale_price) values
  (:'company_a', :'job_a', 'Barva', 60, 'l', 160, 220) returning id as mat_a \gset
insert into job_labor (company_id, job_id, employee_id, qty_planned, unit, rate) values (:'company_a', :'job_a', :'emp_a', 3, 'den', 2500);

select t_fails(format($q$insert into jobs (company_id, title, date_from, date_to) values (%L, 'x', '2026-12-05', '2026-12-01')$q$, :'company_a'),
  'termín „do“ nesmí být před „od“');

-- ---------- firma B ----------
select t_login('00000000-0000-0000-0000-00000000000b');
select register_company('Firma B', '27074358', null, null, null, null, false) as company_b \gset
insert into clients (company_id, kind, name) values (:'company_b', 'company', 'Klient B') returning id as client_b \gset
insert into jobs (company_id, title, client_id) values (:'company_b', 'Zakázka B', :'client_b') returning id as job_b \gset

-- ---------- B nevidí nic z A ----------
select t_eq((select count(*) from companies where id = :'company_a'), 0, 'B nevidí firmu A');
select t_eq((select count(*) from jobs where company_id = :'company_a'), 0, 'B nevidí zakázky A');
select t_eq((select count(*) from jobs where id = :'job_a'), 0, 'B nevidí zakázku A ani podle ID (přímá URL)');
select t_eq((select count(*) from clients where company_id = :'company_a'), 0, 'B nevidí klienty A');
select t_eq((select count(*) from employees), 0, 'B nevidí zaměstnance A');
select t_eq((select count(*) from job_work_items), 0, 'B nevidí položky prací A');
select t_eq((select count(*) from job_materials), 0, 'B nevidí materiály A');
select t_eq((select count(*) from memberships where company_id = :'company_a'), 0, 'B nevidí uživatele A');
select t_eq((select count(*) from worker_jobs()), 0, 'B nevidí zakázky A ani přes pohled pracovníka');
select t_eq((select count(*) from jobs), 1, 'B vidí jen svou jednu zakázku');

select t_eq(t_affected(format('update jobs set title = %L where id = %L', 'hack', :'job_a')), 0, 'B nemůže přepsat zakázku A');
select t_eq(t_affected(format('delete from clients where id = %L', :'client_a')), 0, 'B nemůže smazat klienta A');
select t_fails(format($q$insert into jobs (company_id, title) values (%L, 'podvrh')$q$, :'company_a'), 'B nemůže založit zakázku do firmy A');
select t_fails(format($q$insert into job_work_items (company_id, job_id, description, qty, unit, unit_price) values (%L, %L, 'x', 1, 'ks', 1)$q$, :'company_b', :'job_a'),
  'B nemůže přivěsit položku ke své firmě, ale k zakázce A');
select t_fails(format($q$insert into memberships (company_id, user_id, role) values (%L, %L, 'owner')$q$, :'company_a', '00000000-0000-0000-0000-00000000000b'),
  'B se nemůže sám přidat do firmy A');
select t_eq(t_affected(format('update companies set name = %L where id = %L', 'hack', :'company_a')), 0, 'B nemůže přejmenovat firmu A');

select t_fails(format($q$select save_job(%L, '{"title":"podvrh","vat_mode":"standard","vat_rate":21}'::jsonb)$q$, :'company_a'), 'B nemůže přes save_job zapsat do firmy A');
select t_fails(format($q$select save_job(%L, jsonb_build_object('id', %L, 'title', 'x', 'vat_mode', 'standard', 'vat_rate', 21))$q$, :'company_b', :'job_a'),
  'B nemůže přes save_job přepsat zakázku A ani se svou firmou');

-- ---------- cizí uživatel bez firmy a nepřihlášený ----------
select t_login('00000000-0000-0000-0000-0000000000ff');
select t_eq((select count(*) from jobs), 0, 'cizí uživatel nevidí žádné zakázky');
select t_eq((select count(*) from companies), 0, 'cizí uživatel nevidí žádné firmy');
select t_login(null);
select t_eq((select count(*) from clients), 0, 'nepřihlášený nevidí nic');
reset role;
set role anon;
select t_fails('select * from jobs', 'anonymní role nemá k tabulkám přístup');
select t_eq((select count(*) from plans where is_public and id = 'zkusebni'), 1, 'anonymní návštěvník vidí veřejný zkušební tarif');
reset role;
set role authenticated;

-- ---------- pracovník A: jen přiřazené zakázky, bez cen ----------
select t_login('00000000-0000-0000-0000-0000000000a2');
select t_eq((select count(*) from worker_jobs()), 1, 'pracovník vidí jen zakázku, na kterou je přiřazený');
select t_eq((select count(*) from worker_jobs() where client_name is not null or client_phone is not null), 0, 'pracovník nevidí jméno ani telefon zákazníka');
select t_eq((select count(*) from jobs), 0, 'pracovník nemá přístup k tabulce zakázek s cenami');
select t_eq((select count(*) from job_materials), 0, 'pracovník nevidí nákupní a prodejní ceny');
select t_eq((select count(*) from employees), 0, 'pracovník nevidí sazby zaměstnanců');
select t_eq((select count(*) from clients), 0, 'pracovník nevidí adresář klientů');
select t_eq((select count(*) from documents), 0, 'pracovník nevidí nabídky ani faktury');
select t_fails(format($q$insert into documents (company_id, job_id, type, vat_mode, snapshot) values (%L, %L, 'quote', 'standard', '{"x":1}')$q$, :'company_a', :'job_a'), 'pracovník nemůže vystavit nabídku');
select t_fails(format($q$insert into jobs (company_id, title) values (%L, 'x')$q$, :'company_a'), 'pracovník nemůže zakládat zakázky');
-- fotky ze zakázky (tabulka attachments + úložiště files/<firma>/jobs/<zakázka>/…)
insert into storage.objects (bucket_id, name) values ('files', :'company_a' || '/jobs/' || :'job_a' || '/f1a2b3c4.jpg');
select t_eq((select count(*)::int from storage.objects where bucket_id = 'files' and name like :'company_a' || '/jobs/' || :'job_a' || '/%'), 1, 'pracovník nahraje fotku ke své zakázce');
select t_fails(format($q$insert into storage.objects (bucket_id, name) values ('files', %L)$q$, :'company_a' || '/jobs/' || :'job_a2' || '/f1a2b3c4.jpg'),
  'pracovník nenahraje fotku k cizí zakázce');
insert into attachments (company_id, job_id, kind, path, mime, size_bytes, created_by)
  values (:'company_a', :'job_a', 'photo_before', :'company_a' || '/jobs/' || :'job_a' || '/f1a2b3c4.jpg', 'image/jpeg', 1000, '00000000-0000-0000-0000-0000000000a2');
select t_eq((select count(*) from attachments where job_id = :'job_a'), 1, 'pracovník uloží a vidí fotku své zakázky');
select t_fails(format($q$insert into attachments (company_id, job_id, kind, path, mime, size_bytes, created_by) values (%L, %L, 'photo_after', %L, 'image/jpeg', 1, %L)$q$,
  :'company_a', :'job_a2', :'company_a' || '/jobs/' || :'job_a2' || '/x.jpg', '00000000-0000-0000-0000-0000000000a2'), 'pracovník nepřidá fotku k nepřiřazené zakázce');
select t_fails(format($q$insert into attachments (company_id, job_id, kind, path, mime, size_bytes, created_by) values (%L, %L, 'receipt', %L, 'image/jpeg', 1, %L)$q$,
  :'company_a', :'job_a', :'company_a' || '/jobs/' || :'job_a' || '/y.jpg', '00000000-0000-0000-0000-0000000000a2'), 'pracovník nepřidá účtenku, jen fotky před a po');
select t_eq(t_affected(format('delete from attachments where job_id = %L', :'job_a')), 0, 'pracovník fotky nemaže');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_eq((select count(*) from attachments where job_id = :'job_a'), 0, 'cizí firma fotky nevidí');
select t_eq((select count(*)::int from storage.objects where bucket_id = 'files' and name like :'company_a' || '/jobs/%'), 0, 'cizí firma soubory fotek nevidí');
select t_login('00000000-0000-0000-0000-0000000000a2');

-- ---------- komunikátor u zakázky (095) ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
insert into job_messages (company_id, job_id, body) values (:'company_a', :'job_a', 'Zítra v 7:00 na místě, klíče u souseda.');
select t_eq((select jsonb_array_length(job_thread(:'job_a'))), 1, 'správce vidí svou zprávu ve vláknu zakázky');
insert into job_messages (company_id, job_id, body) values (:'company_a', :'job_a', 'Ještě vezmi žebřík.');
reset role;
select t_eq((select count(*)::int from app.email_log where kind = 'job_message' and to_email = 'pracovnik-a@test.cz'), 1,
  'pracovník dostane e-mail o nové zprávě – jen jeden za půl hodiny');
select t_eq((select count(*)::int from app.email_log where kind = 'job_message' and to_email <> 'pracovnik-a@test.cz'), 0,
  'zprávu správce nedostane e-mailem nikdo jiný než přiřazený pracovník');
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000000a2');
select t_eq((select unread from job_unread(:'company_a') where job_id = :'job_a'), 2, 'pracovník má 2 nepřečtené zprávy');
select t_text((select job_thread(:'job_a') -> 0 ->> 'author'), 'Vedoucí', 'pracovník vidí autora bez e-mailu');
select t_eq((select unread from job_unread(:'company_a') where job_id = :'job_a'), 0, 'otevřením vlákna jsou zprávy přečtené');
insert into job_messages (company_id, job_id, kind, body) values (:'company_a', :'job_a', 'work', 'Hotová první vrstva, zítra druhá.');
insert into storage.objects (bucket_id, name) values ('files', :'company_a' || '/jobs/' || :'job_a' || '/doc1.jpg');
insert into attachments (company_id, job_id, kind, path, mime, size_bytes, created_by)
  values (:'company_a', :'job_a', 'photo_doc', :'company_a' || '/jobs/' || :'job_a' || '/doc1.jpg', 'image/jpeg', 1000, '00000000-0000-0000-0000-0000000000a2')
  returning id as doc_att \gset
insert into job_messages (company_id, job_id, kind, attachment_id) values (:'company_a', :'job_a', 'photo', :'doc_att');
select t_text((select job_thread(:'job_a') -> -1 #>> '{photo,kind}'), 'photo_doc', 'pracovník pošle fotku dokumentace do vlákna');
select t_fails(format($q$insert into job_messages (company_id, job_id, body) values (%L, %L, 'x')$q$, :'company_a', :'job_a2'), 'pracovník nepíše k nepřiřazené zakázce');
select t_fails(format('select job_thread(%L)', :'job_a2'), 'pracovník nečte vlákno nepřiřazené zakázky');
select t_fails(format($q$insert into job_messages (company_id, job_id, body, author_id) values (%L, %L, 'x', %L)$q$, :'company_a', :'job_a', '00000000-0000-0000-0000-00000000000a'),
  'zprávu nejde podvrhnout za jiného autora');
select t_eq(t_affected(format('delete from job_messages where job_id = %L', :'job_a')), 0, 'pracovník zprávy nemaže');
select t_fails(format($q$insert into job_messages (company_id, job_id, kind, attachment_id) values (%L, %L, 'photo', %L)$q$, :'company_a', :'job_a2', :'doc_att'),
  'fotku nejde připojit k jiné zakázce');
reset role;
select t_eq((select count(*)::int from app.email_log where kind = 'job_message' and to_email in ('majitel-a@test.cz', 'kancelar-a@test.cz')), 2,
  'zprávu pracovníka dostane e-mailem majitel i kancelář (jednou)');
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000000a1');
select t_eq((select unread from job_unread(:'company_a') where job_id = :'job_a'), 4, 'kancelář vidí nepřečtené zprávy pracovníka i vedoucího');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_eq((select count(*) from job_messages), 0, 'cizí firma zprávy nevidí');
select t_fails(format('select job_thread(%L)', :'job_a'), 'cizí firma vlákno neotevře');
select t_eq((select count(*) from job_unread(:'company_a')), 0, 'cizí firma nepřečtené cizí firmy nevidí');
select t_fails(format($q$insert into job_messages (company_id, job_id, body) values (%L, %L, 'x')$q$, :'company_a', :'job_a'), 'cizí firma do vlákna nepíše');
select t_login('00000000-0000-0000-0000-0000000000a2');

-- ---------- uložení zakázky jedním voláním ----------
select t_login('00000000-0000-0000-0000-00000000000a');
select save_job(:'company_a', jsonb_build_object(
  'title', 'Fasáda Dvořák', 'vat_mode', 'standard', 'vat_rate', 21, 'new_client_name', 'Eva Dvořáková',
  'date_from', '2026-12-10', 'date_to', '2026-12-12', 'discount_kind', 'percent', 'discount_value', '10',
  'work', jsonb_build_array(jsonb_build_object('description', 'Nátěr fasády', 'qty', '120.5', 'unit', 'm²', 'unit_price', '310')),
  'materials', jsonb_build_array(jsonb_build_object('description', 'Barva', 'qty_planned', '40', 'unit', 'l', 'purchase_price', '150', 'sale_price', '210', 'billable', true)),
  'labor', jsonb_build_array(jsonb_build_object('employee_id', :'emp_a', 'qty_planned', '3', 'unit', 'den', 'rate', '2500')),
  'expenses', jsonb_build_array(jsonb_build_object('description', 'Plošina', 'qty_planned', '3', 'unit_price', '3000'))
)) as saved_job \gset
select t_eq((select count(*) from job_work_items where job_id = :'saved_job'), 1, 'save_job uložil práce');
select t_eq((select count(*) from clients where name = 'Eva Dvořáková'), 1, 'save_job založil nového klienta');
select save_job(:'company_a', jsonb_build_object('id', :'saved_job', 'title', 'Fasáda Dvořák – upraveno', 'vat_mode', 'standard', 'vat_rate', 12,
  'work', jsonb_build_array(jsonb_build_object('description', 'A', 'qty', '1', 'unit', 'ks', 'unit_price', '1'), jsonb_build_object('description', 'B', 'qty', '2', 'unit', 'ks', 'unit_price', '2')))) \g /dev/null
select t_eq((select count(*) from job_work_items where job_id = :'saved_job'), 2, 'úprava zakázky nahradila řádky');
select t_eq((select count(*) from job_materials where job_id = :'saved_job'), 0, 'odebrané sekce se smazaly');
select t_text((select title from jobs where id = :'saved_job'), 'Fasáda Dvořák – upraveno', 'hlavička zakázky se přepsala');

-- ---------- doklady: číslování bez mezer, vystavený doklad je zamčený ----------
select t_login('00000000-0000-0000-0000-0000000000a1');  -- kancelář A
select t_fails(format($q$insert into documents (company_id, client_id, type, vat_mode, status, number) values (%L, %L, 'invoice', 'standard', 'issued', 'FV-1')$q$,
  :'company_a', :'client_a'), 'doklad nejde založit rovnou jako vystavený s vlastním číslem');

insert into documents (company_id, job_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'job_a', :'client_a', 'invoice', 'standard', 65184, '{"lines":[]}') returning id as inv1 \gset
insert into documents (company_id, job_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'job_a', :'client_a', 'invoice', 'standard', 1000, '{"lines":[]}') returning id as inv2 \gset
select t_text(issue_document(:'inv1', '2026-11-22'), 'FV-2026-001', 'první faktura FV-2026-001');
select t_text(issue_document(:'inv2', '2026-11-23'), 'FV-2026-002', 'druhá faktura navazuje bez mezery');
select t_text((select due_date::text from documents where id = :'inv1'), '2026-12-06', 'splatnost podle nastavení firmy (14 dní)');
select t_text((select taxable_date::text from documents where id = :'inv1'), '2026-11-22', 'DUZP doplněno');
select t_fails(format('select issue_document(%L)', :'inv1'), 'vystavený doklad nejde vystavit znovu');

-- ruční číslo faktury (jiný rok, ať neovlivní řadu 2026 v dalších testech)
insert into documents (company_id, job_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'job_a', :'client_a', 'invoice', 'standard', 1000, '{"lines":[]}') returning id as man1 \gset
insert into documents (company_id, job_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'job_a', :'client_a', 'invoice', 'standard', 1000, '{"lines":[]}') returning id as man2 \gset
insert into documents (company_id, job_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'job_a', :'client_a', 'invoice', 'standard', 1000, '{"lines":[]}') returning id as man3 \gset
select t_fails(format($q$select issue_document(%L, '2027-01-10', 'FV 2027 1')$q$, :'man1'), 'ruční číslo s mezerou neprojde');
select t_fails(format($q$select issue_document(%L, '2027-01-10', 'FV-ABC')$q$, :'man1'), 'ruční číslo bez číslic neprojde');
select t_fails(format($q$select issue_document(%L, '2027-01-10', '12345678901')$q$, :'man1'), 'ruční číslo s víc než 10 číslicemi neprojde');
select t_text(issue_document(:'man1', '2027-01-10', ' FV-2027-045 '), 'FV-2027-045', 'ruční číslo faktury se použije (bez mezer okolo)');
select t_fails(format($q$select issue_document(%L, '2027-01-11', 'FV-2027-045')$q$, :'man2'), 'stejné ruční číslo podruhé neprojde');
select t_text(issue_document(:'man2', '2027-01-11'), 'FV-2027-046', 'automatická řada pokračuje za ručním číslem');
select t_text(issue_document(:'man3', '2027-01-12', 'STARA/77'), 'STARA/77', 'ruční číslo mimo formát řady');
select t_fails(format('delete from documents where id = %L', :'inv1'), 'vystavený doklad nejde smazat');
select t_fails(format($q$update documents set total_due = 1 where id = %L$q$, :'inv1'), 'vystavenou fakturu nejde přepsat');
select t_eq(t_affected(format($q$update documents set status = 'paid' where id = %L$q$, :'inv1')), 1, 'vystavenou fakturu jde označit jako zaplacenou');

-- cenová nabídka: vlastní řada CN, může být i bez klienta, platnost 30 dní, po vystavení zamčená
insert into documents (company_id, job_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'job_a', 'quote', 'standard', 65184, '{"kind":"quote","lines":[{"description":"Nátěr"}]}') returning id as cn1 \gset
select t_text(issue_document(:'cn1', '2026-11-22'), 'CN-2026-001', 'cenová nabídka má vlastní řadu CN');
select t_text((select valid_until::text from documents where id = :'cn1'), '2026-12-22', 'nabídka platí 30 dní');
select t_fails(format($q$update documents set snapshot = '{}' where id = %L$q$, :'cn1'), 'vystavenou nabídku nejde přepsat');
select t_fails(format('delete from documents where id = %L', :'cn1'), 'vystavenou nabídku nejde smazat');
insert into documents (company_id, type, vat_mode, snapshot) values (:'company_a', 'quote', 'standard', '{}') returning id as cn_empty \gset
select t_fails(format('select issue_document(%L)', :'cn_empty'), 'nabídku bez obsahu nejde vystavit');
select t_eq(t_affected(format('delete from documents where id = %L', :'cn_empty')), 1, 'koncept nabídky jde smazat');

-- odečet zálohy
insert into documents (company_id, job_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'job_a', :'client_a', 'advance', 'standard', 9000, '{"lines":[]}') returning id as zf \gset
select t_text(issue_document(:'zf', '2026-11-22'), 'ZF-2026-001', 'zálohová faktura má vlastní řadu ZF');
insert into documents (company_id, job_id, client_id, type, vat_mode, snapshot)
  values (:'company_a', :'job_a', :'client_a', 'invoice', 'standard', '{"lines":[]}') returning id as inv3 \gset
select t_fails(format($q$insert into advance_deductions (company_id, invoice_id, advance_id, base, vat, vat_rate) values (%L, %L, %L, 7438.02, 1561.98, 21)$q$,
  :'company_a', :'inv3', :'zf'), 'nezaplacenou zálohu nejde odečíst');
update documents set status = 'paid' where id = :'zf';
insert into advance_deductions (company_id, invoice_id, advance_id, base, vat, vat_rate) values (:'company_a', :'inv3', :'zf', 7438.02, 1561.98, 21);
insert into documents (company_id, job_id, client_id, type, vat_mode, snapshot)
  values (:'company_a', :'job_a', :'client_a', 'invoice', 'standard', '{"lines":[]}') returning id as inv4 \gset
select t_fails(format($q$insert into advance_deductions (company_id, invoice_id, advance_id, base, vat, vat_rate) values (%L, %L, %L, 1, 0, 21)$q$,
  :'company_a', :'inv4', :'zf'), 'jednu zálohu nejde odečíst dvakrát');

-- platba a daňový doklad k přijaté platbě (postup aplikace: platba → stav zaplaceno → DDPP k záloze)
select t_eq(t_affected(format($q$insert into payments (company_id, document_id, paid_on, amount, method) values (%L, %L, '2026-11-20', 9000, 'bank')$q$,
  :'company_a', :'zf')), 1, 'kancelář zapíše platbu zálohy');
select t_fails(format($q$insert into documents (company_id, job_id, client_id, type, vat_mode, snapshot) values (%L, %L, %L, 'ddpp', 'standard', '{"kind":"ddpp"}')$q$,
  :'company_a', :'job_a', :'client_a'), 'DDPP bez vazby na zálohu nejde založit');
insert into documents (company_id, job_id, client_id, type, vat_mode, total_due, taxable_date, related_document_id, snapshot)
  values (:'company_a', :'job_a', :'client_a', 'ddpp', 'standard', 9000, '2026-11-20', :'zf', '{"kind":"ddpp"}') returning id as dd1 \gset
select t_text(issue_document(:'dd1', '2026-11-22'), 'DD-2026-001', 'DDPP má vlastní řadu DD');
select t_text((select taxable_date::text from documents where id = :'dd1'), '2026-11-20', 'DUZP na DDPP je den přijetí platby');
select t_eq((select count(*)::int from documents where id = :'dd1' and due_date is null), 1, 'DDPP nemá splatnost');
insert into documents (company_id, job_id, client_id, type, vat_mode, total_due, taxable_date, snapshot)
  values (:'company_a', :'job_a', :'client_a', 'invoice_non_payer', 'non_payer', 1000, '2026-11-21', '{"kind":"invoice"}') returning id as np1 \gset
select t_text(issue_document(:'np1', '2026-11-22'), '2026001', 'faktura neplátce má řadu 2026001');
select t_text((select taxable_date::text from documents where id = :'np1'), '2026-11-21', 'zvolené DUZP zůstane');
-- neplátce smí nezaplacenou fakturu smazat (číslo se uvolní, je-li poslední); plátce ne
insert into documents (company_id, job_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'job_a', :'client_a', 'invoice_non_payer', 'non_payer', 500, '{"kind":"invoice"}') returning id as np2 \gset
select t_text(issue_document(:'np2', '2026-11-22'), '2026002', 'druhá faktura neplátce 2026002');
select t_fails(format('delete from documents where id = %L', :'np2'), 'vystavenou fakturu nejde smazat přímo (jen funkcí delete_invoice)');
select t_fails(format('select delete_invoice(%L)', :'inv1'), 'zaplacenou fakturu plátce DPH nejde smazat');
select t_fails(format('select delete_invoice(%L)', :'man3'), 'fakturu plátce s ručním číslem mimo řadu nejde smazat');
-- plátce DPH smí smazat jen POSLEDNÍ fakturu v řadě (rok 2028, ať neovlivní ostatní řady)
insert into documents (company_id, job_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'job_a', :'client_a', 'invoice', 'standard', 1000, '{"lines":[]}') returning id as pl1 \gset
insert into documents (company_id, job_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'job_a', :'client_a', 'invoice', 'standard', 1000, '{"lines":[]}') returning id as pl2 \gset
select t_text(issue_document(:'pl1', '2028-02-01'), 'FV-2028-001', 'plátce: faktura 2028/1');
select t_text(issue_document(:'pl2', '2028-02-02'), 'FV-2028-002', 'plátce: faktura 2028/2');
select t_eq(invoice_deletable(:'pl1')::int, 0, 'plátce: starší fakturu tlačítko smazat nenabídne');
select t_eq(invoice_deletable(:'pl2')::int, 1, 'plátce: poslední fakturu tlačítko smazat nabídne');
select t_fails(format('select delete_invoice(%L)', :'pl1'), 'plátce: fakturu, která není poslední v řadě, nejde smazat');
select t_text((delete_invoice(:'pl2')->>'number'), 'FV-2028-002', 'plátce: poslední nezaplacenou fakturu jde smazat');
select t_eq(invoice_deletable(:'pl1')::int, 1, 'plátce: po smazání je poslední zase předchozí faktura');
insert into documents (company_id, job_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'job_a', :'client_a', 'invoice', 'standard', 1000, '{"lines":[]}') returning id as pl3 \gset
select t_text(issue_document(:'pl3', '2028-02-03'), 'FV-2028-002', 'plátce: číslo smazané faktury se použije znovu (bez díry)');
-- plná kontrola: zrušit zaplacení a stornovat
insert into payments (company_id, document_id, paid_on, amount, method) values (:'company_a', :'pl3', '2028-02-04', 1000, 'bank');
update documents set status = 'paid' where id = :'pl3';
select t_fails(format('select cancel_invoice(%L)', :'pl3'), 'zaplacenou fakturu nejde stornovat');
select t_fails(format('select delete_invoice(%L)', :'pl3'), 'zaplacenou fakturu nejde smazat');
select t_text((unmark_paid(:'pl3')->>'number'), 'FV-2028-002', 'zaplacení faktury jde zrušit');
select t_text((select status from documents where id = :'pl3'), 'issued', 'po zrušení zaplacení čeká faktura na platbu');
select t_eq((select count(*)::int from payments where document_id = :'pl3'), 0, 'zrušením zaplacení zmizí platba');
select t_fails(format('select unmark_paid(%L)', :'pl3'), 'nezaplacené faktuře nejde zrušit zaplacení');
select t_text((cancel_invoice(:'pl1')->>'number'), 'FV-2028-001', 'plátce: starší fakturu jde stornovat');
select t_text((select status from documents where id = :'pl1'), 'canceled', 'stornovaná faktura má stav stornováno a číslo zůstane');
select t_fails(format('select cancel_invoice(%L)', :'pl1'), 'stornovanou fakturu nejde stornovat znovu');
select t_fails(format('select unmark_paid(%L)', :'np2'), 'neplátce: nezaplacené faktuře nejde zrušit zaplacení');
select t_text((delete_invoice(:'np2')->>'number'), '2026002', 'nezaplacenou fakturu neplátce jde smazat');
select t_eq((select count(*)::int from documents where id = :'np2'), 0, 'smazaná faktura zmizela');
insert into documents (company_id, job_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'job_a', :'client_a', 'invoice_non_payer', 'non_payer', 500, '{"kind":"invoice"}') returning id as np3 \gset
select t_text(issue_document(:'np3', '2026-11-23'), '2026002', 'číslo smazané poslední faktury se použije znovu (bez díry)');

-- ---------- role ve firmě ----------
select t_fails(format($q$insert into memberships (company_id, user_id, role) values (%L, %L, 'owner')$q$, :'company_a', '00000000-0000-0000-0000-0000000000ff'),
  'kancelář nemůže přidávat uživatele (jen majitel)');
select t_eq(t_affected(format($q$update companies set name = 'x' where id = %L$q$, :'company_a')), 0, 'kancelář nemůže měnit nastavení firmy');
select t_eq((select count(*) from audit_log), 0, 'audit log vidí jen majitel');

select t_login('00000000-0000-0000-0000-00000000000a');  -- majitel A
select t_eq(t_affected(format($q$delete from memberships where company_id = %L and role = 'owner'$q$, :'company_a')), 0, 've firmě musí zůstat majitel (sám sebe neodebere)');
select t_eq(((select count(*) from audit_log where table_name = 'documents') > 0)::int, 1, 'změny dokladů jsou v audit logu');

-- pozvánka
select t_eq((select count(*)::int from pg_proc where proname = 'create_invitation'), 0, 'stará funkce create_invitation (vracela token) je zrušená');
select t_fails(format($q$insert into invitations (company_id, email, role, token_hash, invited_by) values (%L, 'cizi@test.cz', 'office', 'x', %L)$q$,
  :'company_a', '00000000-0000-0000-0000-00000000000a'), 'pozvánku nejde založit přímým zápisem (obešlo by e-mail i limity)');
reset role;
select 'pozvanka-test-' || md5(random()::text) as token \gset
insert into invitations (company_id, email, role, token_hash, invited_by)
values (:'company_a', 'cizi@test.cz', 'office', encode(extensions.digest(:'token', 'sha256'), 'hex'), '00000000-0000-0000-0000-00000000000a');
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000000ff');
select t_fails(format('select accept_invitation(%L)', 'spatny-kod'), 'neplatný kód pozvánky neprojde');
select t_text(accept_invitation(:'token')::text, :'company_a', 'pozvaný kolega se přidal do firmy A');
select t_eq((select count(*) from jobs), 3, 'pozvaný kolega (kancelář) teď vidí zakázky A');
select t_eq((select count(*) from jobs where company_id = :'company_b'), 0, '…ale pořád ne zakázky B');
select t_fails(format('select accept_invitation(%L)', :'token'), 'pozvánku nejde použít dvakrát');

-- ---------- pojistky ----------
select t_login('00000000-0000-0000-0000-00000000000a');
select t_fails(format($q$update companies set read_only = true where id = %L$q$, :'company_a'), 'majitel si nemůže sám přepnout režim jen pro čtení');
select t_eq(t_affected(format($q$update companies set invoice_theme = 'zelena', iban = 'CZ6508000000192000145399', payment_terms_days = 21 where id = %L$q$, :'company_a')), 1, 'majitel mění nastavení firmy (barva, účet, splatnost)');
select t_fails(format($q$update companies set invoice_theme = 'ruzova' where id = %L$q$, :'company_a'), 'neznámou barvu dokladů databáze nepřijme');
select t_eq(t_affected(format($q$update companies set invoice_theme = 'vinova' where id = %L$q$, :'company_a')), 1, 'barvy dokladů: vínová jde uložit');
select t_eq(t_affected(format($q$update companies set invoice_theme = 'cervena' where id = %L$q$, :'company_a')), 1, 'barvy dokladů: červená jde uložit');
select t_eq(t_affected(format($q$update companies set invoice_theme = 'vinova:-2' where id = %L$q$, :'company_a')), 1, 'odstín dokladů: nejsvětlejší vínová jde uložit');
select t_fails(format($q$update companies set invoice_theme = 'vinova:3' where id = %L$q$, :'company_a'), 'neznámý odstín databáze nepřijme');
update companies set payment_terms_days = 14 where id = :'company_a';
select issue_document(:'inv3', '2026-11-24') \g /dev/null
select t_fails(format($q$delete from advance_deductions where advance_id = %L$q$, :'zf'), 'odečet zálohy na vystavené faktuře nejde odebrat');
select t_fails(format($q$update subscriptions set plan_id = 'bez_limitu' where company_id = %L$q$, :'company_a'), 'tarif si uživatel nemůže změnit sám');
reset role;
update subscriptions set plan_id = 'zakladni' where company_id = :'company_a';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a5', 'paty@test.cz'), ('00000000-0000-0000-0000-0000000000a6', 'sesty@test.cz');
insert into memberships (company_id, user_id, role) values (:'company_a', '00000000-0000-0000-0000-0000000000a5', 'worker');
select t_fails(format($q$insert into memberships (company_id, user_id, role) values (%L, %L, 'worker')$q$, :'company_a', '00000000-0000-0000-0000-0000000000a6'),
  'tarif Základní pustí nejvýš 5 uživatelů');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');

-- ---------- režim jen pro čtení (neuhrazené předplatné) ----------
reset role;
select t_login(null) \g /dev/null
update companies set read_only = true where id = :'company_a';
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_eq((select count(*) from jobs), 3, 'v režimu jen pro čtení data zůstávají vidět');
select t_fails(format($q$insert into clients (company_id, kind, name) values (%L, 'person', 'x')$q$, :'company_a'), 'v režimu jen pro čtení nejde zapisovat');
select t_eq(t_affected(format($q$update jobs set title = 'x' where id = %L$q$, :'job_a')), 0, 'v režimu jen pro čtení nejde měnit');

-- ---------- administrace provozovatele (/ssh) ----------
reset role;
select t_login(null) \g /dev/null
insert into auth.users (id, email, last_sign_in_at) values ('00000000-0000-0000-0000-0000000000ad', 'provozovatel@test.cz', now());
insert into app.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000ad');
insert into auth.sessions (user_id) values ('00000000-0000-0000-0000-00000000000b');
set role authenticated;

select t_login('00000000-0000-0000-0000-00000000000a');
select t_eq((select admin_whoami()::int), 0, 'majitel firmy není provozovatel');
select t_fails('select admin_overview()', 'majitel firmy nevidí analytiku provozovatele');
select t_fails('select * from admin_users()', 'majitel firmy nevidí seznam uživatelů');
select t_fails(format($q$select admin_record_payment(%L, 199, current_date, 'zakladni', 'month', 'x')$q$, :'company_a'), 'majitel si nemůže sám zapsat platbu');
select t_fails('select * from app.admin_actions', 'záznam zásahů není přímo čitelný');
select t_fails('select * from app.billing_payments', 'platby předplatného nejsou přímo čitelné');

select t_login('00000000-0000-0000-0000-0000000000ad');
select t_eq((select admin_whoami()::int), 1, 'provozovatel je poznaný');
select t_eq((select (admin_overview() ->> 'companies')::int), 2, 'analytika: počet firem');
select t_eq((select jsonb_array_length(admin_overview() -> 'weekly')), 12, 'analytika: registrace za 12 týdnů');
select t_eq((select count(*)::int from admin_companies('')), 2, 'seznam firem');
select t_eq((select count(*)::int from admin_companies('majitel-b')), 1, 'hledání firmy podle e-mailu majitele');
select t_eq((select jsonb_array_length(admin_company(:'company_a') -> 'members')), 5, 'detail firmy: členové');
select t_eq((select count(*)::int from jobs), 0, 'provozovatel nevidí zakázky firem přímo');

select admin_set_read_only(:'company_a', false, 'zaplaceno převodem') \g /dev/null
select t_eq((select count(*)::int from admin_companies('') where id = :'company_a' and not read_only), 1, 'provozovatel vypne režim jen pro čtení');
select t_fails(format($q$select admin_set_read_only(%L, true, '')$q$, :'company_a'), 'zásah bez důvodu nejde');

select t_text((select admin_record_payment(:'company_b', 199, current_date, 'zakladni', 'month', 'faktura 1')::text),
  ((current_date + interval '3 months')::date + interval '1 month')::date::text, 'platba během zkušebního období navazuje na jeho konec');
select t_text((select admin_record_payment(:'company_b', 199, current_date, 'zakladni', 'month', 'faktura 2')::text),
  ((current_date + interval '3 months')::date + interval '2 months')::date::text, 'další platba navazuje na konec období');
select t_text((select admin_billing() ->> 'mrr'), '199.00', 'měsíční příjem jen z placeného předplatného (A je ve zkušebním období)');
select t_fails(format($q$select admin_record_payment(%L, 100, current_date, 'beta', 'month', 'x')$q$, :'company_b'), 'beta se neplatí');

select t_fails(format($q$select admin_set_user_banned('00000000-0000-0000-0000-0000000000ad', true, 'test')$q$), 'provozovatel nezablokuje sám sebe');
select admin_set_user_banned('00000000-0000-0000-0000-00000000000b', true, 'zneužití') \g /dev/null
select t_eq((select count(*)::int from admin_users('majitel-b') where banned), 1, 'uživatel je zablokovaný');
select admin_set_user_banned('00000000-0000-0000-0000-00000000000b', false, 'omyl') \g /dev/null
select t_eq((select count(*)::int from admin_users('majitel-b') where banned), 0, 'uživatel je odblokovaný');
select t_eq((select count(*)::int from admin_users('majitel-b') u, jsonb_array_elements(u.companies) c
  where c ->> 'plan' is not null and c ->> 'status' = 'active'), 1, 'seznam uživatelů ukáže tarif firmy');
select t_eq((select count(*)::int from admin_users('majitel-b') u, jsonb_array_elements(u.companies) c
  where c ->> 'plan_id' = 'zakladni'), 1, 'seznam uživatelů vrací plan_id pro formulář tarifu');
select t_eq((select count(*)::int from admin_actions_recent(50)), 5, 'každý zásah je v záznamu (režim, 2 platby, blokace, odblokování)');

reset role;
select t_eq((select count(*)::int from auth.sessions where user_id = '00000000-0000-0000-0000-00000000000b'), 0, 'zablokování ukončí přihlášení');
-- ---------- zkušební období (pilotní provoz 3 měsíce) jednou na IČO ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000000ff');
select t_fails($q$select register_company('Bez IČO', null)$q$, 'firmu bez IČO založit nejde');
select t_fails($q$select register_company('Krátké IČO', '123')$q$, 'IČO musí mít 8 číslic');
select t_eq((select (trial_for_ico('12345679') ->> 'used')::boolean::int), 0, 'nové IČO má zkušební období volné');
select register_company('Nová firma', '12345679') as trial1 \gset
select t_text((select my_subscription(:'trial1') ->> 'period_end'), (current_date + interval '3 months')::date::text, 'nová firma má 3 měsíce zdarma (pilotní provoz)');
select t_eq((select (trial_for_ico('12345679') ->> 'used')::boolean::int), 1, 'po založení je období pro IČO čerpané');
select t_eq(t_affected(format($q$insert into clients (company_id, kind, name) values (%L, 'person', 'Zkušební klient')$q$, :'trial1')), 1, 've zkušebním období jde zapisovat');

-- stejné IČO znovu (jiný účet nebo e-mail): dostane jen zbytek původního období
select t_login('00000000-0000-0000-0000-00000000000b');
select register_company('Stejná firma jiný e-mail', '12345679') as trial2 \gset
select t_text((select my_subscription(:'trial2') ->> 'period_end'), (current_date + interval '3 months')::date::text, 'druhá registrace IČO nedostane nové období');

-- po vyčerpání: nová registrace stejného IČO už zdarma nic nedostane a nejde zapisovat
reset role;
update app.trial_claims set trial_end = current_date - 5, claimed_at = now() - interval '35 days' where ico = '12345679';
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000000a1');
select register_company('Potřetí stejné IČO', '12345679') as trial3 \gset
select t_eq((select (my_subscription(:'trial3') ->> 'ok')::boolean::int), 0, 'vyčerpané IČO: bez zkušebního období');
select t_eq((select (trial_for_ico('12345679') ->> 'active')::boolean::int), 0, 'formulář pozná, že období je vyčerpané');
select t_fails(format($q$insert into clients (company_id, kind, name) values (%L, 'person', 'x')$q$, :'trial3'), 'po vyčerpání zkušebního období nejde zapisovat');
select t_eq((select count(*)::int from companies where id = :'trial3'), 1, 'data firmy zůstávají vidět');
reset role;
select t_eq((select count(*)::int from app.trial_claims where ico = '12345679'), 1, 'jedno IČO = jeden záznam zkušebního období');

-- ---------- registrace bez potvrzovacího e-mailu ----------
set role anon;
select t_login(null) \g /dev/null
select signup_with_password('  Novy.Remeslnik@Example.CZ ', 'tajneheslo123') as new_user \gset
reset role;
select t_text((select email from auth.users where id = :'new_user'), 'novy.remeslnik@example.cz', 'registrace: e-mail uložený malými písmeny');
select t_eq((select count(*)::int from auth.users where id = :'new_user' and email_confirmed_at is not null), 1, 'registrace: účet je rovnou aktivní');
select t_eq((select count(*)::int from auth.users where id = :'new_user' and encrypted_password = extensions.crypt('tajneheslo123', encrypted_password)), 1, 'registrace: heslo je zašifrované a ověřitelné');
select t_eq((select count(*)::int from auth.users where id = :'new_user' and encrypted_password like '$2a$%'), 1, 'registrace: heslo ve formátu bcrypt jako Supabase');
select t_eq((select count(*)::int from auth.identities where user_id = :'new_user' and provider = 'email' and provider_id = :'new_user'), 1, 'registrace: založená identita e-mail');
select t_eq((select count(*)::int from auth.users where id = :'new_user' and confirmation_token = '' and recovery_token = ''), 1, 'registrace: tokeny jsou prázdné, ne NULL');
set role anon;
select t_fails($q$select signup_with_password('novy.remeslnik@example.cz', 'jineheslo99')$q$, 'stejný e-mail nejde registrovat dvakrát');
select t_fails($q$select signup_with_password('NOVY.remeslnik@example.cz', 'jineheslo99')$q$, 'ani s jinými velkými písmeny');
select t_fails($q$select signup_with_password('neplatny-email', 'tajneheslo123')$q$, 'neplatný e-mail neprojde');
select t_fails($q$select signup_with_password('kratke@example.cz', 'kratke')$q$, 'krátké heslo neprojde');
select t_fails('select * from auth.users', 'anonym nevidí uživatele');
reset role;

-- ---------- potvrzení e-mailu (010) ----------
select t_eq((select count(*)::int from app.unverified_users where user_id = :'new_user'), 1, 'nový účet čeká na potvrzení e-mailu');
select t_eq((select count(*)::int from app.unverified_users where user_id = '00000000-0000-0000-0000-00000000000a'), 0, 'účty založené dřív platí jako potvrzené');
select t_eq((select count(*)::int from app.email_log where to_email = 'novy.remeslnik@example.cz' and error like 'chybí klíč%'), 1, 'bez klíče Resend se e-mail jen zapíše do logu');
select t_eq((select count(*)::int from net._test_requests where url like 'https://api.resend.com%'), 0, 'bez klíče se nic neodeslalo');

insert into vault.secrets (name, secret) values ('resend_api_key', 're_test_1234567890');
set role anon;
select signup_with_password('overit@example.cz', 'tajneheslo123') as ver_user \gset
reset role;
select t_text((select url from net._test_requests order by id desc limit 1), 'https://api.resend.com/emails', 'e-mail jde přes Resend');
select t_text((select headers ->> 'Authorization' from net._test_requests order by id desc limit 1), 'Bearer re_test_1234567890', 'klíč z trezoru v hlavičce');
select t_text((select body -> 'to' ->> 0 from net._test_requests order by id desc limit 1), 'overit@example.cz', 'e-mail jde na registrovanou adresu');
select t_text((select body ->> 'from' from net._test_requests order by id desc limit 1), 'iRemeslo.cz <info@iremeslo.cz>', 'odesílatel info@iremeslo.cz');
select t_eq((select count(*)::int from net._test_requests where body ->> 'html' like '%logo-email.png%' and body ->> 'subject' like 'Potvrďte%'), 1, 'český e-mail s logem čitelným i v tmavém režimu');
select substring((select body ->> 'html' from net._test_requests order by id desc limit 1) from 'https://www\.iremeslo\.cz/overeni\?t=([0-9a-f]{64})') as ver_token \gset
select t_eq(length(:'ver_token'), 64, 'odkaz vede na www.iremeslo.cz/overeni s tokenem');
select t_eq((select count(*)::int from app.email_verifications where token_hash = :'ver_token'), 0, 'token se neukládá v čitelné podobě');

set role authenticated;
select t_login(:'ver_user');
select t_eq((select (my_email_status() ->> 'verified')::boolean::int), 0, 'stav: e-mail nepotvrzený');
select t_fails('select resend_verification()', 'znovu poslat jde až za 2 minuty');
reset role;
update app.email_verifications set created_at = now() - interval '3 minutes' where user_id = :'ver_user';
set role authenticated;
select t_text((select resend_verification() ->> 'sent'), 'true', 'po 2 minutách jde e-mail poslat znovu');
select t_fails('select * from app.email_verifications', 'tokeny nejsou přímo čitelné');
select t_fails('delete from app.unverified_users', 'potvrzení nejde obejít smazáním záznamu');

-- nepotvrzený majitel: nabídku vystaví, fakturu ne
select t_login('00000000-0000-0000-0000-00000000000b');
reset role;
insert into app.unverified_users (user_id, email) values ('00000000-0000-0000-0000-00000000000b', 'majitel-b@test.cz');
set role authenticated;
insert into clients (company_id, kind, name) values (:'trial2', 'person', 'Zákazník') returning id as ver_client \gset
insert into documents (company_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'trial2', :'ver_client', 'invoice_non_payer', 'standard', 1000, '{"lines":[]}') returning id as ver_inv \gset
insert into documents (company_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'trial2', :'ver_client', 'quote', 'standard', 1000, '{"kind":"quote","lines":[{"description":"x"}]}') returning id as ver_quote \gset
select t_fails(format('select issue_document(%L)', :'ver_inv'), 'bez potvrzeného e-mailu nejde vystavit fakturu');
select t_text(left(issue_document(:'ver_quote'), 3), 'CN-', 'nabídku jde vystavit i bez potvrzení');

-- odkaz z e-mailu (bez přihlášení)
set role anon;
select t_login(null) \g /dev/null
select t_text((select confirm_email(case when left(:'ver_token', 2) = '00' then 'ff' else '00' end || right(:'ver_token', 62)) ->> 'ok'), 'false', 'cizí token neprojde');
select t_text((select confirm_email('neco') ->> 'reason'), 'invalid', 'nesmyslný token neprojde');
select t_text((select confirm_email(:'ver_token') ->> 'ok'), 'true', 'odkaz z e-mailu potvrdí e-mail');
select t_text((select confirm_email(:'ver_token') ->> 'already'), 'true', 'druhé kliknutí: už potvrzeno');
reset role;
select t_eq((select count(*)::int from app.unverified_users where user_id = :'ver_user'), 0, 'účet je potvrzený');
update app.email_verifications set expires_at = now() - interval '1 minute' where user_id = '00000000-0000-0000-0000-00000000000b';
insert into app.email_verifications (token_hash, user_id, email, expires_at)
  values (encode(extensions.digest(repeat('ab', 32), 'sha256'), 'hex'), '00000000-0000-0000-0000-00000000000b', 'majitel-b@test.cz', now() - interval '1 minute');
set role anon;
select t_text((select confirm_email(repeat('ab', 32)) ->> 'reason'), 'expired', 'prošlý odkaz neplatí');
reset role;
delete from app.unverified_users where user_id = '00000000-0000-0000-0000-00000000000b';
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000b');
select t_text(left(issue_document(:'ver_inv'), 4), '2026', 'po potvrzení e-mailu faktura projde');

-- administrace e-mailů
select t_fails('select admin_email_settings()', 'majitel nevidí nastavení e-mailů');
select t_fails($q$select admin_set_email_settings('re_podvrh_1234567890', null, null)$q$, 'majitel nemůže změnit klíč');
select t_login('00000000-0000-0000-0000-0000000000ad');
select t_text((select admin_email_settings() ->> 'key_hint'), '…7890', 'administrace ukáže jen konec klíče');
select t_fails($q$select admin_set_email_settings('spatny', null, null)$q$, 'neplatný klíč neprojde');
select t_fails($q$select admin_set_email_settings(null, 'http://iremeslo.cz', null)$q$, 'adresa webu musí být https');
select t_fails($q$select admin_set_email_settings('re_Usekly_klic', null, null)$q$, 'useknutý klíč Resend neprojde');
select admin_set_email_settings('re_NovyKlic12_abcdefghijklmnopqrstcdef', 'https://iremeslo.cz/', null) \g /dev/null
select t_text((select admin_email_settings() ->> 'key_hint'), '…cdef', 'klíč se v trezoru přepsal');
select t_text((select admin_email_settings() ->> 'site_url'), 'https://iremeslo.cz', 'adresa webu bez lomítka na konci');
select t_text((select admin_send_test_email('test@example.cz')::text), 'true', 'zkušební e-mail odeslán');
select t_eq((select jsonb_array_length(admin_email_settings() -> 'log') >= 3)::int, 1, 'log odeslaných e-mailů');
select t_eq((select count(*)::int from admin_users('') where id = :'new_user' and unverified), 1, 'seznam uživatelů ukáže nepotvrzený účet');
select admin_verify_user(:'new_user') \g /dev/null
select t_eq((select (admin_email_settings() ->> 'unverified_count')::int), 0, 'provozovatel může e-mail potvrdit ručně');
select t_eq((select count(*)::int from admin_users('') where id = :'new_user' and unverified), 0, 'po aktivaci už účet není nepotvrzený');

-- úklid: nepotvrzený účet bez firmy po 7 dnech zmizí, s firmou zůstane
reset role;
insert into app.unverified_users (user_id, email, created_at) values
  (:'ver_user', 'overit@example.cz', now() - interval '8 days'),
  ('00000000-0000-0000-0000-00000000000b', 'majitel-b@test.cz', now() - interval '8 days');
select t_eq(app.cleanup_unverified(), 1, 'úklid smazal jeden nepotvrzený účet');
select t_eq((select count(*)::int from auth.users where id = :'ver_user'), 0, 'účet bez firmy smazán');
select t_eq((select count(*)::int from auth.users where id = '00000000-0000-0000-0000-00000000000b'), 1, 'účet s firmou zůstal');
delete from app.unverified_users;

-- ---------- veřejné poptávky (012) ----------
reset role;
delete from net._test_requests;
set role anon;
select t_login(null) \g /dev/null
select (submit_inquiry('{"budget_min":"10000","budget_max":"20000","category":"fasady","title":"Zateplení fasády rodinného domu","quantity":"500","unit":"m2",
  "description":"Zateplení fasády 15 cm EPS včetně omítky, dům je dvoupodlažní.","city":"Brno","zip":"602 00",
  "street":"Lipová 12","term":"quarter","contact_name":"Jana Poptávková","contact_phone":"+420 777 123 456",
  "contact_email":"Jana@Example.cz"}'::jsonb) ->> 'id')::uuid as inq \gset
select t_fails($q$select submit_inquiry('{"budget_min":"10000","budget_max":"20000","category":"fasady","title":"x","description":"krátké","city":"B","term":"asap","contact_name":"J","contact_phone":"777 123 456","contact_email":"spatny"}'::jsonb)$q$, 'neúplnou poptávku nejde zadat');
select t_fails($q$select submit_inquiry('{"budget_min":"10000","budget_max":"20000","category":"neexistuje","title":"Zateplení fasády","description":"Popis poptávky dost dlouhý na kontrolu.","city":"Brno","term":"asap","contact_name":"Jan","contact_phone":"777 123 456","contact_email":"jan@example.cz"}'::jsonb)$q$, 'neznámá kategorie neprojde');
select t_fails('select * from app.inquiries', 'tabulka poptávek není přímo čitelná');
select t_eq((select count(*)::int from (select get_inquiry(:'inq') as g) x where g is not null), 0, 'nepotvrzená poptávka není veřejná');
select t_eq((select (list_inquiries() ->> 'total')::int), 0, 'nepotvrzená poptávka není v seznamu');
reset role;
select t_text((select body -> 'to' ->> 0 from net._test_requests order by id desc limit 1), 'jana@example.cz', 'potvrzení poptávky jde zadavateli');
select substring((select body ->> 'html' from net._test_requests order by id desc limit 1) from '/poptavky/sprava\?t=([0-9a-f]{64})') as inq_token \gset
select t_eq(length(:'inq_token'), 64, 'e-mail obsahuje odkaz na správu poptávky');
select t_eq((select count(*)::int from net._test_requests where body ->> 'html' like '%„Zateplení fasády rodinného domu“%'), 1, 'název poptávky v e-mailu');
set role anon;
select t_text((select confirm_inquiry(case when left(:'inq_token', 2) = '00' then 'ff' else '00' end || right(:'inq_token', 62)) ->> 'ok'), 'false', 'cizí token poptávku nepotvrdí');
select t_text((select confirm_inquiry(:'inq_token') ->> 'just_confirmed'), 'true', 'odkaz z e-mailu poptávku zveřejní');
select t_text((select confirm_inquiry(:'inq_token') ->> 'just_confirmed'), 'false', 'druhé otevření jen zobrazí správu');
-- čitelná adresa poptávky (056)
reset role;
select t_text(app.slugify('Poptávám nahození omítky Nymburk'), 'poptavam-nahozeni-omitky-nymburk', 'adresa bez diakritiky');
select t_text(app.slugify('Malování   2+kk / Žďár n. S.!!'), 'malovani-2-kk-zdar-n-s', 'zvláštní znaky → pomlčky');
select t_text(app.slugify('aaaa bbbb cccc', 10), 'aaaa-bbbb', 'dlouhý text se zkrátí na celá slova');
set role anon;
select t_text((select get_inquiry_by_slug((select get_inquiry(:'inq') ->> 'slug')) ->> 'id'), :'inq', 'poptávka se najde podle čitelné adresy');
select t_text(((select get_inquiry(:'inq') ->> 'slug') ~ ('-' || left(replace(:'inq', '-', ''), 8) || '$'))::text, 'true', 'adresa končí kódem z ID');
select t_text((get_inquiry_by_slug('neexistuje-12345678') is null)::text, 'true', 'neznámá adresa nic nevrátí');
select t_text((get_inquiry_by_slug('Zlá adresa; drop table') is null)::text, 'true', 'nesmyslná adresa nic nevrátí');
select t_eq((select (list_inquiries() ->> 'total')::int), 1, 'potvrzená poptávka je v seznamu');
select t_eq((select (list_inquiries('fasady', 'brn') ->> 'total')::int), 1, 'filtr kategorie a obce');
select t_eq((select (list_inquiries('strechy') ->> 'total')::int), 0, 'jiná kategorie poptávku nenajde');
select t_eq((select (list_inquiries(null, '602') ->> 'total')::int), 1, 'hledání podle PSČ');
select t_eq((select count(*)::int from (select get_inquiry(:'inq') as g) x where g ? 'contact_email' or g ? 'street' or g::text like '%777%'), 0, 'veřejný detail neobsahuje kontakt ani ulici');
select t_eq((select count(*)::int from (select list_inquiries() as g) x where g::text like '%Poptávková%' or g::text like '%Lipová%'), 0, 'seznam neobsahuje kontakt ani ulici');
select t_fails(format('select inquiry_contact(%L)', :'inq'), 'nepřihlášený kontakt nevidí');
reset role;
insert into app.unverified_users (user_id, email) values (:'new_user', 'x') on conflict do nothing;
set role authenticated;
select t_login(:'new_user');
select t_fails(format('select inquiry_contact(%L)', :'inq'), 'uživatel s nepotvrzeným e-mailem kontakt nevidí');
reset role;
delete from app.unverified_users where user_id = :'new_user';
set role authenticated;
select t_fails(format('select inquiry_contact(%L)', :'inq'), 'uživatel bez firmy s ověřeným IČO kontakt nevidí');
reset role;
select set_config('app.ares', 'on', false) \g /dev/null
update companies set ico_verified_at = now(), ares_name = 'Firma A s.r.o.' where id = :'company_a';
select set_config('app.ares', 'off', false) \g /dev/null
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_text((select inquiry_contact(:'inq') ->> 'phone'), '+420 777 123 456', 'firma s IČO ověřeným v ARES vidí telefon');
select t_text((select inquiry_contact(:'inq') ->> 'street'), 'Lipová 12', '… i ulici');
select t_text((select get_inquiry(:'inq') ->> 'views'), '1', 'zobrazení kontaktu se počítá jednou na uživatele');
select t_text((my_contact_access() ->> 'owner'), 'true', 'majitel ověřené firmy má právo na kontakty');
select t_login('00000000-0000-0000-0000-0000000000a1');
select t_fails(format('select inquiry_contact(%L)', :'inq'), 'pozvaný člen (kancelář) kontakt z poptávky nevidí – jen majitel');
select t_text((my_contact_access() ->> 'owner'), 'false', 'kancelář nemá právo na kontakty z poptávek');
select t_login('00000000-0000-0000-0000-0000000000a2');
select t_fails(format('select inquiry_contact(%L)', :'inq'), 'pracovník kontakt z poptávky nevidí');
select t_login('00000000-0000-0000-0000-00000000000a');
select t_login('00000000-0000-0000-0000-00000000000a');
select t_fails(format($q$select admin_set_inquiry_status(%L, 'hidden')$q$, :'inq'), 'běžný uživatel poptávku neskryje');
select t_fails('select admin_inquiries()', 'běžný uživatel nevidí administraci poptávek');
set role anon;
select t_login(null) \g /dev/null
select t_text((select close_inquiry(:'inq_token')::text), 'true', 'zadavatel poptávku uzavře odkazem');
select t_eq((select (list_inquiries() ->> 'total')::int), 0, 'uzavřená poptávka zmizí ze seznamu');
select t_text((select get_inquiry(:'inq') ->> 'status'), 'closed', 'detail uzavřené poptávky ukáže stav');
reset role;
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_fails(format('select inquiry_contact(%L)', :'inq'), 'u uzavřené poptávky se kontakt už nevydá');
select t_login('00000000-0000-0000-0000-0000000000ad');
select admin_set_inquiry_status(:'inq', 'hidden') \g /dev/null
select t_eq((select count(*)::int from (select get_inquiry(:'inq') as g) x where g is not null), 0, 'skrytá poptávka není veřejná');
select t_eq((select jsonb_array_length(admin_inquiries())), 1, 'provozovatel vidí poptávky v administraci');
reset role;
update app.inquiries set closed_at = now() - interval '91 days' where id = :'inq';
select t_eq(app.cleanup_inquiries(), 1, 'úklid smaže poptávku 90 dní po uzavření');

-- ---------- termín realizace poptávky (013) ----------
set role anon;
select t_login(null) \g /dev/null
select (submit_inquiry(jsonb_build_object('budget_min','10000','budget_max','20000','category','malovani','title','Výmalba bytu 2+1','description','Výmalba dvou pokojů a kuchyně, bílá barva.',
  'city','Praha','term','date','term_from',(current_date + 10)::text,'term_date',(current_date + 20)::text,
  'contact_name','Petr Test','contact_phone','777 123 456','contact_email','petr@example.cz')) ->> 'id')::uuid as inq2 \gset
select t_fails($q$select submit_inquiry(jsonb_build_object('budget_min','10000','budget_max','20000','category','malovani','title','Výmalba bytu 2+1','description','Výmalba dvou pokojů a kuchyně, bílá barva.','city','Praha','term','date','term_from',(current_date + 20)::text,'term_date',(current_date + 10)::text,'contact_name','Petr Test','contact_email','petr@example.cz'))$q$, 'dokončení před zahájením neprojde');
select t_fails($q$select submit_inquiry(jsonb_build_object('budget_min','10000','budget_max','20000','category','malovani','title','Výmalba bytu 2+1','description','Výmalba dvou pokojů a kuchyně, bílá barva.','city','Praha','term','date','term_from',(current_date - 1)::text,'contact_name','Petr Test','contact_phone','777 123 456','contact_email','petr@example.cz'))$q$, 'termín v minulosti neprojde');
select t_fails($q$select submit_inquiry(jsonb_build_object('budget_min','10000','budget_max','20000','category','malovani','title','Výmalba bytu 2+1','description','Výmalba dvou pokojů a kuchyně, bílá barva.','city','Praha','term','date','contact_name','Petr Test','contact_phone','777 123 456','contact_email','petr@example.cz'))$q$, 'vlastní termín bez data neprojde');
reset role;
select t_text((select term_from::text || '/' || term_date::text from app.inquiries where id = :'inq2'), (current_date + 10)::text || '/' || (current_date + 20)::text, 'vlastní termín od–do se uloží');
update app.inquiries set status = 'open' where id = :'inq2';
set role anon;
select t_text((select get_inquiry(:'inq2') ->> 'term_from'), (current_date + 10)::text, 'veřejný detail ukáže začátek termínu');
reset role;
select (submit_inquiry(jsonb_build_object('budget_min','10000','budget_max','20000','category','uklid','title','Úklid po malování','description','Jednorázový úklid bytu po malování, 60 m².',
  'city','Praha','term','asap','term_date',(current_date + 5)::text,'contact_name','Petr Test','contact_phone','777 123 456','contact_email','petr2@example.cz')) ->> 'id')::uuid as inq3 \gset
select t_eq((select count(*)::int from app.inquiries where id = :'inq3' and term = 'asap' and term_from is null and term_date is null), 1, 'u „ihned“ se data neukládají');

-- ---------- ověření IČO v ARES (014) ----------
reset role;
select t_eq((select count(*)::int from app.ares_checks where company_id = :'company_a'), 1, 'založení firmy zařadí ověření v ARES');
select t_eq((select count(*)::int from app.ares_checks where company_id = :'company_b' and ico = '27074358' and request_id is not null), 1, 'dotaz jde do ARES na IČO firmy');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000b');
update companies set ico_verified_at = now(), ares_name = 'Podvrh' where id = :'company_b';
reset role;
select t_eq((select count(*)::int from companies where id = :'company_b' and ico_verified_at is null and ares_name is null), 1, 'uživatel si ověření sám nenastaví');
-- odpověď ARES: B nalezena, firma trial3 nenalezena
insert into net._http_response (id, status_code, content)
  select request_id, 200, '{"ico":"27074358","obchodniJmeno":"Firma B z ARES"}' from app.ares_checks where company_id = :'company_b';
insert into net._http_response (id, status_code, content)
  select request_id, 404, '{"kod":"NENALEZENO"}' from app.ares_checks where company_id = :'trial3';
select app.process_ares_checks() \g /dev/null
select t_text((select ares_name from companies where id = :'company_b'), 'Firma B z ARES', 'IČO nalezené v ARES = firma ověřená');
select t_eq((select count(*)::int from companies where id = :'company_b' and ico_verified_at is not null), 1, '… s časem ověření');
select t_text((select status from app.ares_checks where company_id = :'trial3'), 'not_found', 'nenalezené IČO se označí');
-- 064: zápis v rejstříku se doplní sám (B bez registrací v odpovědi → zatím nic)
select t_eq((select count(*)::int from companies where id = :'company_b' and register_entry is null), 1, 'bez údaje o registraci ARES zápis nevymyslí');
update companies set register_entry = null where id = :'company_b';
update app.ares_checks set status = 'pending', request_id = net.http_get(url := 'x') where company_id = :'company_b';
insert into net._http_response (id, status_code, content)
  select request_id, 200, '{"ico":"27074358","obchodniJmeno":"Firma B z ARES","seznamRegistraci":{"stavZdrojeVr":"AKTIVNI","stavZdrojeRzp":"AKTIVNI"}}'
  from app.ares_checks where company_id = :'company_b';
select app.process_ares_checks() \g /dev/null
select t_eq((select count(*)::int from app.ares_checks c join net._test_requests q on q.id = c.vr_request_id
             where c.company_id = :'company_b' and q.url like '%ekonomicke-subjekty-vr/27074358'), 1, 'firma z obchodního rejstříku: dotaz na spisovou značku');
insert into net._http_response (id, status_code, content)
  select vr_request_id, 200, '{"icoId":"27074358","zaznamy":[{"primarniZaznam":true,"spisovaZnacka":[{"soud":"KSBR","oddil":"B","vlozka":1,"datumVymazu":"2010-01-01"},{"soud":"KSBR","oddil":"C","vlozka":55087}]}]}'
  from app.ares_checks where company_id = :'company_b';
select app.process_ares_checks() \g /dev/null
select t_text((select register_entry from companies where id = :'company_b'),
  'Zapsáno v obchodním rejstříku vedeném Krajským soudem v Brně, oddíl C, vložka 55087', 'zápis z obchodního rejstříku se uloží sám');
select t_eq((select count(*)::int from app.ares_checks where company_id = :'company_b' and vr_request_id is null), 1, '… a dotaz se uzavře');
-- vyplněný zápis se nepřepíše; živnostník dostane živnostenský rejstřík
update companies set register_entry = 'Vlastní text' where id = :'company_b';
select app.register_entry_after_verify(:'company_b', '{"seznamRegistraci":{"stavZdrojeRzp":"AKTIVNI"}}') \g /dev/null
select t_text((select register_entry from companies where id = :'company_b'), 'Vlastní text', 'vyplněný zápis se nepřepisuje');
update companies set register_entry = '' where id = :'company_b';
select app.register_entry_after_verify(:'company_b', '{"seznamRegistraci":{"stavZdrojeVr":"NEEXISTUJICI","stavZdrojeRzp":"AKTIVNI"}}') \g /dev/null
select t_text((select register_entry from companies where id = :'company_b'), 'Zapsán v živnostenském rejstříku', 'živnostník: zápis v živnostenském rejstříku');
-- 067: opakované ověření už ověřené firmy (stejné IČO má jiná ověřená firma) nezpůsobí chybu
select ico as b_ico from companies where id = :'company_b' \gset
select ico as t3_ico from companies where id = :'trial3' \gset
update companies set ico = :'b_ico' where id = :'trial3';
select set_config('app.ares', 'on', false) \g /dev/null
update companies set ico_verified_at = now() where id = :'trial3';
select set_config('app.ares', 'off', false) \g /dev/null
update app.ares_checks set status = 'pending', ico = :'b_ico', request_id = net.http_get(url := 'x') where company_id = :'company_b';
insert into net._http_response (id, status_code, content)
  select request_id, 200, format('{"ico":"%s","obchodniJmeno":"Firma B z ARES"}', :'b_ico') from app.ares_checks where company_id = :'company_b';
select app.process_ares_checks() \g /dev/null
select t_text((select status from app.ares_checks where company_id = :'company_b'), 'verified', 'opakované ověření ověřené firmy zůstane ověřené');
update companies set ico = :'t3_ico' where id = :'trial3';
update app.ares_checks set status = 'not_found' where company_id = :'trial3';
select t_text(app.register_entry_from_vr('{"zaznamy":[{"spisovaZnacka":[{"soud":"MSPH","oddil":"L","vlozka":7}]}]}'),
  'Zapsáno ve spolkovém rejstříku vedeném Městským soudem v Praze, oddíl L, vložka 7', 'spolek: spolkový rejstřík');
select t_eq((select count(*)::int from companies where id = :'trial3' and ico_verified_at is null), 1, 'nenalezená firma ověřená není');
-- změna IČO ověření zruší a pošle nový dotaz
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000b');
select t_text((select my_contact_access() ->> 'verified'), 'true', 'majitel B má přístup ke kontaktům');
update companies set ico = '25596641' where id = :'company_b';
reset role;
select t_eq((select count(*)::int from companies where id = :'company_b' and ico_verified_at is null), 1, 'změna IČO zruší ověření');
select t_text((select status || ':' || ico from app.ares_checks where company_id = :'company_b'), 'pending:25596641', 'a zařadí nové ověření');
-- výpadek ARES: opakování
update app.ares_checks set requested_at = now() - interval '11 minutes' where company_id = :'company_b';
delete from net._http_response where id = (select request_id from app.ares_checks where company_id = :'company_b');
select app.process_ares_checks() \g /dev/null
select t_eq((select attempts from app.ares_checks where company_id = :'company_b'), 2, 'bez odpovědi se dotaz po 10 minutách zopakuje');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000b');
select t_fails('select * from app.ares_checks', 'fronta ověření není přímo čitelná');
reset role;

-- ---------- ukázkové poptávky, kraj a filtry (015) ----------
reset role;
delete from app.inquiries;
select t_text(app.region_from_zip('602 00'), 'jihomoravsky', 'PSČ 602 = Jihomoravský kraj');
select t_text(app.region_from_zip('11000'), 'praha', 'PSČ 110 = Praha');
select t_text(app.region_from_zip('393 01'), 'vysocina', 'Pelhřimov = Vysočina');
select t_text(app.region_from_zip('512 51'), 'liberecky', 'Semily = Liberecký kraj');
select t_text(app.region_from_zip('760 01'), 'zlinsky', 'Zlín = Zlínský kraj');
select t_text(app.region_from_zip('790 01'), 'olomoucky', 'Jeseník = Olomoucký kraj');
select t_eq((select count(*)::int from (select app.region_from_zip(null) r) x where r is null), 1, 'bez PSČ bez kraje');
-- tři ukázky a dvě skutečné
insert into app.inquiries (status, confirmed_at, is_demo, category, title, description, city, zip, region, term, contact_name, contact_email, token_hash)
select 'open', now() - make_interval(days => g), true, 'malovani', 'Ukázka číslo ' || g, 'Ukázková poptávka pro představení platformy.', 'Brno', '602 00', 'jihomoravsky', 'flexible', 'Ukázka', 'info@iremeslo.cz', 'demo' || g
from generate_series(1, 3) g;
insert into app.inquiries (status, confirmed_at, category, title, description, city, zip, region, term, contact_name, contact_email, token_hash)
values ('open', now() - interval '2 hours', 'fasady', 'Zateplení fasády domu', 'Zateplení fasády rodinného domu polystyrenem.', 'Brno', '602 00', 'jihomoravsky', 'flexible', 'Jana', 'jana@example.cz', 'real1'),
       ('open', now() - interval '10 days', 'strechy', 'Oprava střechy chaty', 'Výměna několika tašek a oplechování komína.', 'Liberec', '460 01', 'liberecky', 'asap', 'Petr', 'petr@example.cz', 'real2');
set role anon;
select t_eq((select (list_inquiries() ->> 'total')::int), 2, 'ukázky se nepočítají do čísel');
select t_eq((select jsonb_array_length(list_inquiries() -> 'items')), 2, 'v seznamu jen skutečné poptávky');
select t_eq((select jsonb_array_length(list_inquiries() -> 'demo')), 3, 'ukázky jsou ve vlastním bloku');
select t_eq((select count(*)::int from jsonb_array_elements(list_inquiries() -> 'demo') e where (e ->> 'is_demo')::boolean), 3, 'ukázky mají příznak');
select t_eq((select (list_inquiries(p_region => 'liberecky') ->> 'total')::int), 1, 'filtr kraje');
select t_eq((select (list_inquiries(p_days => 7) ->> 'total')::int), 1, 'filtr stáří 7 dní');
select t_eq((select (list_inquiries(p_city => '46001') ->> 'total')::int), 1, 'PSČ bez mezery najde poptávku');
reset role;
select id as demo1 from app.inquiries where token_hash = 'demo1' \gset
set role anon;
select t_eq((select count(*)::int from (select get_inquiry(:'demo1') g) x where g is not null), 1, 'detail ukázky je vidět, dokud je skutečných málo');
reset role;
insert into app.inquiries (status, confirmed_at, category, title, description, city, term, contact_name, contact_email, token_hash)
select 'open', now(), 'uklid', 'Úklid po rekonstrukci ' || g, 'Úklid bytu po rekonstrukci včetně oken.', 'Praha', 'flexible', 'Eva', 'eva@example.cz', 'realx' || g
from generate_series(1, 3) g;
set role anon;
select t_eq((select jsonb_array_length(list_inquiries() -> 'demo')), 0, 'od 5 skutečných poptávek ukázky zmizí');
select t_eq((select count(*)::int from (select get_inquiry(:'demo1') g) x where g is not null), 1, '… detail ukázky zůstane dostupný odkazem (116)');
reset role;
select t_eq((select count(*)::int from app.inquiries where token_hash = 'realx1' and region is null), 1, 'bez PSČ zůstane kraj prázdný');
select (submit_inquiry('{"budget_min":"10000","budget_max":"20000","category":"malovani","title":"Výmalba bytu 3+1","description":"Výmalba tří pokojů, kuchyně a chodby.","city":"Zlín","zip":"760 01","term":"flexible","contact_name":"Ivo","contact_phone":"777 123 456","contact_email":"ivo@example.cz"}'::jsonb) ->> 'id') as zin \gset
select t_text((select region from app.inquiries where id = :'zin'), 'zlinsky', 'kraj se doplní z PSČ');
select (submit_inquiry('{"budget_min":"10000","budget_max":"20000","category":"malovani","title":"Výmalba bytu 3+1","description":"Výmalba tří pokojů, kuchyně a chodby.","city":"Zlín","zip":"760 01","region":"olomoucky","term":"flexible","contact_name":"Ivo","contact_phone":"777 123 456","contact_email":"ivo@example.cz"}'::jsonb) ->> 'id') as zin2 \gset
select t_text((select region from app.inquiries where id = :'zin2'), 'olomoucky', 'zvolený kraj má přednost před PSČ');
select t_fails($q$select submit_inquiry('{"budget_min":"10000","budget_max":"20000","category":"malovani","title":"Výmalba bytu 3+1","description":"Výmalba tří pokojů, kuchyně a chodby.","city":"Zlín","region":"atlantida","term":"flexible","contact_name":"Ivo","contact_phone":"777 123 456","contact_email":"ivo@example.cz"}'::jsonb)$q$, 'neznámý kraj neprojde');
update app.inquiries set expires_at = now() - interval '200 days' where token_hash in ('demo2', 'real2');
select app.cleanup_inquiries() \g /dev/null
select t_eq((select count(*)::int from app.inquiries where token_hash = 'demo2'), 1, 'úklid ukázky nemaže');
select t_eq((select count(*)::int from app.inquiries where token_hash = 'real2'), 0, 'prošlé skutečné poptávky úklid smaže');

-- ---------- konverzní přehled (016) ----------
reset role;
delete from app.funnel_log;
insert into app.inquiries (status, is_demo, category, title, description, city, term, contact_name, contact_email, token_hash)
values ('pending', true, 'uklid', 'Ukázkový úklid bytu', 'Ukázková poptávka pro představení platformy.', 'Brno', 'flexible', 'Ukázka', 'info@iremeslo.cz', 'demo-f');
select (submit_inquiry('{"budget_min":"10000","budget_max":"20000","category":"uklid","title":"Úklid kanceláře","description":"Pravidelný úklid kanceláře jednou týdně.","city":"Brno","zip":"602 00","term":"flexible","contact_name":"Ota","contact_phone":"777 123 456","contact_email":"ota@example.cz"}'::jsonb) ->> 'id') as fin \gset
select t_eq((select count(*)::int from app.funnel_log where event = 'inquiry_submitted'), 1, 'odeslaná poptávka je v přehledu (ukázka ne)');
select t_text((select region from app.funnel_log where event = 'inquiry_submitted'), 'jihomoravsky', '… s krajem, bez osobních údajů');
update app.inquiries set confirmed_at = now(), status = 'open' where id = :'fin';
select t_eq((select count(*)::int from app.funnel_log where event = 'inquiry_confirmed'), 1, 'potvrzení poptávky se zapíše');
insert into app.inquiry_contact_views (inquiry_id, user_id) values (:'fin', '00000000-0000-0000-0000-00000000000a');
insert into app.inquiry_contact_views (inquiry_id, user_id) values ((select id from app.inquiries where token_hash = 'demo1'), '00000000-0000-0000-0000-00000000000a');
select t_eq((select count(*)::int from app.funnel_log where event = 'contact_view'), 1, 'zobrazení kontaktu se zapíše (u ukázky ne)');
delete from app.inquiries where id = :'fin';
select t_eq((select count(*)::int from app.funnel_log where event = 'contact_view'), 1, 'přehled přežije smazání poptávky');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000b');
select t_fails('select admin_funnel()', 'přehled vidí jen provozovatel');
select t_login('00000000-0000-0000-0000-0000000000ad');
select t_eq((select jsonb_array_length(admin_funnel() -> 'weekly')), 12, 'přehled má 12 týdnů');
select t_eq((select (admin_funnel() -> 'total' ->> 'contacts')::int), 1, 'součty sedí');
reset role;

-- ---------- nové obory (017) ----------
reset role;
select (submit_inquiry('{"budget_min":"10000","budget_max":"20000","category":"cisteni","title":"Čištění střechy a dlažby","description":"Odstranění mechu ze střechy a čištění zámkové dlažby.","city":"Brno","term":"flexible","contact_name":"Ema","contact_phone":"777 123 456","contact_email":"ema@example.cz"}'::jsonb) ->> 'id') is not null as ok \gset
select t_eq(:'ok'::boolean::int, 1, 'obor čištění střech, fasád a dlažeb');
select (submit_inquiry('{"budget_min":"10000","budget_max":"20000","category":"renovace","title":"Renovace fasády a plotu","description":"Renovace exteriéru rodinného domu včetně plotu.","city":"Brno","term":"flexible","contact_name":"Ema","contact_phone":"777 123 456","contact_email":"ema@example.cz"}'::jsonb) ->> 'id') is not null as ok2 \gset
select t_eq(:'ok2'::boolean::int, 1, 'obor renovace exteriérů');

-- ---------- filtr více oborů (019) ----------
reset role;
insert into app.inquiries (status, confirmed_at, category, title, description, city, term, contact_name, contact_email, token_hash)
values ('open', now(), 'obklady', 'Obklad koupelny 12 m2', 'Obklad stěn v koupelně do výšky stropu.', 'Brno', 'flexible', 'Iva', 'iva@example.cz', 'cat-obklady');
select t_eq((select (list_inquiries(p_categories => array['obklady', 'podlahy']) ->> 'total')::int), 1, 'filtr více oborů');
select t_eq((select (list_inquiries(p_categories => array['elektro']) ->> 'total')::int), 0, '… jiné obory poptávku nenajdou');

-- ---------- fotky k poptávce (020) ----------
reset role;
select '11111111-2222-4333-8444-555555555555' as fold \gset
set role anon;
insert into storage.objects (bucket_id, name) values ('inquiry-photos', :'fold' || '/a1b2c3d4.jpg');
select t_eq((select count(*)::int from storage.objects where name like :'fold' || '/%'), 1, 'nepřihlášený nahraje fotku do nové složky');
select t_fails($q$insert into storage.objects (bucket_id, name) values ('inquiry-photos', 'spatna-slozka/a1b2c3d4.jpg')$q$, 'špatný název souboru neprojde');
select t_fails($q$insert into storage.objects (bucket_id, name) values ('files', '11111111-2222-4333-8444-555555555555/a1b2c3d4.jpg')$q$, 'do cizího úložiště ne');
insert into storage.objects (bucket_id, name) select 'inquiry-photos', :'fold' || '/0000000' || g || '.jpg' from generate_series(1, 5) g;
select t_fails(format($q$insert into storage.objects (bucket_id, name) values ('inquiry-photos', %L)$q$, :'fold' || '/ffffffff.jpg'), 'sedmá fotka neprojde');
select (submit_inquiry(jsonb_build_object('budget_min','10000','budget_max','20000','category','obklady','title','Obklad koupelny s fotkami','description','Obklad stěn v koupelně, fotky stavu v příloze.',
  'city','Brno','term','flexible','contact_name','Fotka','contact_phone','777 123 456','contact_email','fotka@example.cz','photos_folder', :'fold')) ->> 'id') as finq \gset
select t_fails(format($q$select submit_inquiry(jsonb_build_object('budget_min','10000','budget_max','20000','category','obklady','title','Cizí fotky k poptávce','description','Pokus připojit cizí fotky k jiné poptávce.','city','Brno','term','flexible','contact_name','Zloděj','contact_phone','777 123 456','contact_email','z@example.cz','photos_folder', %L))$q$, :'fold'), 'cizí složku fotek připojit nejde');
select t_eq((select count(*)::int from storage.objects where name like :'fold' || '/%'), 0, 'fotky nepotvrzené poptávky nejsou vidět přes API');
delete from storage.objects where name like :'fold' || '/%';
reset role;
select t_eq((select count(*)::int from storage.objects where name like :'fold' || '/%'), 6, 'fotky nepotvrzené poptávky nejde smazat');
update app.inquiries set status = 'open', confirmed_at = now() where id = :'finq';
set role anon;
select t_eq((select jsonb_array_length(get_inquiry(:'finq') -> 'photos')), 6, 'detail aktivní poptávky ukazuje fotky');
reset role;
update app.inquiries set created_at = now() - interval '2 hours' where id = :'finq';
delete from storage.objects where name = :'fold' || '/00000001.jpg';
set role anon;
select t_fails(format($q$insert into storage.objects (bucket_id, name) values ('inquiry-photos', %L)$q$, :'fold' || '/eeeeeeee.jpg'), 'k hotové poptávce už fotky nepřidá nikdo');
reset role;
update app.inquiries set status = 'closed' where id = :'finq';
set role anon;
select t_eq((select jsonb_array_length(get_inquiry(:'finq') -> 'photos')), 0, 'uzavřená poptávka fotky neukazuje');
reset role;
delete from net._test_requests;
select t_eq(app.cleanup_inquiry_photos(), 5, 'úklid smaže fotky uzavřené poptávky');
select t_text((select url from net._test_requests order by id desc limit 1), 'https://pisrgrqbspayqdkdeuwg.supabase.co/storage/v1/object/inquiry-photos', 'úklid volá Storage API');
select t_eq((select jsonb_array_length(body -> 'prefixes') from net._test_requests order by id desc limit 1), 5, '… se seznamem souborů');
-- rozpracovaná (dnešní) složka bez poptávky zůstane, opuštěná starší než den se smaže
insert into storage.objects (bucket_id, name, created_at) values ('inquiry-photos', '22222222-2222-4333-8444-555555555555/abcdef01.jpg', now()),
  ('inquiry-photos', '33333333-2222-4333-8444-555555555555/abcdef01.jpg', now() - interval '2 days');
update app.inquiries set status = 'open' where id = :'finq';
select t_eq(app.cleanup_inquiry_photos(), 1, 'úklid smaže jen opuštěnou složku starší než den');
update app.inquiries set expires_at = now() - interval '1 day' where id = :'finq';
select t_eq(app.cleanup_inquiry_photos(), 6, 'úklid smaže i fotky prošlé poptávky');

-- ---------- obor automobilový průmysl (021) ----------
select t_eq((select (submit_inquiry('{"budget_min":"10000","budget_max":"20000","category":"auto","title":"Oprava brzd Škoda Octavia","description":"Výměna brzdových destiček a kotoučů vpředu.","city":"Brno","term":"flexible","contact_name":"Aleš","contact_phone":"777 123 456","contact_email":"ales@example.cz"}'::jsonb) ->> 'id') is not null)::int, 1, 'poptávka v oboru auto');

-- ---------- importované faktury (022) ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
insert into imported_invoices (company_id, kind, number, issue_date, customer_name, total, source, pdf_path)
values (:'company_a', 'invoice', '2026110001', '2026-11-03', 'Marek Smýkal', 94740, 'FakturaOnline.cz', :'company_a' || '/imports/11111111-1111-4111-8111-111111111111.pdf');
select t_eq((select count(*)::int from imported_invoices where company_id = :'company_a'), 1, 'firma si uloží převzatou fakturu');
select t_fails(format($q$insert into imported_invoices (company_id, kind, number, customer_name, total) values (%L, 'invoice', '2026110001', 'Duplicita', 1)$q$, :'company_a'), 'stejné číslo dvakrát nejde');
select t_fails(format($q$insert into imported_invoices (company_id, kind, number, customer_name, total, pdf_path) values (%L, 'invoice', 'X1', 'Cizí PDF', 1, %L)$q$, :'company_a', :'company_b' || '/imports/11111111-1111-4111-8111-111111111111.pdf'), 'PDF jen ze složky vlastní firmy');
select t_fails(format($q$insert into imported_invoices (company_id, kind, number, customer_name, total) values (%L, 'invoice', 'X2', 'Cizí firma', 1)$q$, :'company_b'), 'do cizí firmy nejde zapisovat');
select t_text((select payment_status from imported_invoices where number = '2026110001'), 'unknown', '083: převzatá faktura má stav platby neověřený');
select t_eq(t_affected($q$update imported_invoices set payment_status = 'paid', paid_on = '2026-11-20', variable_symbol = '2026110001', vat_base = 78297.52, vat_amount = 16442.48 where number = '2026110001'$q$), 1, '083: převzatou fakturu jde označit zaplacenou s údaji z PDF');
select t_fails($q$update imported_invoices set payment_status = 'unpaid' where number = '2026110001'$q$, '083: nezaplacená faktura nesmí mít datum úhrady');
select t_fails($q$update imported_invoices set variable_symbol = 'ABC' where number = '2026110001'$q$, '083: variabilní symbol jen číslice');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_eq((select count(*)::int from imported_invoices), 0, 'převzaté faktury cizí firmy nejsou vidět');
reset role;

-- ---------- další listiny (023) ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
insert into documents (company_id, job_id, client_id, type, vat_mode, snapshot) values (:'company_a', :'job_a', :'client_a', 'delivery', 'standard', '{"kind":"delivery"}') returning id as dl \gset
select t_text(issue_document(:'dl', '2026-11-25'), 'DL-2026-001', 'dodací list má řadu DL');
insert into documents (company_id, type, vat_mode, snapshot, total_due) values (:'company_a', 'cash_in', 'standard', '{"kind":"cash_in"}', 1500) returning id as ppd \gset
select t_text(issue_document(:'ppd', '2026-11-25'), 'PPD-2026-001', 'příjmový pokladní doklad bez zákazníka');
insert into documents (company_id, type, vat_mode, snapshot, total_due) values (:'company_a', 'cash_out', 'standard', '{"kind":"cash_out"}', 300) returning id as vpd \gset
select t_text(issue_document(:'vpd', '2026-11-25'), 'VPD-2026-001', 'výdajový pokladní doklad má vlastní řadu');
insert into documents (company_id, client_id, type, vat_mode, snapshot) values (:'company_a', :'client_a', 'reminder', 'standard', '{"kind":"reminder"}') returning id as up_bad \gset
select t_fails(format('select issue_document(%L)', :'up_bad'), 'upomínka bez faktury nejde vystavit');
insert into documents (company_id, client_id, type, vat_mode, snapshot, related_document_id) values (:'company_a', :'client_a', 'reminder', 'standard', '{"kind":"reminder"}', :'inv1') returning id as up \gset
select t_text(issue_document(:'up', '2026-11-25'), 'UP-2026-001', 'upomínka k faktuře má řadu UP');
insert into documents (company_id, job_id, client_id, type, vat_mode, snapshot) values (:'company_a', :'job_a', :'client_a', 'claim', 'standard', '{"kind":"claim"}') returning id as rp \gset
select t_text(issue_document(:'rp', '2026-11-25'), 'RP-2026-001', 'reklamační protokol má řadu RP');
insert into documents (company_id, client_id, type, vat_mode, snapshot) values (:'company_a', :'client_a', 'claim', 'standard', '{}') returning id as rp_empty \gset
select t_fails(format('select issue_document(%L)', :'rp_empty'), 'prázdnou listinu nejde vystavit');
select t_fails(format($q$update documents set snapshot = '{"kind":"x"}' where id = %L$q$, :'dl'), 'vystavený dodací list nejde měnit');
reset role;

-- ---------- podpis prstem (024) ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
\set png 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
select t_eq((select (sign_document(:'dl', 'customer', 'Jan Novák', :'png', 'Brno', 'test')).side = 'customer')::int, 1, 'zákazník podepíše dodací list prstem');
select t_fails(format('select sign_document(%L, %L, %L, %L)', :'dl', 'customer', 'Jiný', :'png'), 'za stejnou stranu podruhé podepsat nejde');
select t_eq((select (sign_document(:'dl', 'supplier', 'Petr Malíř', :'png')).side = 'supplier')::int, 1, 'podepíše i dodavatel');
select t_eq((select count(*)::int from document_signatures_of(:'dl') where valid), 2, 'otisk dokladu u obou podpisů sedí');
select t_fails(format('select sign_document(%L, %L, %L, %L)', :'up', 'customer', 'Jan Novák', :'png'), 'upomínka se nepodepisuje');
insert into documents (company_id, job_id, client_id, type, vat_mode, snapshot) values (:'company_a', :'job_a', :'client_a', 'delivery', 'standard', '{"kind":"delivery"}') returning id as dl_draft \gset
select t_fails(format('select sign_document(%L, %L, %L, %L)', :'dl_draft', 'customer', 'Jan Novák', :'png'), 'koncept podepsat nejde');
select t_fails(format('select sign_document(%L, %L, %L, %L)', :'rp', 'customer', 'Jan Novák', 'data:image/jpeg;base64,xx'), 'podpis musí být obrázek PNG');
select t_fails(format('select sign_document(%L, %L, %L, %L)', :'rp', 'customer', 'J', :'png'), 'jméno podepisujícího je povinné');
select t_fails(format($q$update document_signatures set signer_name = 'Podvrh' where document_id = %L$q$, :'dl'), 'podpis nejde změnit');
select t_fails(format('delete from document_signatures where document_id = %L', :'dl'), 'podpis nejde smazat');
select t_fails(format($q$insert into document_signatures (company_id, document_id, side, signer_name, image, doc_hash, signature_hash) values (%L, %L, 'customer', 'Podvrh', %L, 'x', 'x')$q$, :'company_a', :'rp', :'png'), 'podpis jde zapsat jen přes sign_document');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_eq((select count(*)::int from document_signatures), 0, 'podpisy cizí firmy nejsou vidět');
select t_fails(format('select sign_document(%L, %L, %L, %L)', :'rp', 'customer', 'Cizí', :'png'), 'cizí doklad podepsat nejde');
reset role;

-- ---------- podpis na dálku přes odkaz (025) ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select (create_sign_request(:'rp', 'zakaznik@example.cz') ->> 'link') as sign_link \gset
select t_eq((:'sign_link' like '%/podpis/%')::int, 1, 'řemeslník vytvoří odkaz k podpisu');
select split_part(:'sign_link', '/podpis/', 2) as sign_token \gset
select t_text(sign_request_status(:'rp') ->> 'state', 'active', 'stav odkazu je aktivní');
select t_fails(format('select create_sign_request(%L, %L)', :'dl', 'x@example.cz'), 'už podepsaný doklad nejde poslat k podpisu');
select t_fails(format('select create_sign_request(%L, %L)', :'rp', 'neni-email'), 'neplatný e-mail');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_fails(format('select create_sign_request(%L)', :'rp'), 'cizí doklad poslat k podpisu nejde');
select t_eq((sign_request_status(:'rp') is null)::int, 1, 'stav cizího odkazu není vidět');
reset role;
set role anon;
select t_text(get_sign_request(:'sign_token') ->> 'state', 'open', 'zákazník odkaz otevře bez přihlášení');
select t_text(get_sign_request(:'sign_token') #>> '{document,number}', 'RP-2026-001', '… a vidí listinu');
select t_text(get_sign_request(repeat('0', 48)) ->> 'state', 'invalid', 'vymyšlený odkaz nic neukáže');
select t_text(get_sign_request('abc') ->> 'state', 'invalid', 'nesmyslný odkaz nic neukáže');
select t_fails(format('select sign_by_token(%L, %L, %L)', repeat('0', 48), 'Jan Novák', :'png'), 'podpis s vymyšleným odkazem nejde');
select t_eq((sign_by_token(:'sign_token', 'Jana Dvořáková', :'png', 'Brno', 'test') ->> 'ok')::boolean::int, 1, 'zákazník podepíše přes odkaz');
select t_fails(format('select sign_by_token(%L, %L, %L)', :'sign_token', 'Jana Dvořáková', :'png'), 'odkaz jde použít jen jednou');
select t_text(get_sign_request(:'sign_token') ->> 'state', 'signed', 'po podpisu odkaz ukazuje podepsaný stav');
select t_fails('select * from app.sign_requests', 'tabulka odkazů není veřejná');
reset role;
select t_eq((select count(*)::int from document_signatures where document_id = :'rp' and side = 'customer' and signed_by is null), 1, 'podpis přes odkaz je uložený za zákazníka');
select t_eq((select count(*)::int from app.sign_requests where document_id = :'rp' and used_at is not null), 1, 'odkaz je po podpisu spotřebovaný');
select t_eq((select count(*)::int from app.email_log where kind in ('sign_request', 'sign_done')), 2, 'odešle se e-mail zákazníkovi i řemeslníkovi');

-- ---------- časové razítko k podpisu (065) ----------
-- „token“ = base64 bajtů, které obsahují otisk podpisu (skutečný token TSA ho obsahuje v messageImprint)
select signature_hash as sh_dl_cust from document_signatures where document_id = :'dl' and side = 'customer' \gset
select signature_hash as sh_rp_cust from document_signatures where document_id = :'rp' and side = 'customer' \gset
select encode(decode(repeat('30', 60) || :'sh_dl_cust' || repeat('18', 60), 'hex'), 'base64') as stamp_dl \gset
select encode(decode(repeat('30', 60) || :'sh_rp_cust' || repeat('18', 60), 'hex'), 'base64') as stamp_rp \gset
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_eq((select count(*)::int from signatures_to_stamp(:'dl')), 2, 'podpisy bez razítka čekají na orazítkování');
select t_fails(format('select attach_signature_timestamp(%L, %L, %L, %L, now())', :'dl', 'customer', 'DigiCert', :'stamp_rp'), 'razítko k cizímu podpisu (jiný otisk) nejde');
select t_fails(format('select attach_signature_timestamp(%L, %L, %L, %L, now() - interval ''1 day'')', :'dl', 'customer', 'DigiCert', :'stamp_dl'), 'razítko s časem před podpisem nejde');
select t_fails(format('select attach_signature_timestamp(%L, %L, %L, %L, now())', :'dl', 'customer', 'Podvrh', :'stamp_dl'), 'jen známá autorita');
select t_eq(attach_signature_timestamp(:'dl', 'customer', 'DigiCert', :'stamp_dl', now())::int, 1, 'firma uloží razítko k podpisu');
select t_eq(attach_signature_timestamp(:'dl', 'customer', 'FreeTSA', :'stamp_dl', now())::int, 0, 'razítko jde přidat jen jednou');
select t_text((select tsa from document_signatures_of(:'dl') where side = 'customer'), 'DigiCert', 'podpis ukazuje autoritu razítka');
select t_eq((select count(*)::int from signatures_to_stamp(:'dl')), 1, '… a zbývá jen podpis dodavatele');
select t_fails(format('delete from signature_timestamps where signature_id = (select id from document_signatures where document_id = %L limit 1)', :'dl'), 'razítko nejde smazat');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_eq((select count(*)::int from signature_timestamps), 0, 'razítka cizí firmy nejsou vidět');
select t_fails(format('select attach_signature_timestamp(%L, %L, %L, %L, now())', :'dl', 'supplier', 'DigiCert', :'stamp_dl'), 'k cizímu dokladu razítko nepřidá');
reset role;
set role anon;
select t_fails(format('select attach_signature_timestamp_by_token(%L, %L, %L, now())', repeat('0', 48), 'DigiCert', :'stamp_rp'), 'zákazník s vymyšleným odkazem razítko nepřidá');
select t_eq(attach_signature_timestamp_by_token(:'sign_token', 'FreeTSA', :'stamp_rp', now())::int, 1, 'zákazník po podpisu přes odkaz uloží razítko');
select t_text(get_sign_request(:'sign_token') #>> '{signatures,0,tsa}', 'FreeTSA', 'stránka podpisu ukazuje razítko');
reset role;
-- zrušení a vypršení
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select split_part(create_sign_request(:'ppd') ->> 'link', '/podpis/', 2) as tok2 \gset
select cancel_sign_request(:'ppd');
reset role;
set role anon;
select t_text(get_sign_request(:'tok2') ->> 'state', 'invalid', 'zrušený odkaz neplatí');
reset role;
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select split_part(create_sign_request(:'ppd') ->> 'link', '/podpis/', 2) as tok3 \gset
reset role;
update app.sign_requests set expires_at = now() - interval '1 minute' where document_id = :'ppd' and canceled_at is null;
set role anon;
select t_text(get_sign_request(:'tok3') ->> 'state', 'expired', 'prošlý odkaz ukáže, že vypršel');
select t_fails(format('select sign_by_token(%L, %L, %L)', :'tok3', 'Jan Novák', :'png'), 'prošlým odkazem podepsat nejde');
reset role;

-- ---------- výdaje a limity AI (026) ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
insert into expenses (company_id, supplier_name, supplier_ico, issue_date, total, vat_base, vat, category, job_id, file_path, source)
values (:'company_a', 'Hornbach Praha', '27645312', '2026-11-20', 1210, 1000, 210, 'material', :'job_a', :'company_a' || '/expenses/abc.jpg', 'ai');
select t_eq((select count(*)::int from expenses), 1, 'firma si uloží výdaj z účtenky');
select t_fails(format($q$insert into expenses (company_id, supplier_name, issue_date, total, file_path) values (%L, 'X', '2026-11-20', 1, %L)$q$, :'company_a', :'company_b' || '/expenses/x.jpg'), 'účtenka jen ze složky vlastní firmy');
-- rozpis účtenky: DPH po sazbách a odběratel
insert into expenses (company_id, supplier_name, issue_date, total, vat_rows, buyer_name, buyer_ico)
  values (:'company_a', 'DEK a.s.', '2026-11-24', 1434, '[{"rate":21,"base":1000,"vat":210},{"rate":12,"base":200,"vat":24}]', 'Malíř Novák', '12345679');
select t_eq((select jsonb_array_length(vat_rows)::bigint from expenses where supplier_name = 'DEK a.s.'), 2, 'výdaj s rekapitulací DPH po sazbách a odběratelem');
select t_fails(format($q$insert into expenses (company_id, supplier_name, issue_date, total, vat_rows) values (%L, 'X', '2026-11-24', 1, '[{"rate":21,"base":1,"vat":0.21},{"rate":21,"base":2,"vat":0.42}]')$q$, :'company_a'), 'stejná sazba DPH dvakrát neprojde');
select t_fails(format($q$insert into expenses (company_id, supplier_name, issue_date, total, vat_rows) values (%L, 'X', '2026-11-24', 1, '[{"rate":"21","base":1,"vat":0.21}]')$q$, :'company_a'), 'sazba musí být číslo');
select t_fails(format($q$insert into expenses (company_id, supplier_name, issue_date, total, vat_rows) values (%L, 'X', '2026-11-24', 1, '{"rate":21}')$q$, :'company_a'), 'rozpis DPH musí být pole');
select t_fails(format($q$insert into expenses (company_id, supplier_name, issue_date, total, buyer_ico) values (%L, 'X', '2026-11-24', 1, '123')$q$, :'company_a'), 'IČO odběratele má 8 číslic');
delete from expenses where supplier_name = 'DEK a.s.';
select t_fails(format($q$insert into expenses (company_id, supplier_name, issue_date, total) values (%L, 'X', '2026-11-20', 1)$q$, :'company_b'), 'výdaj do cizí firmy nejde');
select t_fails(format($q$insert into expenses (company_id, supplier_name, issue_date, total, category) values (%L, 'X', '2026-11-20', 1, 'luxus')$q$, :'company_a'), 'neznámá kategorie výdaje');
select t_eq((ai_quota(:'company_a') ->> 'receipts_used')::int, 0, 'na začátku měsíce je limit AI nevyčerpaný');
select ai_reserve(:'company_a', 'receipt') as rid \gset
select ai_finish(:'rid', true, 1500, 300, 'claude-opus-5-5');
select ai_reserve(:'company_a', 'receipt') as rid2 \gset
select ai_finish(:'rid2', false, 0, 0, 'claude-opus-5-5');
select t_eq((ai_quota(:'company_a') ->> 'receipts_used')::int, 1, 'nepovedené volání AI se do limitu nepočítá');
reset role;
update app.settings set value = '1' where key = 'ai_receipts_month';
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_fails(format('select ai_reserve(%L, %L)', :'company_a', 'receipt'), 'po vyčerpání měsíčního limitu AI odmítne');
select t_eq((ai_reserve(:'company_a', 'chat') > 0)::int, 1, 'limit chatu je samostatný');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_eq((select count(*)::int from expenses), 0, 'výdaje cizí firmy nejsou vidět');
select t_fails(format('select ai_reserve(%L, %L)', :'company_a', 'chat'), 'AI cizí firmy použít nejde');
select t_fails(format('select ai_quota(%L)', :'company_a'), 'limit cizí firmy není vidět');
select t_fails('select admin_ai_overview()', 'přehled AI jen pro administrátora');
select t_login('00000000-0000-0000-0000-0000000000ad');
select t_eq(jsonb_array_length(admin_ai_overview() -> 'companies'), 1, 'administrátor vidí spotřebu AI po firmách');
select admin_set_ai_limits(150, 300);
select t_eq((admin_ai_overview() ->> 'receipts_limit')::int, 150, 'administrátor nastaví limity AI');
reset role;

-- ---------- daňový profil (027) ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
insert into tax_profiles (company_id, legal_form, flat_rate, regime) values (:'company_a', 'osvc', 80, 'flat_tax');
select t_eq((select count(*)::int from tax_profiles), 1, 'firma si uloží daňový profil');
select t_fails(format($q$insert into tax_profiles (company_id) values (%L)$q$, :'company_b'), 'profil cizí firmy nejde založit');
select t_fails(format($q$update tax_profiles set flat_rate = 50 where company_id = %L$q$, :'company_a'), 'neplatný výdajový paušál');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_eq((select count(*)::int from tax_profiles), 0, 'profil cizí firmy není vidět');
reset role;

-- ---------- upozornění na nové poptávky (028) ----------
update companies set read_only = false, ico_verified_at = coalesce(ico_verified_at, now()) where id = :'company_a';
-- specializace z katalogu (malování a fasády)
delete from provider_categories where company_id = :'company_a';
insert into provider_categories (company_id, category_id)
select distinct on (legacy_category) :'company_a', id from categories where legacy_category in ('malovani', 'fasady') and is_active order by legacy_category, level, sort_order;
delete from app.inquiry_alerts_sent;
-- dřívější poptávky z ostatních testů berme jako už rozeslané
insert into app.inquiry_alerts_sent (company_id, inquiry_id) select :'company_a', id from app.inquiries;
delete from net._test_requests;
select (select u.email from memberships m join auth.users u on u.id = m.user_id where m.company_id = :'company_a' and m.role = 'owner' limit 1) as owner_a \gset
insert into app.inquiries (status, confirmed_at, category, region, title, description, city, term, contact_name, contact_email, token_hash)
values ('open', now(), 'fasady', 'jihomoravsky', 'Fasáda řadového domu Brno', 'Nová fasáda řadového domu včetně zateplení.', 'Brno', 'month', 'Eva', 'eva@example.cz', 'alert-test-1')
returning id as al1 \gset
select t_eq((app.process_inquiry_alerts('instant') >= 1)::int, 1, 'upozornění se odešle firmám se specializací v oboru');
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = :'owner_a' and body ->> 'html' like '%Fasáda řadového domu Brno%'), 1, 'majitel firmy dostane e-mail s poptávkou');
select t_eq((select count(*)::int from app.inquiry_alerts_sent where company_id = :'company_a' and inquiry_id = :'al1'), 1, 'odeslání se zapíše');
delete from net._test_requests;
select app.process_inquiry_alerts('instant') \g /dev/null
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = :'owner_a'), 0, 'stejnou poptávku firma nedostane dvakrát');
insert into app.inquiries (status, confirmed_at, category, region, title, description, city, term, contact_name, contact_email, token_hash, is_demo)
values ('open', now(), 'fasady', 'jihomoravsky', 'Ukázková fasáda', 'Ukázková poptávka, která se neposílá nikomu.', 'Brno', 'month', 'Eva', 'eva@example.cz', 'alert-test-demo', true);
insert into app.inquiries (status, confirmed_at, category, region, title, description, city, term, contact_name, contact_email, token_hash)
values ('open', now(), 'uklid', 'praha', 'Úklid kanceláří Praha', 'Pravidelný úklid kanceláří, dvakrát týdně.', 'Praha', 'month', 'Eva', 'eva@example.cz', 'alert-test-uklid');
select app.process_inquiry_alerts('instant') \g /dev/null
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = :'owner_a'), 0, 'ukázky a cizí obory se neposílají');

insert into inquiry_alert_settings (company_id) values (:'company_a') on conflict do nothing;
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_text(my_alert_settings(:'company_a') ->> 'frequency', 'instant', 'výchozí frekvence je ihned');
select t_text(my_alert_settings(:'company_a') ->> 'saved', 'false', '081: automaticky založené nastavení není uložená oblast');
select save_alert_settings(:'company_a', true, 'instant', array['praha']);
select t_text(my_alert_settings(:'company_a') ->> 'saved', 'true', '081: průvodce pozná uloženou oblast působení');
select t_fails('select * from inquiry_alert_settings', 'nastavení (s tokenem k odhlášení) není přímo čitelné');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_fails(format('select my_alert_settings(%L)', :'company_a'), 'cizí nastavení upozornění není vidět');
select t_fails(format('select save_alert_settings(%L, false, %L, null)', :'company_a', 'daily'), 'cizí nastavení nejde změnit');
reset role;
insert into app.inquiries (status, confirmed_at, category, region, title, description, city, term, contact_name, contact_email, token_hash)
values ('open', now(), 'fasady', 'jihomoravsky', 'Fasáda Znojmo', 'Oprava fasády rodinného domu ve Znojmě.', 'Znojmo', 'month', 'Eva', 'eva@example.cz', 'alert-test-2');
select app.process_inquiry_alerts('instant') \g /dev/null
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = :'owner_a'), 0, 'poptávka mimo zvolené kraje se neposílá');
insert into app.inquiries (status, confirmed_at, category, region, title, description, city, term, contact_name, contact_email, token_hash)
values ('open', now(), 'malovani', 'praha', 'Výmalba bytu Praha 6', 'Výmalba tří pokojů, stropy i stěny.', 'Praha', 'asap', 'Eva', 'eva@example.cz', 'alert-test-3');
select app.process_inquiry_alerts('instant') \g /dev/null
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = :'owner_a' and body ->> 'html' like '%Výmalba bytu Praha 6%'), 1, 'poptávka ve zvoleném kraji přijde');
update inquiry_alert_settings set frequency = 'daily' where company_id = :'company_a';
insert into app.inquiries (status, confirmed_at, category, region, title, description, city, term, contact_name, contact_email, token_hash)
values ('open', now(), 'malovani', 'praha', 'Nátěr oken Praha', 'Nátěr dřevěných oken, celkem osm kusů.', 'Praha', 'month', 'Eva', 'eva@example.cz', 'alert-test-4');
delete from net._test_requests;
select app.process_inquiry_alerts('daily') \g /dev/null
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = :'owner_a'), 0, '061: denní souhrn už nic neposílá');
select app.process_inquiry_alerts('instant') \g /dev/null
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = :'owner_a' and body ->> 'html' like '%Nátěr oken Praha%'), 1, '061: i se starou volbou „denně“ přijde poptávka ihned');
select substring((select body ->> 'html' from net._test_requests where body -> 'to' ->> 0 = :'owner_a' order by id desc limit 1) from '/upozorneni/odhlasit\?t=([0-9a-f]{36})') as unsub \gset
set role anon;
select t_eq((alerts_unsubscribe(:'unsub') is not null)::int, 1, 'odkazem z e-mailu jde upozornění odhlásit bez přihlášení');
select t_eq((alerts_unsubscribe(repeat('0', 36)) is null)::int, 1, 'vymyšlený odkaz nic neodhlásí');
reset role;
insert into app.inquiries (status, confirmed_at, category, region, title, description, city, term, contact_name, contact_email, token_hash)
values ('open', now(), 'malovani', 'praha', 'Malování schodiště', 'Malování společných prostor domu, 4 patra.', 'Praha', 'month', 'Eva', 'eva@example.cz', 'alert-test-5');
delete from net._test_requests;
select app.process_inquiry_alerts('instant') \g /dev/null
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = :'owner_a'), 0, 'po odhlášení nic nechodí');

-- ---------- rozpočet, kraje, e-mail na každou poptávku (062, 080) ----------
update inquiry_alert_settings set enabled = true, regions = '{}' where company_id = :'company_a';
insert into app.inquiry_alerts_sent (company_id, inquiry_id) select :'company_a', id from app.inquiries on conflict do nothing;
insert into app.inquiries (status, confirmed_at, category, region, title, description, city, term, budget_kind, budget_min, budget_max, contact_name, contact_email, token_hash)
values ('open', now(), 'malovani', 'jihomoravsky', 'Výmalba skladové haly', 'Výmalba skladové haly a kanceláří, 900 m² stěn.', 'Brno', 'flexible', 'range', 150000, 250000, 'Eva', 'eva@example.cz', 'alert-062-mal')
returning id as it1 \gset
insert into app.inquiries (status, confirmed_at, category, region, title, description, city, term, budget_kind, budget_min, budget_max, contact_name, contact_email, token_hash)
values ('open', now(), 'fasady', 'praha', 'Fasáda vily Praha', 'Nová fasáda vily, zateplení 12 cm a omítka.', 'Praha', 'asap', 'fixed', 480000, 480000, 'Eva', 'eva@example.cz', 'alert-062-fas');
insert into app.inquiries (status, confirmed_at, category, region, title, description, city, term, budget_kind, budget_min, budget_max, contact_name, contact_email, token_hash)
values ('open', now(), 'uklid', 'praha', 'Úklid skladu po stavbě', 'Úklid skladu po stavebních pracích, 300 m².', 'Praha', 'flexible', 'range', 50000, 90000, 'Eva', 'eva@example.cz', 'alert-062-ukl');
delete from net._test_requests;
select app.process_inquiry_alerts('instant') \g /dev/null
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = :'owner_a'), 2, '062: každá poptávka přijde v samostatném e-mailu');
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = :'owner_a' and body ->> 'subject' = 'Nová poptávka: Výmalba skladové haly (Brno)'
  and body ->> 'html' like '%150 000 – 250 000 Kč%' and body ->> 'html' like '%Zobrazit poptávku a reagovat%' and body ->> 'html' like '%/poptavky/vymalba-skladove-haly-brno-%'), 1,
  '062: e-mail má rozpočet od–do a odkaz na poptávku');
select t_eq((select count(*)::int from net._test_requests where body ->> 'subject' like 'Nová poptávka: Výmalba skladové%' and body ->> 'html' like '%150 000 – 250 000 Kč%'), 1, '062: rozpočet od–do v e-mailu');
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = :'owner_a' and body ->> 'html' like '%pevný rozpočet 480 000 Kč%'), 1, '062: pevný rozpočet v e-mailu');
select t_eq((select count(*)::int from net._test_requests where body ->> 'html' like '%Úklid skladu po stavbě%'), 0, '062: cizí obor se neposílá');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select save_alert_settings(:'company_a', true, 'instant', array['praha', 'stredocesky', 'jihomoravsky', 'olomoucky', 'zlinsky']) \g /dev/null
select save_alert_settings(:'company_a', true, 'instant', array['praha','stredocesky','jihomoravsky','olomoucky','zlinsky','vysocina','praha']) \g /dev/null
reset role;
select t_eq((select cardinality(regions) from inquiry_alert_settings where company_id = :'company_a'), 6, '080: oblast působení může mít víc než 5 krajů (bez duplicit)');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select save_alert_settings(:'company_a', true, 'instant', array['praha','stredocesky','jihocesky','plzensky','karlovarsky','ustecky','liberecky','kralovehradecky','pardubicky','vysocina','jihomoravsky','olomoucky','zlinsky','moravskoslezsky']) \g /dev/null
reset role;
select t_eq((select cardinality(regions) from inquiry_alert_settings where company_id = :'company_a'), 0, '080: všech 14 krajů = celá ČR');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select save_alert_settings(:'company_a', true, 'instant', array['praha', 'stredocesky', 'jihomoravsky', 'olomoucky', 'zlinsky']) \g /dev/null
reset role;
set role anon;
select t_fails($q$select submit_inquiry('{"category":"fasady","title":"Zateplení fasády domu","description":"Zateplení fasády rodinného domu, 150 m².","city":"Brno","term":"flexible","contact_name":"Jan","contact_phone":"777 123 456","contact_email":"jan@example.cz"}'::jsonb)$q$, '062: poptávka bez rozpočtu neprojde');
select t_fails($q$select submit_inquiry('{"budget_min":"90000","budget_max":"50000","category":"fasady","title":"Zateplení fasády domu","description":"Zateplení fasády rodinného domu, 150 m².","city":"Brno","term":"flexible","contact_name":"Jan","contact_phone":"777 123 456","contact_email":"jan@example.cz"}'::jsonb)$q$, '062: rozpočet do pod od neprojde');
select t_fails($q$select submit_inquiry('{"budget_min":"50000","budget_max":"90000","category":"prumysl","title":"Nový firemní web","description":"Firemní web s katalogem produktů a poptávkovým formulářem.","city":"Brno","term":"flexible","contact_name":"Jan","contact_phone":"777 123 456","contact_email":"jan@example.cz"}'::jsonb)$q$, '078: zrušený obor „průmysl“ neprojde');
select (submit_inquiry('{"budget_kind":"fixed","budget_max":"75 000","category":"malovani","title":"Výmalba kanceláří","description":"Výmalba čtyř kanceláří včetně stropů, bílá barva.","city":"Brno","term":"flexible","contact_name":"Jan","contact_phone":"777 123 456","contact_email":"jan@example.cz"}'::jsonb) ->> 'id') as web1 \gset
reset role;
select t_eq((select (budget_kind = 'fixed' and budget_min = 75000 and budget_max = 75000)::int from app.inquiries where id = :'web1'), 1, '062: pevný rozpočet se uloží');
-- 088: zákazník cenu neví („Nevím“) – poptávka projde bez rozpočtu, i kdyby formulář poslal starou částku
set role anon;
select (submit_inquiry('{"budget_kind":"none","budget_max":"75 000","category":"malovani","title":"Výmalba chodby","description":"Výmalba chodby a schodiště, cenu nevím.","city":"Brno","term":"flexible","contact_name":"Eva","contact_phone":"777 123 457","contact_email":"nevim-088@example.cz"}'::jsonb) ->> 'id') as web2 \gset
reset role;
select t_eq((select (budget_kind is null and budget_min is null and budget_max is null)::int from app.inquiries where id = :'web2'), 1, '088: poptávka „Nevím“ se uloží bez rozpočtu');

-- ---------- nabídky v systému (029) ----------
set app.ares = 'on';
update companies set read_only = false, ico_verified_at = coalesce(ico_verified_at, now()) where id in (:'company_a', :'company_b');
reset app.ares;
insert into app.inquiries (status, confirmed_at, category, region, title, description, city, street, term, contact_name, contact_phone, contact_email, token_hash)
values ('open', now(), 'malovani', 'praha', 'Výmalba kanceláře 80 m2', 'Výmalba kanceláře, bílá, strop i stěny.', 'Praha', 'Dlouhá 5', 'month', 'Olga Zadavatelka', '+420 777 000 111', 'olga@example.cz', 'offer-test-1')
returning id as oinq \gset
delete from net._test_requests;
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select (send_offer(:'company_a', :'oinq', 18500, current_date + 7, '3 dny', 'Výmalbu zvládneme za tři dny včetně zakrytí nábytku.') ->> 'id')::uuid as offer_a \gset
select t_text(my_offer_for(:'company_a', :'oinq') #>> '{offer,status}', 'sent', 'řemeslník pošle nabídku');
select t_fails(format('select send_offer(%L, %L, 0, null, null, %L)', :'company_a', :'oinq', 'Nulová cena by neprošla.'), 'nabídka bez ceny nejde');
select t_fails(format('select send_offer(%L, %L, 100, null, null, %L)', :'company_b', :'oinq', 'Za cizí firmu nabídku neposílám.'), 'nabídku za cizí firmu poslat nejde');
select t_eq((send_offer(:'company_a', :'oinq', 17900, current_date + 7, '3 dny', 'Upravená cena po prohlídce fotek, včetně materiálu.') ->> 'new')::boolean::int, 0, 'nabídku jde upravit');
reset role;
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = 'olga@example.cz'), 1, 'zákazník dostane e-mail jen u první nabídky firmy');
select substring((select body ->> 'html' from net._test_requests where body -> 'to' ->> 0 = 'olga@example.cz' limit 1) from '/poptavky/sprava\?t=([0-9a-f]{64})') as otok \gset
select t_eq(length(:'otok'), 64, 'e-mail obsahuje odkaz na porovnání nabídek');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000b');
select (send_offer(:'company_b', :'oinq', 21000, null, '1 týden', 'Nabízíme výmalbu s dvouletou zárukou na práci.') ->> 'id')::uuid as offer_b \gset
select t_eq((my_offer_for(:'company_b', :'oinq') ->> 'count')::int, 2, 'firma vidí počet nabídek, ne cizí ceny');
select t_fails('select * from app.inquiry_offers', 'tabulka nabídek není přímo čitelná');
reset role;
set role anon;
select t_eq(jsonb_array_length(inquiry_offers(:'otok')), 2, 'zákazník vidí obě nabídky odkazem z e-mailu');
select t_text(inquiry_offers(:'otok') -> 0 ->> 'price', '17900.00', 'nejlevnější nabídka je první');
select t_eq(((inquiry_offers(:'otok') -> 0 ->> 'phone') is null)::int, 1, 'kontakt na firmu je skrytý do výběru');
select t_eq(((inquiry_offers(:'otok') -> 0 -> 'regions') = '["jihomoravsky", "olomoucky", "praha", "stredocesky", "zlinsky"]'::jsonb
              and jsonb_typeof(inquiry_offers(:'otok') -> 1 -> 'regions') = 'array')::int, 1, '080: u nabídky je oblast působení firmy');
select t_eq((inquiry_offers(repeat('0', 64)) is null)::int, 1, 'vymyšlený odkaz nabídky neukáže');
select t_text(confirm_inquiry(:'otok') ->> 'ok', 'true', 'odkaz z e-mailu o nabídce otevře správu poptávky');
reset role;
delete from net._test_requests;
set role anon;
select t_text(decide_offer(:'otok', :'offer_a', 'accept') ->> 'ok', 'true', 'zákazník vybere nabídku');
select t_fails(format('select decide_offer(%L, %L, %L)', :'otok', :'offer_b', 'accept'), 'druhou nabídku už vybrat nejde');
reset role;
select t_text((select status from app.inquiries where id = :'oinq'), 'closed', 'výběrem se poptávka uzavře');
select t_text((select status from app.inquiry_offers where id = :'offer_b'), 'declined', 'ostatní nabídky se odmítnou');
select t_eq((select count(*)::int from net._test_requests where body ->> 'subject' like 'Zákazník vybral vaši nabídku%' and body ->> 'html' like '%+420 777 000 111%'), 1, 'vybraná firma dostane kontakt na zákazníka');
select t_eq((select count(*)::int from net._test_requests where body ->> 'html' like '%vybral jinou nabídku%'), 1, 'ostatní firmy dostanou odmítnutí');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_text(my_offers(:'company_a') -> 0 #>> '{contact,phone}', '+420 777 000 111', 'vybraná firma vidí kontakt v aplikaci');
select t_login('00000000-0000-0000-0000-0000000000a1');
select t_eq(((my_offers(:'company_a') -> 0 -> 'contact') = 'null'::jsonb)::int, 1, 'kancelář u vybrané nabídky kontakt na zákazníka nevidí – jen majitel');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_eq(((my_offers(:'company_b') -> 0 -> 'contact') = 'null'::jsonb)::int, 1, 'odmítnutá firma kontakt nevidí');
select t_fails(format('select my_offers(%L)', :'company_a'), 'cizí nabídky nejsou vidět');
reset role;

-- ---------- kontaktní formulář (030) ----------
delete from net._test_requests;
set role anon;
select t_eq(send_contact_message('Jan Zájemce', 'jan@example.cz', 'remeslnik', 'Dobrý den, jak převedu faktury z Pohody?', 'iphash1')::int, 1, 'zpráva z kontaktního formuláře projde bez přihlášení');
select t_fails($q$select send_contact_message('J', 'jan@example.cz', 'jine', 'Krátká zpráva.')$q$, 'jméno je povinné');
select t_fails($q$select send_contact_message('Jan', 'neni-email', 'jine', 'Zpráva bez platného e-mailu.')$q$, 'neplatný e-mail neprojde');
select t_fails($q$select send_contact_message('Jan', 'jan@example.cz', 'spam', 'Neznámé téma zprávy.')$q$, 'neznámé téma neprojde');
select t_fails('select * from app.contact_messages', 'zprávy nejsou veřejně čitelné');
select send_contact_message('Jan Zájemce', 'jan@example.cz', 'jine', 'Druhá zpráva od stejného odesílatele.', 'iphash1') \g /dev/null
select send_contact_message('Jan Zájemce', 'jan@example.cz', 'jine', 'Třetí zpráva od stejného odesílatele.', 'iphash1') \g /dev/null
select t_fails($q$select send_contact_message('Jan Zájemce', 'jan@example.cz', 'jine', 'Čtvrtá zpráva za hodinu je moc.', 'iphash1')$q$, 'limit zpráv z jednoho e-mailu');
reset role;
select t_eq((select count(*)::int from net._test_requests where body ->> 'reply_to' = 'jan@example.cz' and body -> 'to' ->> 0 = 'info@iremeslo.cz'), 3, 'provozovatel dostane zprávu s odpovědí na odesílatele');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_fails('select admin_contact_messages()', 'zprávy vidí jen administrátor');
select t_login('00000000-0000-0000-0000-0000000000ad');
select t_eq(jsonb_array_length(admin_contact_messages()), 3, 'administrátor vidí přijaté zprávy');
reset role;

-- ---------- poptávky: limity, e-mail o zveřejnění, připomenutí (031) ----------
set role anon;
select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.9"}', false) \g /dev/null
select t_eq((select count(*)::int from (select submit_inquiry(jsonb_build_object('budget_min','10000','budget_max','20000','category','malovani','title','Výmalba pokoje ' || g,
  'description','Výmalba jednoho pokoje, bílá barva, strop.','city','Brno','term','flexible','contact_name','Pavel',
  'contact_phone','777 123 456','contact_email','pavel' || g || '@example.cz')) from generate_series(1, 5) g) x), 5, 'pět poptávek z jedné adresy projde');
select t_fails($q$select submit_inquiry(jsonb_build_object('budget_min','10000','budget_max','20000','category','malovani','title','Výmalba pokoje 6','description','Výmalba jednoho pokoje, bílá barva, strop.','city','Brno','term','flexible','contact_name','Pavel','contact_phone','777 123 456','contact_email','pavel6@example.cz'))$q$, 'šestá poptávka za hodinu z jedné adresy neprojde ani s jiným e-mailem');
select set_config('request.headers', '{"cf-connecting-ip":"198.51.100.7"}', false) \g /dev/null
select t_eq((submit_inquiry(jsonb_build_object('budget_min','10000','budget_max','20000','category','malovani','title','Výmalba chodby','description','Výmalba chodby a schodiště v domě.',
  'city','Brno','term','flexible','contact_name','Eva','contact_phone','777 123 456','contact_email','eva-jina@example.cz')) ->> 'id' is not null)::int, 1, 'ostatní poptávku zadají dál');
select set_config('request.headers', '', false) \g /dev/null
reset role;
select t_eq((select count(*)::int from app.inquiries where src_hash is not null and contact_email like 'pavel%@example.cz'), 5, 'ukládá se otisk adresy');
select t_eq((select count(*)::int from app.inquiries where src_hash like '%203.0.113%'), 0, 'samotná IP se neukládá');
delete from app.inquiries where contact_email like 'pavel%@example.cz' or contact_email = 'eva-jina@example.cz';

insert into app.inquiries (status, confirmed_at, category, region, title, description, city, term, contact_name, contact_email, token_hash)
values ('open', now() - interval '20 minutes', 'malovani', 'praha', 'Výmalba kuchyně', 'Výmalba kuchyně a spíže, bílá.', 'Praha', 'flexible', 'Hana', 'hana@example.cz', 'fu-1')
returning id as fu \gset
insert into app.inquiry_alerts_sent (company_id, inquiry_id) values (:'company_a', :'fu'), (:'company_b', :'fu');
delete from net._test_requests;
select app.process_inquiry_followups() \g /dev/null
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = 'hana@example.cz' and body ->> 'subject' like 'Poptávka je zveřejněná%'
  and body ->> 'html' like '%2 firmám%' and body ->> 'html' ~ '/poptavky/sprava\?t=[0-9a-f]{64}'), 1, 'zadavatel dostane e-mail o zveřejnění s počtem firem');
select app.process_inquiry_followups() \g /dev/null
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = 'hana@example.cz'), 1, 'e-mail o zveřejnění přijde jen jednou');
update app.inquiries set confirmed_at = now() - interval '8 days' where id = :'fu';
select app.process_inquiry_followups() \g /dev/null
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = 'hana@example.cz' and body ->> 'subject' like 'Poptávka po týdnu%'), 1, 'připomenutí po týdnu bez nabídek');
update app.inquiries set confirmed_at = now() - interval '15 days' where id = :'fu';
insert into app.inquiry_offers (inquiry_id, company_id, price, vat_note, message, valid_until)
values (:'fu', :'company_a', 9000, 'with_vat', 'Výmalbu kuchyně zvládneme za jeden den.', current_date + 14);
select app.process_inquiry_followups() \g /dev/null
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = 'hana@example.cz' and body ->> 'subject' like 'Je poptávka stále aktuální%'
  and body ->> 'html' like '%má 1 nabídku%'), 1, 'připomenutí po 14 dnech s počtem nabídek');
update app.inquiries set status = 'closed', remind14_at = null where id = :'fu';
select t_eq(app.process_inquiry_followups(), 0, 'uzavřené poptávce už nepíšeme');
reset role;

-- ---------- bezpečnost (033) ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
reset role;
set role anon;
select set_config('request.headers', '{"cf-connecting-ip":"192.0.2.44"}', false) \g /dev/null
select t_eq((select count(*)::int from (select signup_with_password('robot-reg' || g || '@example.cz', 'tajneheslo123') from generate_series(1, 5) g) x), 5, 'pět registrací z jedné adresy projde');
select t_fails($q$select signup_with_password('robot-reg6@example.cz', 'tajneheslo123')$q$, 'šestá registrace za hodinu z jedné adresy neprojde');
select set_config('request.headers', '{"cf-connecting-ip":"192.0.2.45"}', false) \g /dev/null
select t_eq((signup_with_password('jiny-clovek@example.cz', 'tajneheslo123') is not null)::int, 1, 'ostatní se registrují dál');
select set_config('request.headers', '', false) \g /dev/null
select report_error('web', '/app/zakazky', 'Cannot read properties of undefined', 'd1') \g /dev/null
select report_error('web', '/app/zakazky', 'Cannot read properties of undefined', 'd1') \g /dev/null
select report_error('web', '/cenik', 'Jiná chyba') \g /dev/null
select t_fails('select * from app.error_log', 'záznam chyb není veřejně čitelný');
select t_fails('select admin_errors()', 'chyby vidí jen administrátor');
reset role;
select t_eq((select count from app.error_log where route = '/app/zakazky'), 2, 'stejná chyba se sčítá do jednoho řádku');
select t_eq((select count(*)::int from app.error_log), 2, 'různé chyby mají vlastní řádek');
delete from net._test_requests;
select t_eq(app.send_error_digest()::int, 1, 'denní souhrn chyb se odešle');
select t_eq((select count(*)::int from net._test_requests where body ->> 'subject' like 'Chyby na webu%' and body ->> 'html' like '%2×%'), 1, 'souhrn obsahuje počet výskytů');
update app.error_log set handled_at = now();
select t_eq(app.send_error_digest()::int, 0, 'vyřešené chyby se neposílají');
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000000ad');
select t_eq(jsonb_array_length(admin_errors()), 2, 'administrátor vidí chyby');
reset role;
select t_eq((select count(*)::int from pg_policies where policyname = 'attachments_worker_insert' and with_check like '%( SELECT auth.uid()%'), 1, 'pravidla pracovníků vyhodnotí přihlášení jednou za dotaz');

-- ---------- analytika (034) ----------
select t_eq((select count(*)::int from app.funnel_log where event = 'offer_sent'), (select count(*)::int from app.inquiry_offers o join app.inquiries i on i.id = o.inquiry_id where not i.is_demo), 'každá nabídka je v trychtýři');
select t_eq(((select count(*) from app.funnel_log where event = 'offer_accepted') >= 1)::int, 1, 'vybraná nabídka je v trychtýři');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select touch_activity() \g /dev/null
select touch_activity() \g /dev/null
select t_fails('select admin_funnel()', 'trychtýř vidí jen administrátor');
select t_fails('select * from app.user_activity', 'aktivita uživatelů není veřejně čitelná');
reset role;
select t_eq((select count(*)::int from app.user_activity where user_id = '00000000-0000-0000-0000-00000000000a'), 1, 'aktivita se zapíše jednou za den');
set role anon;
select t_fails('select touch_activity()', 'aktivitu nezapíše nepřihlášený');
reset role;
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000000ad');
select t_eq((((admin_funnel() ->> 'active_7d')::int) >= 1)::int, 1, 'administrátor vidí aktivní uživatele');
select t_eq(((admin_funnel() -> 'total' ->> 'offers')::int >= 2)::int, 1, 'trychtýř počítá nabídky');
select t_eq((jsonb_array_length(admin_funnel() -> 'weekly')), 12, 'trychtýř má 12 týdnů');
reset role;

-- ---------- ověřená hodnocení (035) ----------
-- Olga vybrala nabídku firmy A (sekce 029, :'oinq', odkaz :'otok').
select name as firm_a from companies where id = :'company_a' \gset
set role anon;
select t_text(review_form(:'otok') ->> 'firm', :'firm_a', 'formulář hodnocení zná vybranou firmu');
select t_text(review_form(:'otok') ->> 'name_preview', 'Olga Z.', 'jméno se zobrazí zkráceně');
select t_fails(format('select submit_review(%L, 6, null, true)', :'otok'), 'víc než 5 hvězdiček nejde');
select t_eq((submit_review(:'otok', 5, 'Rychlé a čisté, doporučuji.', true) ->> 'updated')::boolean::int, 0, 'zákazník ohodnotí firmu');
select t_eq((submit_review(:'otok', 4, 'Rychlé a čisté.', false) ->> 'updated')::boolean::int, 1, 'hodnocení jde upravit, ne zdvojit');
select t_fails(format('select submit_review(%L, 5, null, true)', repeat('a', 64)), 'vymyšlený odkaz hodnotit nedovolí');
select t_fails('select * from app.reviews', 'tabulka hodnocení není přímo čitelná');
reset role;
select t_eq((select count(*)::int from app.reviews where inquiry_id = :'oinq'), 1, 'k poptávce je jedno hodnocení');
select t_text((select author from app.reviews where inquiry_id = :'oinq'), 'Zákazník', 'zákazník může hodnotit anonymně');
-- firma B (odmítnutá nabídka) hodnotit nejde: poptávka bez vybrané nabídky
insert into app.inquiries (status, confirmed_at, category, region, title, description, city, term, contact_name, contact_email, token_hash)
values ('open', now(), 'malovani', 'praha', 'Bez výběru', 'Poptávka bez vybrané nabídky.', 'Praha', 'flexible', 'Ivan', 'ivan@example.cz', encode(extensions.digest('rev-tok-x', 'sha256'), 'hex'))
returning id as rinq \gset
set role anon;
select t_fails($q$select submit_review('rev-tok-x', 5, null, true)$q$, 'bez vybrané nabídky hodnotit nejde');
select t_eq(((inquiry_offers(:'otok') -> 0 -> 'rating' ->> 'count')::int), 1, 'u nabídky je vidět počet hodnocení');
reset role;
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select reply_review(:'company_a', (select (my_reviews(:'company_a') -> 'items' -> 0 ->> 'id')::uuid), 'Děkujeme za důvěru!') \g /dev/null
select t_text(my_reviews(:'company_a') -> 'items' -> 0 ->> 'reply', 'Děkujeme za důvěru!', 'firma odpoví na hodnocení');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_fails(format('select my_reviews(%L)', :'company_a'), 'cizí firma hodnocení neupravuje ani nevidí v aplikaci');
reset role;
select id as rev_id from app.reviews where inquiry_id = :'oinq' \gset
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000000ad');
select admin_review_status(:'rev_id', 'hidden', 'test') \g /dev/null
reset role;
select t_eq((app.company_rating(:'company_a') ->> 'count')::int, 0, 'skryté hodnocení se nepočítá');
-- výzva k hodnocení
update app.reviews set status = 'published';
delete from app.reviews where inquiry_id = :'oinq';
update app.inquiry_offers set start_date = current_date + 7, decided_at = now() - interval '15 days', review_requested_at = null where inquiry_id = :'oinq' and status = 'accepted';
select t_eq(app.process_review_requests(), 0, 'před zahájením prací výzva nepřijde');
update app.inquiry_offers set start_date = current_date - 10 where inquiry_id = :'oinq' and status = 'accepted';
delete from net._test_requests;
select t_eq(app.process_review_requests(), 1, 'po 14 dnech přijde výzva k hodnocení');
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = 'olga@example.cz' and body ->> 'html' ~ '/hodnoceni\?t=[0-9a-f]{64}'), 1, 'výzva obsahuje odkaz na hodnocení');
select t_eq(app.process_review_requests(), 0, 'výzva přijde jen jednou');

-- ---------- zapomenuté heslo a pozvánky (036) ----------
delete from net._test_requests;
set role anon;
select set_config('request.headers', '{"cf-connecting-ip":"192.0.2.77"}', false) \g /dev/null
select t_eq(request_password_reset('nikdo-takovy@example.cz')::int, 1, 'neznámý e-mail: stejná odpověď jako u existujícího');
select t_eq(request_password_reset('novy.remeslnik@example.cz')::int, 1, 'žádost o nové heslo');
select set_config('request.headers', '', false) \g /dev/null
reset role;
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = 'nikdo-takovy@example.cz' and body ->> 'subject' = 'Účet na iRemeslo.cz'), 1, 'adresa bez účtu dostane vysvětlení, co dělat');
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = 'nikdo-takovy@example.cz' and body ->> 'html' ~ 'nove-heslo'), 0, 'adresa bez účtu nedostane odkaz na změnu hesla');
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = 'novy.remeslnik@example.cz' and body ->> 'subject' = 'Nové heslo k iRemeslo.cz'), 1, 'e-mail s odkazem na nové heslo');
select substring((select body ->> 'html' from net._test_requests where body -> 'to' ->> 0 = 'novy.remeslnik@example.cz' limit 1) from '/prihlaseni/nove-heslo\?t=([0-9a-f]{64})') as reset_tok \gset
set role anon;
select t_eq((password_reset_info(:'reset_tok') ->> 'ok')::boolean::int, 1, 'odkaz na nové heslo platí');
select t_fails(format('select reset_password(%L, %L)', :'reset_tok', 'kratke'), 'krátké nové heslo neprojde');
select t_text(reset_password(:'reset_tok', 'NoveHeslo2026'), 'novy.remeslnik@example.cz', 'heslo se změní');
select t_fails(format('select reset_password(%L, %L)', :'reset_tok', 'JesteJine2026'), 'odkaz nejde použít dvakrát');
select t_fails(format('select reset_password(%L, %L)', repeat('b', 64), 'JesteJine2026'), 'vymyšlený odkaz heslo nezmění');
reset role;
select t_eq((select count(*)::int from auth.users where email = 'novy.remeslnik@example.cz' and encrypted_password = extensions.crypt('NoveHeslo2026', encrypted_password)), 1, 'nové heslo platí');

-- pozvánky
update subscriptions set plan_id = 'bez_limitu' where company_id = :'company_a';
insert into employees (company_id, name) values (:'company_a', 'Nový Pracovník') returning id as inv_emp \gset
delete from net._test_requests;
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000b');
select t_fails(format('select invite_member(%L, %L, %L)', :'company_a', 'novy.remeslnik@example.cz', 'worker'), 'cizí firma zvát nemůže');
select t_login('00000000-0000-0000-0000-00000000000a');
select t_fails(format('select invite_member(%L, %L, %L)', :'company_a', 'neni-email', 'worker'), 'pozvánka na neplatný e-mail neprojde');
select t_eq((invite_member(:'company_a', 'Novy.Remeslnik@example.cz', 'worker', :'inv_emp') ->> 'ok')::boolean::int, 1, 'majitel pozve člověka e-mailem');
select t_eq(jsonb_array_length(company_invitations(:'company_a')), 1, 'majitel vidí čekající pozvánku');
reset role;
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = 'novy.remeslnik@example.cz' and body ->> 'subject' like '% vás zve do aplikace iRemeslo.cz'), 1, 'pozvánka přijde e-mailem');
select substring((select body ->> 'html' from net._test_requests where body -> 'to' ->> 0 = 'novy.remeslnik@example.cz' limit 1) from '/pozvanka\?t=([0-9a-f]{64})') as inv_tok \gset
set role anon;
select t_text(invitation_info(:'inv_tok') ->> 'email', 'novy.remeslnik@example.cz', 'stránka pozvánky zná e-mail');
reset role;
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000b');
select t_fails(format('select accept_invitation(%L)', :'inv_tok'), 'pozvánku nepřijme jiný e-mail');
select t_login(:'new_user');
select t_eq((accept_invitation(:'inv_tok') = :'company_a'::uuid)::int, 1, 'pozvaný pozvánku přijme');
reset role;
select t_text((select role from memberships where company_id = :'company_a' and user_id = :'new_user'), 'worker', 'pozvaný je pracovník firmy');
select t_eq((select count(*)::int from employees where id = :'inv_emp' and user_id = :'new_user'), 1, 'přihlášení se propojí s kartou zaměstnance');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_fails(format('select invite_member(%L, %L, %L)', :'company_a', 'novy.remeslnik@example.cz', 'worker'), 'člena firmy nejde pozvat znovu');
reset role;
delete from memberships where company_id = :'company_a' and user_id = :'new_user';
update employees set user_id = null where id = :'inv_emp';

-- ---------- sklad (037) ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
insert into stock_items (company_id, name, unit, min_qty, purchase_price) values (:'company_a', 'Malířská barva 15 kg', 'ks', 5, 520) returning id as stk \gset
select t_eq((stock_move(:'stk', 'in', 12, null, 'Nákup DEK') = 12)::int, 1, 'příjem na sklad');
select t_eq((stock_move(:'stk', 'out', 4, null, null) = 8)::int, 1, 'výdej ze skladu');
select t_fails(format('select stock_move(%L, %L, 100)', :'stk', 'out'), 'vydat víc, než je na skladě, nejde');
select t_eq((stock_move(:'stk', 'count', 7, null, 'Inventura') = 7)::int, 1, 'inventura nastaví skutečný stav');
select t_fails(format('update stock_items set qty = 999 where id = %L', :'stk'), 'množství nejde přepsat bez pohybu');
select t_eq(t_affected(format($q$update stock_items set name = 'Barva bílá 15 kg', min_qty = 3 where id = %L$q$, :'stk')), 1, 'položku jde upravit');
select t_eq((select count(*)::int from stock_movements where item_id = :'stk'), 3, 'historie pohybů');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_eq((select count(*)::int from stock_items where id = :'stk'), 0, 'cizí firma sklad nevidí');
select t_fails(format('select stock_move(%L, %L, 1)', :'stk', 'out'), 'cizí firma ze skladu nevydá');
select t_eq(t_affected(format('delete from stock_items where id = %L', :'stk')), 0, 'cizí firma položku nesmaže');
select t_login('00000000-0000-0000-0000-00000000000a');
select t_eq(t_affected(format('delete from stock_items where id = %L', :'stk')), 1, 'položku jde smazat');
select t_eq((select count(*)::int from stock_movements where item_id = :'stk'), 0, 's položkou zmizí i její pohyby');
reset role;

-- ---------- stroje a auta (038) ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
insert into assets (company_id, name, kind, unit, purchase_price, residual_value, lifetime_units, running_cost, annual_costs, units_per_year)
values (:'company_a', 'Dodávka Transit', 'vehicle', 'km', 900000, 200000, 250000, 3.5, 36000, 40000) returning id as asset_id \gset
select t_fails(format($q$insert into assets (company_id, name, unit, purchase_price, residual_value, lifetime_units) values (%L, 'X', 'km', 100, 200, 10)$q$, :'company_a'), 'zůstatková hodnota nesmí být vyšší než cena');
select t_fails(format($q$insert into assets (company_id, name, unit, purchase_price, lifetime_units) values (%L, 'X', 'km', 100, 0)$q$, :'company_a'), 'životnost musí být kladná');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_eq((select count(*)::int from assets where id = :'asset_id'), 0, 'cizí firma stroje nevidí');
select t_eq(t_affected(format('delete from assets where id = %L', :'asset_id')), 0, 'cizí firma stroj nesmaže');
select t_login('00000000-0000-0000-0000-00000000000a');
select t_eq(t_affected(format('delete from assets where id = %L', :'asset_id')), 1, 'stroj jde smazat');
reset role;

-- ---------- nový ceník a limity tarifů (039) ----------
select t_eq((select count(*)::int from plans where is_public and price_month > 0), 3, 'tři veřejné placené tarify');
select t_eq((app.plan_has(:'company_a', 'stock'))::int, 1, 'starý / neomezený tarif má sklad');
update subscriptions set plan_id = 'start' where company_id = :'company_a';
select t_eq((app.plan_has(:'company_a', 'stock'))::int, 0, 'Start nemá sklad');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_fails(format($q$insert into stock_items (company_id, name) values (%L, 'Barva')$q$, :'company_a'), 'v tarifu Start nejde přidat položku skladu');
select t_fails(format($q$insert into assets (company_id, name, unit, purchase_price, lifetime_units) values (%L, 'Dodávka', 'km', 1000, 100)$q$, :'company_a'), 'v tarifu Start nejde přidat stroj');
select t_fails(format('select invite_member(%L, %L, %L)', :'company_a', 'parta@example.cz', 'worker'), 'v tarifu Start nejde pozvat pracovníka');
select t_eq((ai_quota(:'company_a') ->> 'receipts_limit')::int, 20, 'Start: 20 čtení účtenek měsíčně');
select t_eq((my_subscription(:'company_a') ->> 'plan_id' = 'start')::int, 1, 'aplikace zná tarif firmy');
reset role;
select plan_id as plan_b from subscriptions where company_id = :'company_b' \gset
insert into memberships (company_id, user_id, role) values (:'company_b', :'new_user', 'worker');
update subscriptions set plan_id = 'start' where company_id = :'company_b';
select t_eq(app.contact_limit(:'new_user'), 15, 'Start: 15 kontaktů z poptávek měsíčně');
update subscriptions set plan_id = :'plan_b' where company_id = :'company_b';
select t_eq((app.contact_limit(:'new_user') is null)::int, 1, 'neomezený tarif: kontakty bez limitu');
delete from memberships where company_id = :'company_b' and user_id = :'new_user';
update subscriptions set plan_id = 'profi' where company_id = :'company_a';
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_eq(t_affected(format($q$insert into stock_items (company_id, name) values (%L, 'Barva Profi')$q$, :'company_a')), 1, 'v tarifu Profi sklad funguje');
select t_eq((ai_quota(:'company_a') ->> 'receipts_limit')::int, 100, 'Profi: 100 čtení účtenek');
reset role;
delete from stock_items where company_id = :'company_a';
update subscriptions set plan_id = 'bez_limitu' where company_id = :'company_a';

-- ---------- schválení nabídky zákazníkem (041) ----------
reset role;
update jobs set status = 'inquiry' where id = :'job_a';
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000b');
select t_fails(format('select send_quote(%L)', :'cn1'), 'cizí firma nemůže poslat moji nabídku');
select t_fails(format('select job_history(%L, %L)', :'company_a', :'job_a'), 'cizí firma nevidí historii mé zakázky');
select t_login('00000000-0000-0000-0000-00000000000a');
select t_fails(format('select send_quote(%L, %L)', :'cn1', 'neni-email'), 'nabídku nejde poslat na neplatný e-mail');
select send_quote(:'cn1', 'delivered+nabidka@resend.dev') ->> 'link' as q_link \gset
select regexp_replace(:'q_link', '^.*/nabidka/', '') as q_token \gset
select t_eq((length(:'q_token') = 64)::int, 1, 'odkaz na nabídku má 256 bitů náhody');
select t_text((select status from documents where id = :'cn1'), 'sent', 'odeslaná nabídka má stav odesláno');
select t_text((select status from jobs where id = :'job_a'), 'quote_sent', 'zakázka po odeslání nabídky: nabídka odeslána');
reset role;
select t_eq((select count(*)::int from app.quote_links where token_hash = :'q_token'), 0, 'v databázi je jen otisk odkazu, ne odkaz');
set role anon;
select t_text(get_quote('a' || repeat('0', 63)) ->> 'state', 'invalid', 'vymyšlený odkaz nic neukáže');
select t_text(get_quote(:'q_token') ->> 'state', 'open', 'zákazník otevře nabídku bez registrace');
select t_text(get_quote(:'q_token') #>> '{document,number}', 'CN-2026-001', 'zákazník vidí číslo nabídky');
select t_fails('select count(*) from app.quote_links', 'odkazy nejsou čitelné bez funkce');
select t_fails(format('select decide_quote(%L, %L, %L)', :'q_token', 'accepted', 'J'), 'přijetí bez jména neprojde');
select t_fails(format('select decide_quote(%L, %L, %L)', :'q_token', 'maybe', 'Jan Novák'), 'neznámé rozhodnutí neprojde');
-- dotaz k nabídce (104)
select t_fails(format('select ask_quote(%L, %L, %L)', :'q_token', 'cena', 'abc'), 'prázdný dotaz neprojde');
select t_fails(format('select ask_quote(%L, %L, %L)', :'q_token', 'nevim', 'Kdy můžete začít?'), 'neznámé téma dotazu neprojde');
select t_fails(format('select ask_quote(%L, %L, %L)', 'a' || repeat('0', 63), 'cena', 'Kdy můžete začít?'), 'dotaz přes vymyšlený odkaz neprojde');
select t_fails(format('select ask_quote(%L, %L, %L, %L, %L)', :'q_token', 'cena', 'Kdy můžete začít?', 'Jan', 'neni-email'), 'dotaz s neplatným e-mailem neprojde');
select t_text(ask_quote(:'q_token', 'realizace', 'Kdy můžete začít a jak dlouho to potrvá?', 'Jan Novák', null, '777 123 456') ->> 'ok', 'true', 'zákazník pošle dotaz k nabídce');
select t_fails('select count(*) from app.quote_questions', 'dotazy nejsou čitelné bez funkce');
reset role;
select t_eq((select count(*)::int from app.quote_questions where document_id = :'cn1' and email = 'delivered+nabidka@resend.dev'), 1, 'dotaz se uloží s e-mailem, kam přišla nabídka');
select t_eq((select count(*)::int from app.quote_links where document_id = :'cn1' and reminder_of is null and not reminders_off), 0, 'po dotazu se připomínky nabídky zastaví');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_eq(jsonb_array_length(quote_status(:'cn1') -> 'questions'), 1, 'firma vidí dotaz u nabídky');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_eq((quote_status(:'cn1') is null)::int, 1, 'cizí firma dotaz nevidí');
reset role;
set role anon;
select t_text(decide_quote(:'q_token', 'accepted', 'Jan Novák', 'Začít prosím v pondělí') ->> 'decision', 'accepted', 'zákazník nabídku přijme');
select t_fails(format('select decide_quote(%L, %L, %L)', :'q_token', 'rejected', 'Jan Novák'), 'o nabídce nejde rozhodnout podruhé');
select t_text(get_quote(:'q_token') ->> 'state', 'accepted', 'po přijetí odkaz ukazuje přijatou nabídku');
reset role;
select t_text((select status from jobs where id = :'job_a'), 'approved', 'přijatá nabídka: zakázka odsouhlasena');
select t_text((select name from app.quote_decisions where document_id = :'cn1'), 'Jan Novák', 'uloží se jméno zákazníka');
select t_eq((select count(*)::int from app.quote_decisions where document_id = :'cn1' and decided_at is not null), 1, 'uloží se čas rozhodnutí');
select t_eq((select count(*)::int from app.funnel_log where event in ('quote_sent', 'quote_accepted')), 2, 'odeslání a přijetí nabídky jsou v analytice');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_text(quote_status(:'cn1') #>> '{decision,decision}', 'accepted', 'řemeslník vidí rozhodnutí zákazníka');
select t_fails(format('select send_quote(%L)', :'cn1'), 'rozhodnutou nabídku nejde poslat znovu');
select t_eq((select count(*)::int from jsonb_array_elements(job_history(:'company_a', :'job_a')) e where e ->> 'kind' in ('quote_sent', 'quote_accepted', 'quote_opened')), 3,
  'historie zakázky: odeslání, otevření a přijetí nabídky');
-- verze: nová nabídka ke stejné zakázce nahradí odkaz na starší
insert into documents (company_id, job_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'job_a', 'quote', 'standard', 70000, '{"kind":"quote","lines":[{"description":"Nátěr v2"}]}') returning id as cn2 \gset
select issue_document(:'cn2', '2026-11-23') \g /dev/null
insert into documents (company_id, job_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'job_a', 'quote', 'standard', 68000, '{"kind":"quote","lines":[{"description":"Nátěr v3"}]}') returning id as cn3 \gset
select issue_document(:'cn3', '2026-11-24') \g /dev/null
select regexp_replace(send_quote(:'cn2') ->> 'link', '^.*/nabidka/', '') as q2_token \gset
select t_eq((send_quote(:'cn3') ->> 'version')::int, 3, 'třetí nabídka k zakázce je 3. verze');
set role anon;
select t_text(get_quote(:'q2_token') ->> 'state', 'superseded', 'starší verze nabídky je nahrazená novější');
select t_fails(format('select decide_quote(%L, %L, %L)', :'q2_token', 'accepted', 'Jan Novák'), 'nahrazenou verzi nejde přijmout');
reset role;
select t_text((select status from jobs where id = :'job_a'), 'quote_sent', '085: nová verze po přijetí čeká znovu na schválení zákazníkem');

-- ---------- připomínka nabídky zákazníkovi (084) ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
insert into documents (company_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'client_a', 'quote', 'standard', 12000, '{"kind":"quote","lines":[{"description":"Obklad"}]}') returning id as cn4 \gset
select issue_document(:'cn4', '2026-11-24') \g /dev/null
select regexp_replace(send_quote(:'cn4', 'delivered+pripominka@resend.dev') ->> 'link', '^.*/nabidka/', '') as q4_token \gset
select t_eq((quote_status(:'cn4') #>> '{link,reminders,sent}')::int, 0, '084: po odeslání žádná připomínka');
select t_eq((quote_status(:'cn4') #> '{link,reminders,next}' <> 'null'::jsonb)::int, 1, '084: řemeslník vidí, kdy půjde připomínka');
reset role;
select t_eq(app.process_quote_reminders(true), 0, '084: čerstvě poslanou nabídku nepřipomíná');
update app.quote_links set created_at = now() - interval '4 days' where document_id = :'cn4';
select t_eq(app.process_quote_reminders(true), 1, '084: po 3 dnech bez rozhodnutí odejde první připomínka');
select t_eq((select count(*)::int from app.quote_links where document_id = :'cn4' and reminder_of is not null), 1, '084: připomínka nese nový odkaz');
select t_eq(app.process_quote_reminders(true), 0, '084: druhá připomínka až po 7 dnech');
update app.quote_links set created_at = now() - interval '8 days' where document_id = :'cn4' and reminder_of is null;
select t_eq(app.process_quote_reminders(true), 1, '084: po 7 dnech druhá (poslední) připomínka');
update app.quote_links set created_at = now() - interval '20 days' where document_id = :'cn4' and reminder_of is null;
select t_eq(app.process_quote_reminders(true), 0, '084: víc než dvě připomínky nepošle');
set role anon;
select t_text(get_quote(:'q4_token') ->> 'state', 'open', '084: původní odkaz z prvního e-mailu dál platí');
reset role;
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_eq((quote_status(:'cn4') #>> '{link,reminders,sent}')::int, 2, '084: řemeslník vidí počet připomínek');
select t_eq((select count(*)::int from jsonb_array_elements(job_history(:'company_a', :'job_a')) e where e ->> 'kind' = 'quote_reminded'), 0, '084: nabídka bez zakázky není v historii cizí zakázky');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_fails(format('select set_quote_reminders(%L, false)', :'cn4'), '084: cizí firma připomínky nevypne');
select t_login('00000000-0000-0000-0000-00000000000a');
-- vypnutí: nová nabídka, vypnout, po 4 dnech nic
insert into documents (company_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'client_a', 'quote', 'standard', 9000, '{"kind":"quote","lines":[{"description":"Spárování"}]}') returning id as cn5 \gset
select issue_document(:'cn5', '2026-11-24') \g /dev/null
select send_quote(:'cn5', 'delivered+pripominka@resend.dev') \g /dev/null
select t_eq(set_quote_reminders(:'cn5', false)::int, 1, '084: řemeslník připomínky vypne');
reset role;
update app.quote_links set created_at = now() - interval '4 days' where document_id = :'cn5';
select t_eq(app.process_quote_reminders(true), 0, '084: vypnutá připomínka nejde');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select set_quote_reminders(:'cn5', true) \g /dev/null
-- jen odkaz (bez e-mailu) a rozhodnutá nabídka se nepřipomínají
insert into documents (company_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'client_a', 'quote', 'standard', 5000, '{"kind":"quote","lines":[{"description":"Silikon"}]}') returning id as cn6 \gset
select issue_document(:'cn6', '2026-11-24') \g /dev/null
select send_quote(:'cn6') \g /dev/null
reset role;
update app.quote_links set created_at = now() - interval '4 days' where document_id in (:'cn5', :'cn6');
insert into app.quote_decisions (document_id, company_id, decision, name) values (:'cn5', :'company_a', 'rejected', 'Test');
select t_eq(app.process_quote_reminders(true), 0, '084: rozhodnutou nabídku ani nabídku poslanou jen odkazem nepřipomíná');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_fails('select app.process_quote_reminders(true)', '084: plánovač nejde spustit z aplikace');
reset role;

-- ---------- jednodušší nabídka, stav zakázky (085) ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_text(set_job_done(:'job_a2', true), 'done', '085: Hotovo dokončí zakázku');
select t_text(set_job_done(:'job_a2', false), 'inquiry', '085: vrácení obnoví předchozí stav (ne Schváleno)');
select t_fails(format('select set_job_done(%L, false)', :'job_a2'), '085: nedokončenou zakázku nejde „vracet“');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_fails(format('select set_job_done(%L, true)', :'job_a2'), '085: cizí firma zakázku nedokončí');
reset role;
insert into jobs (company_id, title, client_id, status) values (:'company_a', 'Omylem schválená', :'client_a', 'approved') returning id as job_a3 \gset
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
insert into documents (company_id, job_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'job_a3', 'quote', 'standard', 3000, '{"kind":"quote","lines":[{"description":"Oprava"}]}') returning id as cn7 \gset
select issue_document(:'cn7', '2026-12-08') \g /dev/null
select send_quote(:'cn7', 'delivered+cn7@resend.dev') \g /dev/null
reset role;
select t_text((select status from jobs where id = :'job_a3'), 'quote_sent', '085: odeslání nabídky opraví stav Schváleno bez souhlasu zákazníka');
select t_eq((select count(*)::int from pg_proc where proname in ('send_quote', 'process_quote_reminders') and prosrc like '%Cena celkem%'), 0, '085: e-mail s nabídkou ani připomínka neuvádí cenu');

set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_eq((select count(*)::int from jsonb_array_elements(my_quotes(:'company_a')) e where e ->> 'id' = :'cn7' and e ->> 'sent_to' = 'delivered+cn7@resend.dev'), 1, '086: přehled nabídek ukáže odeslanou nabídku');
select t_eq((select count(*)::int from jsonb_array_elements(my_quotes(:'company_a')) e where e ->> 'id' = :'cn1' and e ->> 'decision' = 'accepted'), 1, '086: přehled ukáže přijetí zákazníkem');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_fails(format('select my_quotes(%L)', :'company_a'), '086: cizí firma nabídky nevidí');
reset role;

-- ---------- zájemci o SVJ (042) ----------
set role anon;
select t_fails(format('select svj_waitlist_join(%L, %L)', 'spatny', 'vybor'), 'zájemce o SVJ musí mít platný e-mail');
select t_fails(format('select svj_waitlist_join(%L, %L)', 'vybor@svj-test.cz', 'hacker'), 'neznámá role neprojde');
select t_eq(svj_waitlist_join('vybor@svj-test.cz', 'vybor', 24, 'Brno')::int, 1, 'zájemce o SVJ se přihlásí bez účtu');
select t_eq(svj_waitlist_join('VYBOR@svj-test.cz', 'spravce')::int, 1, 'opakovaná přihláška jen aktualizuje údaje');
select t_fails('select count(*) from app.svj_waitlist', 'seznam zájemců není veřejně čitelný');
select t_fails('select admin_svj_waitlist()', 'seznam zájemců vidí jen administrátor');
reset role;
select t_eq((select count(*)::int from app.svj_waitlist where email = 'vybor@svj-test.cz' and role = 'spravce' and units = 24), 1, 'jeden zájemce, aktuální role, počet jednotek zůstal');

-- ---------- čtečka čárových kódů (043) ----------
select t_eq(app.gtin_ok('8594000123453')::int, 1, 'platný EAN-13 projde');
select t_eq(app.gtin_ok('8594000123458')::int, 0, 'EAN se špatnou kontrolní číslicí neprojde');
select t_eq(app.gtin_ok('96385074')::int, 1, 'platný EAN-8 projde');
select t_eq(app.gtin_ok('ABC-123')::int, 0, 'vlastní kód není EAN');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
insert into stock_items (company_id, name, unit, code) values (:'company_a', 'Penetrace hloubková 5 l', 'ks', '8594000123453') returning id as scan_item \gset
insert into stock_items (company_id, name, code) values (:'company_a', 'Interní šroubky', 'SR-12');
select t_text(barcode_lookup(:'company_a', ' 8594000123453 ') #>> '{item,name}', 'Penetrace hloubková 5 l', 'naskenovaný kód najde vlastní položku');
select t_eq((barcode_lookup(:'company_a', '8594000123453') -> 'item' ? 'purchase_price')::int, 1, 'u vlastní položky je i cena (vlastní data)');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_fails(format('select barcode_lookup(%L, %L)', :'company_a', '8594000123453'), 'cizí firma nehledá v mém skladu');
select t_eq((barcode_lookup(:'company_b', '8594000123453') -> 'item' is null)::int, 1, 'jiná firma moji položku nevidí');
select t_text(barcode_lookup(:'company_b', '8594000123453') #>> '{suggestion,name}', 'Penetrace hloubková 5 l', 'jiná firma dostane jen návrh názvu výrobku');
select t_eq(((barcode_lookup(:'company_b', '8594000123453') -> 'suggestion') ? 'purchase_price')::int, 0, 'návrh neobsahuje cenu ani množství');
select t_eq((barcode_lookup(:'company_b', 'SR-12') -> 'suggestion' = 'null'::jsonb or barcode_lookup(:'company_b', 'SR-12') -> 'suggestion' is null)::int, 1, 'vlastní (ne-EAN) kódy se nesdílí');
select t_fails('select count(*) from app.barcode_names', 'sdílené názvy nejdou číst přímo');
reset role;
delete from stock_items where company_id = :'company_a' and code in ('8594000123453', 'SR-12');

-- ---------- skutečnost a vícepráce u zakázky (044) ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select save_job(:'company_a', jsonb_build_object('title', 'Skutečnost test', 'vat_mode', 'standard', 'vat_rate', 21,
  'work', jsonb_build_array(jsonb_build_object('description', 'Výmalba', 'qty', 100, 'qty_actual', 110, 'unit', 'm²', 'unit_price', 100),
                            jsonb_build_object('description', 'Oprava omítky', 'qty', 5, 'unit', 'm²', 'unit_price', 300, 'extra', true)),
  'materials', jsonb_build_array(jsonb_build_object('description', 'Sádra', 'qty_planned', 2, 'unit', 'bal.', 'purchase_price', 100, 'sale_price', 150, 'billable', true, 'extra', true)),
  'expenses', jsonb_build_array(jsonb_build_object('description', 'Lešení navíc', 'qty_planned', 1, 'unit_price', 1200, 'extra', true)))) as act_job \gset
select t_eq((select count(*)::int from job_work_items where job_id = :'act_job' and qty_actual = 110 and not extra), 1, 'uloží se skutečně provedené množství práce');
select t_eq((select count(*)::int from job_work_items where job_id = :'act_job' and extra), 1, 'uloží se vícepráce');
select t_eq((select count(*)::int from job_materials where job_id = :'act_job' and extra), 1, 'uloží se dodatečný materiál');
select t_eq((select count(*)::int from job_expenses where job_id = :'act_job' and extra), 1, 'uloží se dodatečný náklad');
select save_job(:'company_a', jsonb_build_object('id', :'act_job', 'title', 'Skutečnost test', 'vat_mode', 'standard', 'vat_rate', 21,
  'work', jsonb_build_array(jsonb_build_object('description', 'Výmalba', 'qty', 100, 'unit', 'm²', 'unit_price', 100)))) \g /dev/null
select t_eq((select count(*)::int from job_work_items where job_id = :'act_job' and qty_actual is null and not extra), 1, 'starý formát bez nových polí funguje (zpětná kompatibilita)');
reset role;
delete from jobs where id = :'act_job';

-- ---------- zapomenuté heslo bez účtu (045) ----------
reset role;
select count(*) as nb_before from app.email_log where kind = 'password_reset_no_account' and to_email = 'bez-uctu@example.cz' \gset
set role anon;
select t_eq(request_password_reset('Bez-Uctu@example.cz')::int, 1, 'e-mail bez účtu: stránka odpoví stejně');
select t_eq(request_password_reset('bez-uctu@example.cz')::int, 1, 'druhá žádost pro stejnou adresu');
reset role;
select t_eq((select count(*) from app.email_log where kind = 'password_reset_no_account' and to_email = 'bez-uctu@example.cz') - :nb_before, 1,
  'na adresu bez účtu přijde vysvětlení jen jednou za 24 hodin');
select t_eq((select count(*)::int from app.password_reset_log where email_hash is not null and email_hash !~ '@'), (select count(*)::int from app.password_reset_log where email_hash is not null),
  'v záznamu žádostí je jen otisk e-mailu, ne adresa');

-- ---------- milníky firem a historie předplatného (046) ----------
reset role;
select t_eq((select count(*)::int from app.company_milestones where company_id = :'company_a' and event in ('company_created', 'first_job', 'first_quote', 'first_invoice')), 4,
  'firma A má milníky založení, první zakázka, nabídka a faktura');
select t_eq((select count(*)::int from app.company_milestones where company_id = :'company_a' and event = 'first_job'), 1, 'milník se zapíše jen jednou');
insert into jobs (company_id, title) values (:'company_b', 'Další zakázka B');
select t_eq((select count(*)::int from app.company_milestones where company_id = :'company_b' and event = 'first_job'), 1, 'další zakázka milník nezdvojí');
delete from jobs where company_id = :'company_b';
select t_eq((select count(*)::int from app.company_milestones where company_id = :'company_b' and event = 'first_job'), 1, 'milník přežije smazání zakázek');
insert into public.subscriptions (company_id, plan_id, status) values (:'company_b', 'zkusebni', 'trialing')
  on conflict (company_id) do update set plan_id = 'zkusebni', status = 'trialing';
select count(*) as sl_before from app.subscription_log where company_id = :'company_b' \gset
update public.subscriptions set plan_id = 'start', status = 'active' where company_id = :'company_b';
update public.subscriptions set plan_id = 'profi' where company_id = :'company_b';
update public.subscriptions set plan_id = 'start' where company_id = :'company_b';
update public.subscriptions set period_end = current_date + 30 where company_id = :'company_b';
update public.subscriptions set status = 'canceled' where company_id = :'company_b';
select t_text((select string_agg(kind, ',' order by id) from (select * from app.subscription_log where company_id = :'company_b' order by id offset :sl_before) x
  where kind <> 'start' and kind <> 'other'), 'activation,upgrade,downgrade,cancel', 'předplatné: aktivace, vyšší tarif, nižší tarif, zrušení (změna data se nezapíše)');
select (select count(*) from app.subscription_log where kind = 'cancel') as n_cancel, (select count(*) from app.company_milestones where event = 'first_invoice') as n_inv \gset
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_fails('select count(*) from app.company_milestones', 'firma milníky přímo nečte');
select t_fails('select admin_activation()', 'přehled aktivace vidí jen provozovatel');
select t_login('00000000-0000-0000-0000-0000000000ad');
select t_eq((select jsonb_array_length(admin_activation() -> 'cohorts')), 12, 'přehled aktivace má 12 týdnů');
select t_eq((select (admin_activation() -> 'subscriptions' ->> 'cancels')::int), (:n_cancel)::int, 'přehled počítá zrušení předplatného');
select t_eq((select (admin_activation() -> 'totals' ->> 'first_invoice')::int), (:n_inv)::int, 'přehled počítá první faktury');
reset role;

-- ---------- automatická cena paliva u aut (048) ----------
reset role;
insert into public.assets (company_id, name, kind, unit, purchase_price, lifetime_units, fuel_type, fuel_consumption)
  values (:'company_a', 'Dodávka nafta', 'vehicle', 'km', 900000, 250000, 'diesel', 9.5) returning id as car_auto \gset
insert into public.assets (company_id, name, kind, unit, purchase_price, lifetime_units, fuel_price, fuel_consumption)
  values (:'company_a', 'Dodávka vlastní cena', 'vehicle', 'km', 900000, 250000, 40, 10) returning id as car_manual \gset
insert into public.assets (company_id, name, kind, unit, purchase_price, lifetime_units, running_cost, fuel_type, fuel_price, fuel_consumption)
  values (:'company_a', 'Airless', 'machine', 'hod', 120000, 1500, 15, 'diesel', 40, 5) returning id as machine \gset
select t_text((select fuel_price::text from assets where id = :'car_auto'), '35.88', 'plátce DPH: nafta 43,41 Kč s DPH → 35,88 Kč bez DPH');
select t_text((select running_cost::text from assets where id = :'car_auto'), '3.41', 'plátce: palivo na 1 km = 35,88 × 9,5 / 100 = 3,41 Kč');
insert into public.assets (company_id, name, kind, unit, purchase_price, lifetime_units, fuel_type, fuel_consumption)
  values (:'company_b', 'Auto neplátce', 'vehicle', 'km', 300000, 250000, 'diesel', 9.5) returning id as car_nonpayer \gset
select t_text((select fuel_price::text || ' ' || running_cost::text from assets where id = :'car_nonpayer'), '43.41 4.12', 'neplátce DPH: nafta s DPH 43,41 × 9,5 = 4,12 Kč/km');
select t_text((select running_cost::text from assets where id = :'car_manual'), '4.00', 'vlastní cena 40 Kč × 10 l = 4,00 Kč/km');
select t_eq((select count(*)::int from assets where id = :'machine' and fuel_type is null and fuel_price is null and running_cost = 15), 1, 'stroj za hodinu palivo za litr nemá, provoz zůstane');
-- stažené CSV z ČSÚ (zkrácené): nový týden pro naftu, starší týden pro benzín
insert into net._http_response (id, status_code, content) values (990001, 200,
'"Ukazatel","IndicatorType","Druh PHM","CENPHM","Území","Uz0","Týdny","CASTPHM","Hodnota","MJ_TEXT","MJ_SYMBOL"
"Průměrná cena pohonných hmot (Kč/litr)","6621T","Motorová nafta","0722101","Česko","CZ"," 48. týden 2026","2026-W48","43.41","koruna česká","Kč"
"Průměrná cena pohonných hmot (Kč/litr)","6621T","Motorová nafta","0722101","Česko","CZ"," 49. týden 2026","2026-W49","42.00","koruna česká","Kč"
"Index","6621TI","Motorová nafta","0722101","Česko","CZ"," 49. týden 2026","2026-W49","99.1","",""
"Průměrná cena pohonných hmot (Kč/litr)","6621T","Benzin automobilový bezolovnatý Natural 95 oktanu","0722201","Česko","CZ"," 47. týden 2026","2026-W47","39.44","koruna česká","Kč"
"Průměrná cena pohonných hmot (Kč/litr)","6621T","LPG","0722301","Česko","CZ"," 49. týden 2026","2026-W49","999.00","koruna česká","Kč"
');
insert into app.fuel_price_requests (request_id, requested_at) values (990001, now() - interval '1 minute');
select app.process_fuel_prices();
select t_text((select price::text || ' ' || week from public.fuel_prices where fuel = 'diesel'), '42.00 2026-W49', 'nafta: vezme se poslední týden z ČSÚ');
select t_text((select price::text from public.fuel_prices where fuel = 'petrol'), '38.35', 'benzín: starší týden novější cenu nepřepíše');
select t_text((select price::text from public.fuel_prices where fuel = 'lpg'), '26.32', 'nesmyslná cena (999 Kč) se ignoruje');
select t_text((select running_cost::text from assets where id = :'car_auto'), '3.30', 'plátce: auto se přepočítalo samo (42 / 1,21 = 34,71 × 9,5 / 100)');
select t_text((select running_cost::text from assets where id = :'car_nonpayer'), '3.99', 'neplátce: auto se přepočítalo samo (42 × 9,5 / 100)');
select t_text((select running_cost::text from assets where id = :'car_manual'), '4.00', 'auto s vlastní cenou se nemění');
select t_text((select status from app.fuel_price_requests where request_id = 990001), 'done', 'dotaz je zpracovaný');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_eq((select count(*)::int from fuel_prices), 3, 'přihlášený vidí aktuální ceny paliv');
select t_fails($q$update fuel_prices set price = 10 where fuel = 'diesel'$q$, 'firma ceny paliv měnit nemůže');
select t_fails($q$delete from fuel_prices$q$, 'firma ceny paliv nesmaže');
update assets set fuel_consumption = 8 where id = :'car_auto';
select t_text((select running_cost::text from assets where id = :'car_auto'), '2.78', 'změna spotřeby přepočítá cenu za km (34,71 × 8 / 100)');
reset role;
update public.companies set vat_payer = false where id = :'company_a';
select t_text((select fuel_price::text || ' ' || running_cost::text from assets where id = :'car_auto'), '42.00 3.36', 'firma přestala být plátcem → auto se přepočítá na cenu s DPH');
update public.companies set vat_payer = true where id = :'company_a';
select t_text((select fuel_price::text from assets where id = :'car_auto'), '34.71', 'a zpět na plátce → bez DPH');
select t_text((select running_cost::text from assets where id = :'car_manual'), '4.00', 'vlastní cena se při změně plátce nemění');

-- ---------- ojeté auto (049) ----------
reset role;
update public.assets set used_at_purchase = 120000 where id = :'car_auto';
select t_eq((select used_at_purchase from assets where id = :'car_auto'), 120000, 'ojeté auto: najeto při koupi se uloží');
select t_fails(format($q$update public.assets set used_at_purchase = 250000 where id = %L$q$, :'car_auto'), 'najeto při koupi nesmí být víc než celková životnost');

-- ---------- rok výroby (050) ----------
update public.assets set year_made = 2014 where id = :'car_auto';
select t_eq((select year_made::int from assets where id = :'car_auto'), 2014, 'rok výroby se uloží');
select t_fails(format($q$update public.assets set year_made = 14 where id = %L$q$, :'car_auto'), 'nesmyslný rok výroby neprojde');

-- ---------- předplatné převodem s QR (052) ----------
reset role;
delete from app.billing_orders; delete from app.billing_payments where company_id = :'company_b';
insert into public.subscriptions (company_id, plan_id, status, period_start, period_end)
  values (:'company_b', 'zkusebni', 'trialing', current_date - 20, current_date + 10)
  on conflict (company_id) do update set plan_id = 'zkusebni', status = 'trialing', period_start = current_date - 20, period_end = current_date + 10,
    billing_interval = null, cancel_at_period_end = false, pending_plan_id = null, pending_interval = null, pending_from = null;
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000b');
select t_eq((select jsonb_array_length(billing_info(:'company_b') -> 'options')), 3, 'předplatné: nabídka tří tarifů');
select t_text((select billing_info(:'company_b') #>> '{options,0,month,starts}'), 'period_end', 'během zkušební doby začne placené období až po ní');
select t_text((select (billing_info(:'company_b') #>> '{options,0,month,start_date}')), (current_date + 11)::text, 'placené období začne den po konci zkušební doby');
select billing_order(:'company_b', 'start', 'month') ->> 'vs' as vs1 \gset
select t_eq((length(:'vs1') = 10)::int, 1, 'objednávka má desetimístný variabilní symbol');
select t_text((select billing_info(:'company_b') #>> '{pending,total}'), '301.29', 'Start na měsíc: 249 Kč + 21 % DPH = 301,29 Kč');
select billing_order(:'company_b', 'start', 'month') ->> 'id' as ord \gset
select t_eq((select count(*)::int from jsonb_path_query(billing_info(:'company_b'), '$.pending')), 1, 'nová objednávka nahradí starou (čeká jen jedna)');
select t_fails(format('select billing_order(%L, %L, %L)', :'company_a', 'start', 'month'), 'cizí firmě předplatné objednat nejde');
select t_fails(format('select billing_order(%L, %L, %L)', :'company_b', 'zkusebni', 'month'), 'zkušební tarif objednat nejde');
select t_fails(format('select admin_confirm_order(%s, current_date, 301.29)', :'ord'), 'platbu potvrzuje jen provozovatel');
select t_login('00000000-0000-0000-0000-0000000000a2');
select t_fails(format('select billing_order(%L, %L, %L)', :'company_a', 'profi', 'month'), 'pracovník předplatné neobjedná');
reset role;
select t_eq((select count(*)::int from net._test_requests where body ->> 'subject' like 'Faktura za předplatné%'), 0, 'objednávka sama e-mail neposílá (pošle ho web s PDF)');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000b');
select billing_send_invoice(:'company_b', :'ord', 'JVBERi0xLjQKJcOkw7zDtsOfCjIgMCBvYmoK');
select t_fails(format('select billing_send_invoice(%L, %s, %L)', :'company_b', :'ord', '<html>nebezpečné</html>'), 'příloha musí být PDF');
select t_eq((select (billing_invoice(:'company_b', :'ord') ->> 'total') = '301.29')::int, 1, 'data zálohové faktury: částka');
select t_login('00000000-0000-0000-0000-00000000000a');
select t_fails(format('select billing_invoice(%L, %s)', :'company_b', :'ord'), 'cizí firma fakturu neotevře');
select t_fails(format('select billing_send_invoice(%L, %s, null)', :'company_b', :'ord'), 'cizí firma fakturu neposílá');
reset role;
select t_eq((select count(*)::int from net._test_requests where body ->> 'subject' like 'Faktura za předplatné iRemeslo.cz – Start (VS%'
  and body -> 'to' ->> 0 = (select email from auth.users where id = '00000000-0000-0000-0000-00000000000b')
  and body #>> '{attachments,0,filename}' like 'faktura-iremeslo-%.pdf'), 1, 'faktura přijde majiteli e-mailem s PDF v příloze');
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000000ad');
select t_fails(format('select admin_confirm_order(%s, current_date, 300)', :'ord'), 'jiná částka než ve výzvě neprojde');
select admin_confirm_order(:'ord', current_date, 301.29) ->> 'doc_number' as doc1 \gset
select t_text(:'doc1', 'PR' || to_char(current_date, 'YYYY') || '0001', 'daňový doklad dostane číslo z řady PR');
select t_fails(format('select admin_confirm_order(%s, current_date, 301.29)', :'ord'), 'objednávku nejde zaplatit dvakrát');
reset role;
select t_text((select status || ' ' || pending_plan_id || ' ' || pending_from::text from public.subscriptions where company_id = :'company_b'),
  'trialing start ' || (current_date + 11)::text, 'zaplaceno během zkušební doby: Start začne až po ní');
select t_eq((select (period_end = (current_date + 11 + interval '1 month')::date)::int from public.subscriptions where company_id = :'company_b'), 1, 'zaplaceno na měsíc od konce zkušební doby');
select t_eq((select count(*)::int from net._test_requests where body ->> 'subject' like 'Platba přijata%'), 1, 'firmě přijde e-mail o přijaté platbě');
update public.subscriptions set pending_from = current_date where company_id = :'company_b';
select app.apply_pending_plans();
select t_text((select status || ' ' || plan_id from public.subscriptions where company_id = :'company_b'), 'active start', 'po zkušební době se zapne zaplacený tarif');
-- přechod na vyšší tarif: zápočet nevyčerpaných dnů
update app.billing_payments set period_start = current_date - 15, period_end = current_date + 15 where company_id = :'company_b';
update public.subscriptions set period_start = current_date - 15, period_end = current_date + 15 where company_id = :'company_b';
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000b');
select t_text((select billing_info(:'company_b') #>> '{options,1,month,kind}') || ' ' || (select billing_info(:'company_b') #>> '{options,1,month,credit}')
  || ' ' || (select billing_info(:'company_b') #>> '{options,1,month,total}'), 'upgrade 124.50 453.15',
  'Profi místo Startu: zápočet půlky měsíce 124,50 Kč, k platbě 453,15 Kč s DPH');
select t_text((select billing_info(:'company_b') #>> '{options,0,month,kind}'), 'renewal', 'stejný tarif = prodloužení');
select t_text((select billing_info(:'company_b') #>> '{options,0,year,starts}'), 'period_end', 'roční platba místo měsíční začne od konce období');
select t_eq((select count(*)::int from jsonb_array_elements(billing_info(:'company_b') -> 'payments') x where x ->> 'doc_number' = :'doc1'), 1, 'platba je v přehledu plateb');
select t_text((select billing_document(:'company_b', (select (x ->> 'id')::bigint from jsonb_array_elements(billing_info(:'company_b') -> 'payments') x limit 1)) #>> '{customer,ico}'),
  (select ico from companies where id = :'company_b'), 'daňový doklad obsahuje IČO odběratele');
select billing_set_cancel(:'company_b', true);
select t_login('00000000-0000-0000-0000-00000000000a');
select t_eq((select count(*)::int from jsonb_array_elements(coalesce(billing_info(:'company_a') -> 'payments', '[]'::jsonb))), 0, 'cizí platby firma nevidí');
select t_fails(format('select billing_document(%L, 1)', :'company_b'), 'cizí doklad firma neotevře');
reset role;
select t_eq((select cancel_at_period_end::int from public.subscriptions where company_id = :'company_b'), 1, 'majitel může prodlužování zrušit');
-- upomínky
update public.subscriptions set plan_id = 'zkusebni', status = 'trialing', period_end = current_date + 7, cancel_at_period_end = false,
  pending_plan_id = null, pending_interval = null, pending_from = null where company_id = :'company_b';
delete from app.billing_orders where company_id = :'company_b' and status = 'pending';
select app.process_billing_reminders(); select app.process_billing_reminders();
select t_eq((select count(*)::int from app.billing_reminders where company_id = :'company_b' and kind = 'trial_7'), 1, 'upomínka týden před koncem zkušební doby (jen jednou)');
select t_eq((select count(*)::int from net._test_requests where body ->> 'subject' = 'Zkušební období iRemeslo.cz končí za týden'), 1, 'upomínka odešla jednou');
update public.subscriptions set plan_id = 'start', status = 'active', period_end = current_date + 10, billing_interval = 'month' where company_id = :'company_b';
select app.process_billing_reminders(); select app.process_billing_reminders();
select t_eq((select count(*)::int from app.billing_orders where company_id = :'company_b' and kind = 'renewal' and status = 'pending'), 1, '10 dní před koncem vznikne výzva k prodloužení (jen jedna)');
update public.subscriptions set cancel_at_period_end = true, period_end = current_date + 10 where company_id = :'company_b';
delete from app.billing_reminders where company_id = :'company_b' and kind = 'renew';
delete from app.billing_orders where company_id = :'company_b' and status = 'pending';
select app.process_billing_reminders();
select t_eq((select count(*)::int from app.billing_orders where company_id = :'company_b' and status = 'pending'), 0, 'zrušené prodlužování → žádná výzva');

-- ---------- vlastní termíny v kalendáři (057) ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
insert into calendar_events (company_id, day, time_from, time_to, title, note, job_id)
  values (:'company_a', '2026-12-10', '09:00', '10:30', '  Obhlídka střechy  ', ' ', :'job_a') returning id as ev_a \gset
select t_text((select title || '|' || coalesce(note, '-') from calendar_events where id = :'ev_a'), 'Obhlídka střechy|-', 'firma si zapíše termín (název očištěný, prázdná poznámka nic)');
select t_fails(format($q$insert into calendar_events (company_id, day, title, job_id) values (%L, '2026-12-10', 'X', %L)$q$, :'company_a', :'job_b'), 'termín s cizí zakázkou nejde');
select t_fails(format($q$insert into calendar_events (company_id, day, title) values (%L, '2026-12-10', 'X')$q$, :'company_b'), 'termín do cizí firmy nejde');
select t_fails(format($q$insert into calendar_events (company_id, day, time_from, time_to, title) values (%L, '2026-12-10', '10:00', '09:00', 'X')$q$, :'company_a'), 'konec termínu nesmí být před začátkem');
-- druh termínu a vícedenní termín (058)
insert into calendar_events (company_id, day, title, kind) values (:'company_a', '2026-12-11', '   ', 'prohlidka') returning id as ev_k \gset
select t_text((select kind || '|' || coalesce(title, '-') from calendar_events where id = :'ev_k'), 'prohlidka|-', 'termín jen s druhem (bez názvu) se uloží');
select t_text((select kind from calendar_events where id = :'ev_a'), 'jine', 'termín bez druhu je „jiné“');
select t_fails(format($q$insert into calendar_events (company_id, day, kind) values (%L, '2026-12-10', 'vecirek')$q$, :'company_a'), 'neznámý druh termínu neprojde');
select t_fails(format($q$insert into calendar_events (company_id, day, day_to, kind) values (%L, '2026-12-10', '2026-12-09', 'realizace')$q$, :'company_a'), 'konec vícedenního termínu nesmí být před začátkem');
insert into calendar_events (company_id, day, day_to, kind) values (:'company_a', '2026-12-14', '2026-12-18', 'realizace') returning id as ev_r \gset
select t_text((select (day_to - day)::text from calendar_events where id = :'ev_r'), '4', 'realizace na víc dní');
update calendar_events set day_to = day where id = :'ev_r';
select t_text((select coalesce(day_to::text, '-') from calendar_events where id = :'ev_r'), '-', 'termín „do“ stejného dne je jednodenní');
delete from calendar_events where id in (:'ev_k', :'ev_r');
select t_fails(format($q$update calendar_events set company_id = %L where id = %L$q$, :'company_b', :'ev_a'), 'termín nejde přesunout do jiné firmy');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_eq((select count(*) from calendar_events), 0, 'B nevidí termíny A');
select t_eq(t_affected(format('update calendar_events set title = %L where id = %L', 'B', :'ev_a')), 0, 'B nezmění termín A');
select t_eq(t_affected(format('delete from calendar_events where id = %L', :'ev_a')), 0, 'B nesmaže termín A');
select t_login('00000000-0000-0000-0000-0000000000a2');
select t_eq((select count(*) from calendar_events), 0, 'pracovník termíny kanceláře nevidí');
reset role;
set role anon;
select t_fails('select count(*) from calendar_events', 'nepřihlášený k termínům nesmí');
reset role;
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_eq(t_affected(format('delete from calendar_events where id = %L', :'ev_a')), 1, 'firma svůj termín smaže');
reset role;

-- ---------- telefon u poptávky povinný (054) ----------
set role anon;
select t_fails($q$select submit_inquiry(jsonb_build_object('budget_min','10000','budget_max','20000','category','malovani','title','Výmalba bez telefonu','description','Výmalba dvou pokojů a kuchyně, bílá barva.','city','Brno','region','jihomoravsky','term','flexible','contact_name','Jan Bez','contact_email','bez@example.cz'))$q$,
  'poptávka bez telefonu neprojde');
reset role;

-- ---------- SVJ (069) ----------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000005a1', 'vybor-a@test.cz'),
  ('00000000-0000-0000-0000-0000000005b1', 'vybor-b@test.cz');
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000005a1');
select svj_create('SVJ Testovací 1', '', 'Dům A', 'Testovací 1', 'Brno', '602 00', 'spravce') as svj_a \gset
select id as bld_a, report_token as tok_a from svj_buildings where svj_id = :'svj_a' \gset
select t_eq((select count(*) from svj_members where svj_id = :'svj_a'), 1, 'SVJ: zakladatel je člen');
select t_fails($q$select svj_create('XY', '123', 'D', 'Ulice 1', 'Brno', '', 'vybor')$q$, 'SVJ: IČO musí mít 8 číslic');
insert into svj_units (svj_id, building_id, label, share_num, share_den) values (:'svj_a', :'bld_a', 'Byt 1', 60, 1000) returning id as unit_a \gset
insert into svj_people (svj_id, unit_id, name, email) values (:'svj_a', :'unit_a', 'Jana Vlastníková', 'jana@test.cz');
select t_fails(format($q$insert into svj_units (svj_id, building_id, label, share_num, share_den) values (%L, %L, 'Byt 2', 10, null)$q$, :'svj_a', :'bld_a'), 'SVJ: podíl musí mít čitatel i jmenovatel');
update svj_buildings set report_token = 'aaaa' where id = :'bld_a';
select t_text((select report_token from svj_buildings where id = :'bld_a'), :'tok_a', 'SVJ: odkaz pro hlášení nejde přepsat ručně');
select svj_new_report_link(:'bld_a') as tok_a2 \gset
select t_eq((select count(*) from svj_buildings where id = :'bld_a' and report_token = :'tok_a2' and report_token <> :'tok_a'), 1, 'SVJ: nový odkaz pro hlášení');
insert into svj_defects (svj_id, building_id, title, source, reporter_email) values (:'svj_a', :'bld_a', 'Kape kohoutek', 'odkaz', 'cizi@spam.cz') returning id as def_app, number as def_app_no \gset
select t_text((select source || '|' || coalesce(reporter_email, '-') || '|' || number from svj_defects where id = :'def_app'), 'aplikace|-|1', 'SVJ: člen nezapíše falešné hlášení odkazem');
select t_eq((select count(*) from svj_defect_events where defect_id = :'def_app'), 1, 'SVJ: historie závady začíná zápisem');
update svj_defects set status = 'resi_se', number = 99 where id = :'def_app';
select t_text((select status || '|' || number from svj_defects where id = :'def_app'), 'resi_se|1', 'SVJ: stav se změní, číslo ne');
select t_eq((select count(*) from svj_defect_events where defect_id = :'def_app' and kind = 'stav'), 1, 'SVJ: změna stavu je v historii');
select t_eq(svj_tell_reporter(:'def_app', 'x')::int, 0, 'SVJ: závada z aplikace nemá komu psát');
reset role;

-- hlášení bez přihlášení
set role anon;
select from set_config('request.headers', '{"cf-connecting-ip":"10.0.0.9"}', false);
select t_eq((svj_report_info(:'tok_a2') ->> 'svj' = 'SVJ Testovací 1')::int, 1, 'SVJ: veřejný formulář zná dům podle odkazu');
select t_eq((svj_report_info(:'tok_a') is null)::int, 1, 'SVJ: starý odkaz neplatí');
select t_fails(format($q$select svj_report_defect(%L, '{"title":"Teče voda","name":"Petr","email":"petr@test.cz"}')$q$, :'tok_a'), 'SVJ: hlášení starým odkazem neprojde');
select t_fails(format($q$select svj_report_defect(%L, '{"title":"Teče voda","name":"Petr"}')$q$, :'tok_a2'), 'SVJ: hlášení bez kontaktu neprojde');
select t_fails(format($q$select svj_report_defect(%L, '{"title":"Teče voda","name":"Petr","email":"p@test.cz","website":"x"}')$q$, :'tok_a2'), 'SVJ: past na roboty');
select (svj_report_defect(:'tok_a2', '{"title":"Teče voda ve sklepě","name":"Petr Soused","email":"petr@test.cz","priority":"havarie","photos_folder":"11111111-2222-4333-8444-555555555555"}') ->> 'number') as rep_no \gset
select t_text(:'rep_no', '2', 'SVJ: hlášení odkazem dostane číslo');
select t_fails('select count(*) from svj_defects', 'SVJ: nepřihlášený závady nečte');
select from svj_report_defect(:'tok_a2', '{"title":"Druhé hlášení","name":"Petr","phone":"777"}');
select from svj_report_defect(:'tok_a2', '{"title":"Třetí hlášení","name":"Petr","phone":"777"}');
select from svj_report_defect(:'tok_a2', '{"title":"Čtvrté hlášení","name":"Petr","phone":"777"}');
select from svj_report_defect(:'tok_a2', '{"title":"Páté hlášení","name":"Petr","phone":"777"}');
select t_fails(format($q$select svj_report_defect(%L, '{"title":"Šesté hlášení","name":"Petr","phone":"777"}')$q$, :'tok_a2'), 'SVJ: limit hlášení z jedné adresy');
select from set_config('request.headers', '', false);
reset role;
select t_eq((select count(*) from app.email_log where kind = 'svj_defect' and to_email = 'vybor-a@test.cz'), 5, 'SVJ: výbor dostal e-mail o každém hlášení');
select t_text((select priority || '|' || source || '|' || reporter_email from svj_defects where svj_id = :'svj_a' and number = 2), 'havarie|odkaz|petr@test.cz', 'SVJ: havárie z odkazu se uloží');
select id as def_rep from svj_defects where svj_id = :'svj_a' and number = 2 \gset

-- fotky závad: soukromé
insert into storage.objects (bucket_id, name) values ('svj-photos', '11111111-2222-4333-8444-555555555555/abcdef0123456789.jpg');
set role anon;
select t_eq((select count(*) from storage.objects where bucket_id = 'svj-photos'), 0, 'SVJ: nepřihlášený fotky závad nevidí');
select t_eq(t_affected($q$delete from storage.objects where bucket_id = 'svj-photos'$q$), 0, 'SVJ: nepřihlášený fotky uložené závady nesmaže');
select t_eq(public.svj_photo_upload_ok('99999999-2222-4333-8444-555555555555/abcdef0123456789.jpg')::int, 1, 'SVJ: fotku k novému hlášení nahrát jde');
select t_eq(public.svj_photo_upload_ok('99999999-2222-4333-8444-555555555555/../x.jpg')::int, 0, 'SVJ: divný název fotky neprojde');
reset role;

-- druhé SVJ nevidí nic z prvního
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000005b1');
select svj_create('SVJ Druhé', '12345678', '', 'Jiná 2', 'Praha', '', 'vybor') as svj_b \gset
select id as bld_b from svj_buildings where svj_id = :'svj_b' \gset
select t_eq((select count(*) from svj where id = :'svj_a'), 0, 'SVJ: B nevidí SVJ A');
select t_eq((select count(*) from svj_units where svj_id = :'svj_a') + (select count(*) from svj_people where svj_id = :'svj_a')
          + (select count(*) from svj_defects where svj_id = :'svj_a') + (select count(*) from svj_defect_events where svj_id = :'svj_a'), 0, 'SVJ: B nevidí jednotky, lidi ani závady A');
select t_eq((select count(*) from storage.objects where bucket_id = 'svj-photos'), 0, 'SVJ: B nevidí fotky A');
select t_fails(format($q$insert into svj_units (svj_id, building_id, label) values (%L, %L, 'X')$q$, :'svj_b', :'bld_a'), 'SVJ: jednotka do cizího domu nejde');
select t_fails(format($q$insert into svj_units (svj_id, building_id, label) values (%L, %L, 'X')$q$, :'svj_a', :'bld_a'), 'SVJ: zápis do cizího SVJ nejde');
select t_eq(t_affected(format($q$update svj_defects set title = 'hack' where id = %L$q$, :'def_rep')), 0, 'SVJ: B nezmění závadu A');
select t_fails(format($q$select svj_new_report_link(%L)$q$, :'bld_a'), 'SVJ: B nezmění odkaz domu A');
select t_fails(format($q$select svj_overview(%L)$q$, :'svj_a'), 'SVJ: B nevidí přehled A');
select t_eq(coalesce(svj_tell_reporter(:'def_rep', 'x'), false)::int, 0, 'SVJ: B nepíše nahlašovatelům A');
select t_fails(format($q$insert into svj_repairs (svj_id, building_id, defect_id, title) values (%L, %L, %L, 'Oprava')$q$, :'svj_b', :'bld_b', :'def_rep'), 'SVJ: oprava k cizí závadě nejde');
reset role;

-- opravy, poptávka a nabídky
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000005a1');
select t_eq((select count(*) from storage.objects where bucket_id = 'svj-photos'), 1, 'SVJ: výbor fotky své závady vidí');
select t_eq(svj_tell_reporter(:'def_rep', 'Opraveno.')::int, 1, 'SVJ: výbor oznámí vyřízení nahlašovateli');
insert into svj_repairs (svj_id, building_id, defect_id, title, inquiry_id) values (:'svj_a', :'bld_a', :'def_rep', 'Oprava potrubí ve sklepě', '00000000-0000-0000-0000-000000000000') returning id as rep_a \gset
select t_text((select coalesce(inquiry_id::text, '-') from svj_repairs where id = :'rep_a'), '-', 'SVJ: poptávku k opravě nejde připojit ručně');
select from set_config('request.headers', '{"cf-connecting-ip":"10.0.0.10"}', false);
select (svj_repair_inquiry(:'rep_a', jsonb_build_object('budget_min','10000','budget_max','30000','category','instalace','title','Oprava potrubí ve sklepě',
  'description','Prasklé odpadní potrubí ve sklepě bytového domu, nutná výměna cca 3 m.','city','Brno','zip','602 00','term','flexible',
  'contact_name','Výbor SVJ','contact_phone','777 111 222','contact_email','vybor-a@test.cz')) ->> 'id') as inq_svj \gset
select from set_config('request.headers', '', false);
select t_text((select status || '|' || inquiry_id from svj_repairs where id = :'rep_a'), 'poptavka|' || :'inq_svj', 'SVJ: oprava je propojená s poptávkou');
select t_fails(format($q$select svj_repair_inquiry(%L, '{}')$q$, :'rep_a'), 'SVJ: druhá poptávka k téže opravě nejde');
select t_text(svj_repair_offers(:'rep_a') -> 'inquiry' ->> 'status', 'pending', 'SVJ: u opravy je vidět stav poptávky');
reset role;
update app.inquiries set status = 'open', confirmed_at = now(), expires_at = now() + interval '60 days', is_demo = true where id = :'inq_svj';
insert into app.inquiry_offers (inquiry_id, company_id, price, vat_note, valid_until, message) values (:'inq_svj', :'company_a', 24500, 'non_payer', current_date + 14, 'Výměna potrubí do týdne.') returning id as off_svj \gset
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000005b1');
select t_eq((svj_repair_offers(:'rep_a') is null)::int, 1, 'SVJ: B nevidí nabídky k opravě A');
select t_fails(format($q$select svj_repair_accept_offer(%L, %L)$q$, :'rep_a', :'off_svj'), 'SVJ: B nevybere dodavatele za A');
select t_login('00000000-0000-0000-0000-0000000005a1');
select t_eq(jsonb_array_length(svj_repair_offers(:'rep_a') -> 'offers'), 1, 'SVJ: výbor vidí nabídku firmy');
select from svj_repair_accept_offer(:'rep_a', :'off_svj');
select t_text((select status || '|' || price_estimate::int || '|' || (supplier_name is not null) from svj_repairs where id = :'rep_a'), 'objednano|24500|true', 'SVJ: výběrem nabídky je dodavatel objednán');
reset role;
select t_text((select o.status || '|' || i.status from app.inquiry_offers o join app.inquiries i on i.id = o.inquiry_id where o.id = :'off_svj'), 'accepted|closed', 'SVJ: nabídka přijata, poptávka uzavřena');
select t_eq((select count(*) from app.inquiry_tokens where inquiry_id = :'inq_svj'), 0, 'SVJ: dočasný odkaz pro výběr nezůstal');

-- revize a upozornění
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000005a1');
insert into svj_revisions (svj_id, building_id, kind, title, last_on, interval_months)
values (:'svj_a', :'bld_a', 'elektro', 'Revize elektroinstalace', ((now() at time zone 'Europe/Prague')::date - interval '60 months' + interval '20 days')::date, 60) returning id as rev_a \gset
select t_eq((select next_on - (now() at time zone 'Europe/Prague')::date from svj_revisions where id = :'rev_a'), 20, 'SVJ: příští revize = poslední + interval');
update svj_revisions set reminded_for = next_on, reminded_stage = 'po' where id = :'rev_a';
select t_text((select coalesce(reminded_stage, '-') from svj_revisions where id = :'rev_a'), '-', 'SVJ: stav upozornění nejde změnit ručně');
reset role;
select from app.process_svj_revision_reminders();
select from app.process_svj_revision_reminders();
select t_eq((select count(*) from app.email_log where kind = 'svj_revision'), 1, 'SVJ: upozornění 30 dní předem odejde jednou');
update svj_revisions set last_on = last_on + 14 where id = :'rev_a'; -- termín za 34 dní → zatím nic
update svj_revisions set last_on = last_on - 30 where id = :'rev_a'; -- termín za 4 dny → stupeň 7 dní
select from app.process_svj_revision_reminders();
select t_eq((select count(*) from app.email_log where kind = 'svj_revision'), 2, 'SVJ: po změně termínu přijde upozornění znovu');
select t_text((select reminded_stage from svj_revisions where id = :'rev_a'), '7', 'SVJ: blízký termín = stupeň 7 dní');
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000005a1');
select t_eq((svj_overview(:'svj_a') ->> 'revisions_soon')::int, 1, 'SVJ: přehled hlídá blížící se revize');
-- přílohy jen do vlastní složky SVJ
select t_eq(public.svj_file_ok(:'svj_a' || '/0123456789abcdef.pdf')::int, 1, 'SVJ: příloha do vlastní složky');
select t_eq(public.svj_file_ok(:'svj_b' || '/0123456789abcdef.pdf')::int, 0, 'SVJ: příloha do cizí složky nejde');
reset role;
-- ---------- SVJ fáze 2 (070): výbor, náklady, rozpočet ----------
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000005c1', 'cizi-c@test.cz');
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000005a1');
select from svj_invite(:'svj_a', 'Vybor-B@test.cz', 'vybor');
select t_eq(jsonb_array_length(svj_team(:'svj_a') -> 'invitations'), 1, 'SVJ2: pozvánka čeká');
select t_eq((svj_team(:'svj_a') ->> 'can_manage')::boolean::int, 1, 'SVJ2: správce spravuje členy');
select t_fails(format($q$select svj_invite(%L, 'vybor-a@test.cz', 'vybor')$q$, :'svj_a'), 'SVJ2: člena znovu pozvat nejde');
select t_login('00000000-0000-0000-0000-0000000005b1');
select t_fails(format($q$select svj_invite(%L, 'x@test.cz', 'vybor')$q$, :'svj_a'), 'SVJ2: cizí do SVJ nezve');
select t_fails(format($q$select svj_team(%L)$q$, :'svj_a'), 'SVJ2: cizí nevidí členy');
select t_eq((svj_team(:'svj_b') ->> 'can_manage')::boolean::int, 1, 'SVJ2: SVJ bez správce spravuje člen výboru');
reset role;
select t_eq((select count(*) from app.email_log where kind = 'svj_invitation' and to_email = 'vybor-b@test.cz'), 1, 'SVJ2: pozvánka odešla e-mailem');
select t_eq((select count(*) from svj_invitations where email = 'vybor-b@test.cz' and token_hash ~ '^[0-9a-f]{64}$'), 1, 'SVJ2: uložen jen otisk odkazu');
-- známý odkaz pro test (v provozu je jen v e-mailu)
update svj_invitations set token_hash = encode(extensions.digest(repeat('ab', 32), 'sha256'), 'hex') where email = 'vybor-b@test.cz';
set role anon;
select t_text(svj_invitation_info(repeat('ab', 32)) ->> 'svj', 'SVJ Testovací 1', 'SVJ2: stránka pozvánky zná SVJ');
select t_text(svj_invitation_info(repeat('cd', 32)) ->> 'reason', 'invalid', 'SVJ2: neplatný odkaz');
select t_fails($q$select svj_accept_invitation(repeat('ab', 32))$q$, 'SVJ2: nepřihlášený pozvánku nepřijme');
reset role;
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000005c1');
select t_fails($q$select svj_accept_invitation(repeat('ab', 32))$q$, 'SVJ2: pozvánku přijme jen pozvaný e-mail');
select t_login('00000000-0000-0000-0000-0000000005b1');
select t_text(svj_accept_invitation(repeat('ab', 32))::text, :'svj_a', 'SVJ2: přijetí pozvánky');
select t_fails($q$select svj_accept_invitation(repeat('ab', 32))$q$, 'SVJ2: pozvánka platí jednou');
select t_eq((select count(*) from svj_members where svj_id = :'svj_a'), 2, 'SVJ2: B je ve výboru A');
select t_fails(format($q$select svj_remove_member(%L, '00000000-0000-0000-0000-0000000005a1')$q$, :'svj_a'), 'SVJ2: člen výboru neodebere správce');
select t_fails(format($q$select svj_set_member_role(%L, '00000000-0000-0000-0000-0000000005b1', 'spravce')$q$, :'svj_a'), 'SVJ2: člen výboru si roli nezvýší');
select t_login('00000000-0000-0000-0000-0000000005a1');
select t_fails(format($q$select svj_remove_member(%L, '00000000-0000-0000-0000-0000000005a1')$q$, :'svj_a'), 'SVJ2: poslední správce neodejde');
select from svj_set_member_role(:'svj_a', '00000000-0000-0000-0000-0000000005b1', 'spravce');
select t_login('00000000-0000-0000-0000-0000000005b1');
select from svj_remove_member(:'svj_a', '00000000-0000-0000-0000-0000000005b1');
select t_login('00000000-0000-0000-0000-0000000005a1');
select t_eq((select count(*) from svj_members where svj_id = :'svj_a'), 1, 'SVJ2: odchod ze společenství');
select t_fails(format($q$select svj_remove_member(%L, '00000000-0000-0000-0000-0000000005a1')$q$, :'svj_a'), 'SVJ2: poslední člen neodejde');

-- náklady, příjmy a rozpočet
insert into svj_entries (svj_id, kind, category, entry_date, amount, counterparty) values (:'svj_a', 'naklad', 'uklid', current_date, 1500, 'Úklidová firma');
insert into svj_entries (svj_id, kind, category, entry_date, amount) values (:'svj_a', 'prijem', 'fond_oprav', current_date, 12000);
select t_fails(format($q$insert into svj_entries (svj_id, kind, category, entry_date, amount) values (%L, 'naklad', 'fond_oprav', current_date, 1)$q$, :'svj_a'), 'SVJ2: kategorie musí sedět k nákladu/příjmu');
select t_fails(format($q$insert into svj_entries (svj_id, kind, category, entry_date, amount, repair_id) values (%L, 'naklad', 'opravy', current_date, 1, %L)$q$, :'svj_a', :'rep_a'), 'SVJ2: náklad z opravy nejde zapsat ručně');
update svj_repairs set status = 'zaplaceno', paid_on = current_date, price_final = 25000, invoice_number = 'FV-1' where id = :'rep_a';
select t_text((select category || '|' || amount::int || '|' || document_number from svj_entries where repair_id = :'rep_a'), 'opravy|25000|FV-1', 'SVJ2: zaplacená oprava je v nákladech');
select t_eq(t_affected(format($q$update svj_entries set amount = 1 where repair_id = %L$q$, :'rep_a')), 0, 'SVJ2: náklad z opravy nejde měnit přímo');
select t_eq(t_affected(format($q$delete from svj_entries where repair_id = %L$q$, :'rep_a')), 0, 'SVJ2: náklad z opravy nejde smazat přímo');
update svj_repairs set price_final = 26000 where id = :'rep_a';
select t_eq((select amount::int from svj_entries where repair_id = :'rep_a'), 26000, 'SVJ2: změna ceny opravy se propíše');
update svj_repairs set status = 'predano', paid_on = null where id = :'rep_a';
select t_eq((select count(*) from svj_entries where repair_id = :'rep_a'), 0, 'SVJ2: nezaplacená oprava v nákladech není');
update svj_repairs set status = 'zaplaceno', paid_on = current_date where id = :'rep_a';
insert into svj_budget (svj_id, year, kind, category, planned) values (:'svj_a', extract(year from current_date), 'naklad', 'opravy', 50000);
select t_fails(format($q$insert into svj_budget (svj_id, year, kind, category, planned) values (%L, 2026, 'prijem', 'opravy', 1)$q$, :'svj_a'), 'SVJ2: rozpočet hlídá kategorie');
select t_text((select l ->> 'planned' || '|' || (l ->> 'actual') from jsonb_array_elements(svj_budget_summary(:'svj_a', extract(year from current_date)::int) -> 'lines') l
               where l ->> 'category' = 'opravy'), '50000.00|26000.00', 'SVJ2: rozpočet – plán a skutečnost');
select t_text((select (o ->> 'costs_year')::numeric::int || '|' || (o ->> 'income_year')::numeric::int || '|' || (o ->> 'plan_costs_year')::numeric::int
               from svj_overview(:'svj_a') o), '27500|12000|50000', 'SVJ2: přehled – náklady, příjmy a plán roku');
select id as ent_a from svj_entries where svj_id = :'svj_a' and category = 'uklid' \gset
insert into svj_files (svj_id, entry_id, path, name, size) values (:'svj_a', :'ent_a', :'svj_a' || '/00000000000000aa.pdf', 'faktura.pdf', 100);
select t_fails(format($q$insert into svj_files (svj_id, entry_id, repair_id, path, name, size) values (%L, %L, %L, %L, 'x.pdf', 1)$q$, :'svj_a', :'ent_a', :'rep_a', :'svj_a' || '/00000000000000bb.pdf'), 'SVJ2: příloha patří jedné věci');
select t_login('00000000-0000-0000-0000-0000000005b1');
select t_eq((select count(*) from svj_entries where svj_id = :'svj_a'), 0, 'SVJ2: bývalý člen náklady A nevidí');
select t_eq((select count(*) from svj_budget where svj_id = :'svj_a'), 0, 'SVJ2: cizí rozpočet nevidí');
select t_fails(format($q$insert into svj_entries (svj_id, kind, category, entry_date, amount) values (%L, 'naklad', 'jine', current_date, 1)$q$, :'svj_a'), 'SVJ2: do cizích nákladů nezapíše');
select t_fails(format($q$select svj_budget_summary(%L, 2026)$q$, :'svj_a'), 'SVJ2: cizí rozpočet ani souhrnem');
select t_login('00000000-0000-0000-0000-0000000005a1');
select t_fails($q$select count(*) from svj_invitations$q$, 'SVJ2: pozvánky nejsou čitelné přímo');
reset role;
delete from app.inquiry_offers where id = :'off_svj';
delete from app.inquiries where id = :'inq_svj';


-- ---------- katalog oborů a služeb, specializace, párování (073, 074) ----------
reset role;
select t_eq((select count(*)::int from categories where parent_id is null), 20, 'katalog: 20 hlavních oborů');
select t_eq((select (count(*) > 250)::int from categories), 1, 'katalog: přes 250 kategorií a služeb');
select t_text((select level || '|' || type || '|' || path from categories where slug = 'oprava-dsg'), '4|service|auto-moto/autoservisy/automaticke-prevodovky/oprava-dsg', 'katalog: úroveň, typ a cesta se odvodí');
select t_eq((select count(*)::int from categories where parent_id is null and length(description) < 150), 0, 'katalog: hlavní obory mají popis aspoň 150 znaků');
select id as cat_dsg from categories where path = 'auto-moto/autoservisy/automaticke-prevodovky/oprava-dsg' \gset
select t_text(catalog_node('auto-moto/automaticke-prevodovky/oprava-dsg') ->> 'redirect', 'auto-moto/autoservisy/automaticke-prevodovky/oprava-dsg', 'katalog 077: stará adresa převodovek přesměruje');
select t_eq((select count(*) from categories where path in ('auto-moto/autoservisy/pneuservisy', 'auto-moto/autoservisy/autoelektrikari', 'auto-moto/autoservisy/automaticke-prevodovky') and level = 3), 3, 'katalog 077: pneuservisy, autoelektrikáři a převodovky pod autoservisy');
select t_eq((select count(*) from categories where path in ('auto-moto/autoservisy/automaticke-prevodovky/repase-prevodovek', 'auto-moto/autoservisy/automaticke-prevodovky/diagnostika-prevodovek') and type = 'service'), 2, 'katalog 077: služby 4. úrovně');
select t_eq((select count(*) from category_form_fields f join categories c on c.id = f.category_id where c.path like 'auto-moto/autoservisy%' and f.key = 'znacka'), 1, 'katalog 077: pole značky jen jednou (zdědí se)');
select id as cat_aut from categories where path = 'auto-moto/autoservisy/automaticke-prevodovky' \gset
select id as cat_servis from categories where path = 'auto-moto/autoservisy' \gset
select id as cat_brzdy from categories where path = 'auto-moto/autoservisy/brzdy-podvozek' \gset
select id as cat_auto from categories where path = 'auto-moto' \gset
select id as cat_fasada from categories where path = 'cisteni-uklid/cisteni-fasad' \gset
set role anon;
select t_text((select path from search_categories('dsg', 1)), 'auto-moto/autoservisy/automaticke-prevodovky/oprava-dsg', 'hledání: zkratka DSG najde konkrétní službu');
select t_text((select path from search_categories('prevodofka automaticka', 1)), 'auto-moto/autoservisy/automaticke-prevodovky', 'hledání: bez diakritiky a s překlepem');
select t_eq((select count(*)::int from search_categories('mytí fasady', 5) where path = 'cisteni-uklid/cisteni-fasad'), 1, 'hledání: synonymum „mytí fasády“');
select t_eq((select count(*)::int from search_categories('nový plot', 1) where path like '%ploty-brany'), 1, 'hledání: celé synonymum ve víceslovném dotazu („nový plot“ → Ploty, brány)');
select t_eq((select count(*)::int from search_categories('x', 5)), 0, 'hledání: jeden znak nic nevrací');
select t_text((select classify_text('Cuká mi převodovka DSG na Octavii, prosím o opravu') -> 0 ->> 'path'), 'auto-moto/autoservisy/automaticke-prevodovky/oprava-dsg', 'rozpoznání oboru z textu poptávky');
select t_eq(((classify_text('Cuká mi převodovka DSG na Octavii') -> 0 ->> 'confidence')::numeric between 0 and 1)::int, 1, 'rozpoznání vrací jistotu 0–1');
select t_text((select classify_text('potřebuju umýt zelenou fasádu domu') -> 0 ->> 'path'), 'cisteni-uklid/cisteni-fasad', 'rozpoznání se skloňováním (fasádu, zelenou)');
select t_text(case when (select classify_text('Chtěl bych vymalovat byt 3+1') -> 0 ->> 'path') like 'remeslne-prace/maliri-naterace%' then 'ok' else 'x' end, 'ok', 'rozpoznání: vymalovat byt → malíři');
select t_eq(jsonb_array_length(classify_text('dobrý den, děkuji')), 0, 'rozpoznání: běžný text bez oboru nic nevrátí');
select t_text((select string_agg(f ->> 'key', ',') from jsonb_array_elements(category_form(:'cat_dsg')) f), 'znacka,model_rok,typ_prevodovky,pocet_stupnu,projevy,najeto_km,pojizdne,odtah,protokol', 'formulář služby zdědí pole předků a řadí je podle pořadí');
select t_eq((jsonb_array_length(catalog_tree()) > 150)::int, 1, 'veřejný strom katalogu (bez oborů mimo řemesla – migrace 096)');
select t_eq((select count(*)::int from jsonb_array_elements(catalog_tree()) n where n ->> 'path' like 'it-software%'), 0, 'neřemeslné obory nejsou ve veřejném stromu');
select t_text(catalog_node('auto-moto/autoservisy/automaticke-prevodovky/oprava-dsg') -> 'breadcrumbs' -> 0 ->> 'name', 'Auto-moto a doprava vozidel', 'detail: drobečková navigace');
select t_fails($q$insert into categories (name, slug) values ('Hack', 'hack')$q$, 'anonym katalog nemění');
select t_fails($q$select admin_catalog_export()$q$, 'export katalogu jen pro provozovatele');
-- zadání poptávky se službou z katalogu a dynamickými poli
select t_login(null) \g /dev/null
select t_fails(format($q$select submit_inquiry('{"budget_min":"5000","budget_max":"30000","category_id":"%s","title":"Oprava DSG Octavia","description":"Převodovka cuká při rozjezdu, prosím diagnostiku a opravu.","city":"Brno","term":"asap","contact_name":"Petr","contact_phone":"777 123 456","contact_email":"dsg@example.cz","answers":{"model_rok":"Octavia 2017","typ_prevodovky":"DSG / S tronic","pojizdne":"Ano"}}'::jsonb)$q$, :'cat_dsg'), 'formulář: povinné pole (značka) chybí');
select t_fails(format($q$select submit_inquiry('{"budget_min":"5000","budget_max":"30000","category_id":"%s","title":"Oprava DSG Octavia","description":"Převodovka cuká při rozjezdu, prosím diagnostiku a opravu.","city":"Brno","term":"asap","contact_name":"Petr","contact_phone":"777 123 456","contact_email":"dsg@example.cz","answers":{"znacka":"Škoda","model_rok":"Octavia 2017","typ_prevodovky":"Tatra","pojizdne":"Ano"}}'::jsonb)$q$, :'cat_dsg'), 'formulář: hodnota mimo nabídku neprojde');
select t_fails(format($q$select submit_inquiry('{"budget_min":"5000","budget_max":"30000","category_id":"%s","title":"Oprava DSG Octavia","description":"Převodovka cuká při rozjezdu, prosím diagnostiku a opravu.","city":"Brno","term":"asap","contact_name":"Petr","contact_phone":"777 123 456","contact_email":"dsg@example.cz","answers":{"znacka":"Škoda","model_rok":"Octavia 2017","typ_prevodovky":"DSG / S tronic","pojizdne":"Ne"}}'::jsonb)$q$, :'cat_dsg'), 'formulář: podmíněné pole (odtah) je povinné jen při nepojízdném autě');
select t_fails(format($q$select submit_inquiry('{"budget_min":"5000","budget_max":"30000","category_id":"%s","title":"Oprava DSG Octavia","description":"Převodovka cuká při rozjezdu, prosím diagnostiku a opravu.","city":"Brno","term":"asap","contact_name":"Petr","contact_phone":"777 123 456","contact_email":"dsg@example.cz","answers":{"znacka":"Škoda","model_rok":"Octavia 2017","typ_prevodovky":"DSG / S tronic","pojizdne":"Ano","najeto_km":"hodně"}}'::jsonb)$q$, :'cat_dsg'), 'formulář: číslo musí být číslo');
select t_fails(format($q$select submit_inquiry('{"budget_min":"5000","budget_max":"30000","category_id":"%s","title":"Čištění fasády","description":"Zelená fasáda na severní straně, prosím o umytí.","city":"Brno","term":"asap","contact_name":"Petr","contact_phone":"777 123 456","contact_email":"fas@example.cz","answers":{"typ_objektu":"Rodinný dům","plocha_m2":"180"}}'::jsonb)$q$, :'cat_fasada'), 'formulář: povinné fotky');
select t_fails($q$select submit_inquiry('{"budget_min":"5000","budget_max":"30000","category_id":"00000000-0000-0000-0000-000000000000","title":"Oprava","description":"Popis poptávky dost dlouhý na kontrolu.","city":"Brno","term":"asap","contact_name":"Petr","contact_phone":"777 123 456","contact_email":"x1@example.cz"}'::jsonb)$q$, 'neznámá služba neprojde');
select (submit_inquiry(format($q${"budget_min":"5000","budget_max":"30000","category_id":"%s","extra_categories":["%s"],"title":"Oprava DSG Octavia","description":"Převodovka cuká při rozjezdu, prosím diagnostiku a opravu.","city":"Brno","zip":"602 00","term":"asap","contact_name":"Petr","contact_phone":"777 123 456","contact_email":"dsg@example.cz","answers":{"znacka":"Škoda","model_rok":"Octavia 2017","typ_prevodovky":"DSG / S tronic","pojizdne":"Ne","odtah":"Ano","najeto_km":"185 000","neznamy":"x"}}$q$, :'cat_dsg', :'cat_servis')::jsonb) ->> 'id')::uuid as inq_dsg \gset
reset role;
select t_text((select category || '|' || (category_id = :'cat_dsg')::text from app.inquiries where id = :'inq_dsg'), 'auto|true', 'poptávka: pevná kategorie se odvodí z katalogu');
select t_text((select form_answers ->> 'znacka' || '|' || (form_answers ? 'neznamy')::text from app.inquiries where id = :'inq_dsg'), 'Škoda|false', 'poptávka: uloží se jen známá pole');
select t_eq((select count(*)::int from app.inquiry_categories where inquiry_id = :'inq_dsg'), 2, 'poptávka: hlavní a další obor');
select t_eq((select ('auto-moto/autoservisy/automaticke-prevodovky/oprava-dsg' in (classification -> 'suggested' -> 0 ->> 'path', classification -> 'suggested' -> 1 ->> 'path'))::int from app.inquiries where id = :'inq_dsg'), 1, 'poptávka: uložený návrh automatického zařazení (oprava DSG mezi prvními dvěma)');
delete from app.inquiry_categories where inquiry_id = :'inq_dsg' and not is_primary;
-- specializace dodavatelů
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select set_provider_categories(:'company_a', format('[{"category_id":"%s"}]', :'cat_dsg')::jsonb);
select t_eq(jsonb_array_length(provider_categories_list(:'company_a')), 1, 'firma si nastaví specializaci');
select t_eq((select count(*)::int from information_schema.columns where table_name = 'provider_categories' and column_name = 'regions'), 0, '079: kraje u specializací zrušené (platí oblast působení firmy)');
select t_fails(format($q$select set_provider_categories(%L, '[{"category_id":"00000000-0000-0000-0000-000000000000"}]')$q$, :'company_a'), 'neznámou specializaci nejde');
select t_fails(format($q$select set_provider_categories(%L, (select jsonb_agg(jsonb_build_object('category_id', id)) from (select id from categories limit 31) x))$q$, :'company_a'), 'víc než 30 specializací nejde');
select t_fails(format($q$insert into provider_categories (company_id, category_id) values (%L, %L)$q$, :'company_a', :'cat_auto'), 'specializace jen přes funkci');
select t_fails(format($q$select set_provider_categories(%L, '[]')$q$, :'company_b'), 'cizí firmě specializace nenastaví');
select t_login('00000000-0000-0000-0000-00000000000b');
select set_provider_categories(:'company_b', format('[{"category_id":"%s"}]', :'cat_auto')::jsonb);
select t_eq((select count(*)::int from provider_categories where company_id = :'company_a'), 0, 'cizí specializace nejsou vidět');
reset role;
-- párování: DSG specialista ano, firma jen s celým oborem Auto-moto ne (záloha jen bez specialisty)
update app.inquiries set status = 'open', confirmed_at = now() where id = :'inq_dsg';
select t_text((select string_agg(reason, ',') from app.inquiry_candidates(:'inq_dsg') where company_id = :'company_a'), 'specialista', 'párování: specialista na DSG');
select t_eq((select count(*)::int from app.inquiry_candidates(:'inq_dsg') where company_id = :'company_b'), 0, 'párování: celý obor nedostane poptávku, když je specialista');
insert into inquiry_alert_settings (company_id, enabled, regions) values (:'company_a', true, '{praha}') on conflict (company_id) do update set regions = '{praha}';
select t_eq((select count(*)::int from app.inquiry_candidates(:'inq_dsg') where company_id = :'company_a'), 0, 'párování: mimo oblast působení specialista poptávku nedostane');
select t_text((select reason from app.inquiry_candidates(:'inq_dsg') where company_id = :'company_b'), 'nadrazeny_obor', 'párování: bez specialisty v kraji dostane poptávku nadřazený obor');
update provider_categories set category_id = :'cat_servis' where company_id = :'company_b';
-- 077: převodovky patří pod autoservisy → firma s celou kategorií Autoservisy pokrývá i převodovky (jako Střechy → Klempířské práce)
select t_text((select reason from app.inquiry_candidates(:'inq_dsg') where company_id = :'company_b'), 'specialista', 'párování: autoservis pokrývá celou svou větev včetně převodovek');
update app.inquiry_categories set category_id = :'cat_brzdy' where inquiry_id = :'inq_dsg';
select t_text((select reason from app.inquiry_candidates(:'inq_dsg') where company_id = :'company_b'), 'specialista', 'párování: autoservis dostane opravu brzd (konkrétnější služba)');
update app.inquiry_categories set category_id = :'cat_dsg' where inquiry_id = :'inq_dsg';
update inquiry_alert_settings set regions = '{}' where company_id = :'company_a';
-- rozeslání a audit důvodu
update companies set read_only = false, ico_verified_at = coalesce(ico_verified_at, now()) where id = :'company_a';
insert into inquiry_alert_settings (company_id, enabled, regions) values (:'company_a', true, '{}') on conflict (company_id) do update set enabled = true, regions = '{}';
insert into app.inquiry_alerts_sent (company_id, inquiry_id) select :'company_a', id from app.inquiries where id <> :'inq_dsg' on conflict do nothing;
delete from app.inquiry_alerts_sent where inquiry_id = :'inq_dsg';
delete from net._test_requests;
select app.process_inquiry_alerts('instant') \g /dev/null
select t_eq((select count(*)::int from net._test_requests where body -> 'to' ->> 0 = :'owner_a' and body ->> 'html' like '%Oprava DSG Octavia%' and body ->> 'html' like '%vaší specializace%'), 1, 'upozornění: specialista dostane e-mail s důvodem');
select t_text((select reason from app.inquiry_matches where inquiry_id = :'inq_dsg' and company_id = :'company_a'), 'specialista', 'audit párování: důvod oslovení');
-- veřejné zobrazení: služba a odpovědi na detailu, poptávky a mapa webu katalogu, starý obor specializace
update app.inquiries set expires_at = now() + interval '30 days', is_demo = false where id = :'inq_dsg';
set role anon;
select t_text((inquiry_catalog_info(:'inq_dsg') -> 'services' -> 0 ->> 'path'), 'auto-moto/autoservisy/automaticke-prevodovky/oprava-dsg', 'detail poptávky: služba z katalogu');
select t_eq((select count(*)::int from jsonb_array_elements(inquiry_catalog_info(:'inq_dsg') -> 'answers') a where a -> 'value' = to_jsonb('Škoda'::text)), 1, 'detail poptávky: odpovědi formuláře s popisky');
select t_eq((select count(*)::int from jsonb_array_elements(catalog_inquiries('auto-moto', 6)) q where q ->> 'title' = 'Oprava DSG Octavia'), 1, 'stránka oboru: poptávky z podkategorií');
select t_eq((select count(*)::int from jsonb_array_elements(catalog_inquiries('cisteni-uklid', 6))), 0, 'stránka oboru: cizí poptávky ne');
select t_eq((select count(*)::int from jsonb_array_elements(catalog_sitemap()) x where x ->> 'path' = 'auto-moto/autoservisy/automaticke-prevodovky/oprava-dsg'), 1, 'mapa webu: služba s poptávkou a specialistou');
select t_eq((select count(*)::int from jsonb_array_elements(catalog_sitemap()) x where x ->> 'path' = 'auto-moto'), 1, 'mapa webu: hlavní obor');
select t_fails($q$select provider_categories_list('00000000-0000-0000-0000-000000000000') -> 0$q$, 'anonym nevidí specializace');
reset role;
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_text((provider_categories_list(:'company_a') -> 0 ->> 'legacy'), 'auto', 'specializace: starý obor pro filtr Moje obory');
reset role;
-- starší poptávka bez katalogu se páruje přes pevnou kategorii
select set_config('request.jwt.claim.sub', '', false) \g /dev/null
insert into app.inquiries (status, confirmed_at, category, region, title, description, city, term, contact_name, contact_email, token_hash)
values ('open', now(), 'malovani', 'praha', 'Výmalba bez katalogu', 'Starší formulář bez katalogu, výmalba bytu.', 'Praha', 'month', 'Eva', 'eva@example.cz', 'cat-legacy') returning id as inq_leg \gset
update provider_categories set category_id = (select id from categories where path = 'remeslne-prace/maliri-naterace/naterace') where company_id = :'company_a';
select t_text((select reason from app.inquiry_candidates(:'inq_leg') where company_id = :'company_a'), 'specialista', 'párování: starší poptávka přes pevnou kategorii');
-- administrace katalogu
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_fails($q$insert into categories (name, slug) values ('Hack', 'hack')$q$, 'běžný uživatel katalog nemění');
select t_fails($q$select admin_catalog_import('[]', true)$q$, 'import jen pro provozovatele');
select t_login('00000000-0000-0000-0000-0000000000ad');
insert into categories (parent_id, name, slug) values (:'cat_aut', 'Test převodovky', 'test-prevodovky') returning id as cat_t \gset
insert into categories (parent_id, name, slug) values (:'cat_t', 'Test služba', 'test-sluzba') returning id as cat_t2 \gset
select t_text((select path from categories where id = :'cat_t2'), 'auto-moto/autoservisy/automaticke-prevodovky/test-prevodovky/test-sluzba', 'admin: nová podkategorie a služba');
select t_fails(format($q$update categories set parent_id = %L where id = %L$q$, :'cat_t2', :'cat_t'), 'admin: přesun pod vlastní podkategorii nejde (cyklus)');
update categories set slug = 'test-prevody' where id = :'cat_t';
select t_text((select path from categories where id = :'cat_t2'), 'auto-moto/autoservisy/automaticke-prevodovky/test-prevody/test-sluzba', 'admin: změna slugu přepočítá cesty podstromu');
select t_text(catalog_node('auto-moto/autoservisy/automaticke-prevodovky/test-prevodovky/test-sluzba') ->> 'redirect', 'auto-moto/autoservisy/automaticke-prevodovky/test-prevody/test-sluzba', 'admin: stará adresa přesměruje (301)');
update categories set parent_id = :'cat_servis' where id = :'cat_t';
select t_text((select level || '|' || path from categories where id = :'cat_t2'), '4|auto-moto/autoservisy/test-prevody/test-sluzba', 'admin: přesun větve');
select t_fails(format($q$delete from categories where id = %L$q$, :'cat_t'), 'admin: kategorii s podkategoriemi nejde smazat');
select t_fails(format($q$delete from categories where id = %L$q$, :'cat_dsg'), 'admin: kategorii s poptávkami nejde smazat');
update categories set is_active = false where id = :'cat_t';
select t_eq((select count(*)::int from search_categories('test sluzba', 10) where path like '%test-prevody%'), 0, 'admin: neaktivní větev se nehledá');
select t_eq((catalog_node('auto-moto/autoservisy/test-prevody/test-sluzba') is null)::int, 1, 'admin: neaktivní větev není veřejně');
delete from categories where id = :'cat_t2';
delete from categories where id = :'cat_t';
select t_eq((jsonb_array_length(admin_catalog_audit(50, :'cat_t')) >= 3)::int, 1, 'admin: audit změn katalogu (kdo, co, před/po)');
select t_text(admin_catalog_audit(1, :'cat_t2') -> 0 ->> 'user', 'provozovatel@test.cz', 'admin: audit zná autora');
select t_text((admin_catalog_import('[{"path":"auto-moto/test-import","name":"Test import"},{"path":"neexistuje/x","name":"X"}]', true) -> 'errors' -> 0 ->> 'row'), '2', 'import: chyba u neexistujícího rodiče');
select t_eq((select count(*)::int from categories where path = 'auto-moto/test-import'), 0, 'import: s chybou se nic neuloží');
select t_text((admin_catalog_import('[{"path":"auto-moto/test-import","name":"Test import","synonyms":["testík"]}]', false) -> 'preview' -> 0 ->> 'action'), 'nová', 'import: náhled');
select t_eq((select count(*)::int from categories where path = 'auto-moto/test-import'), 0, 'import: náhled nic neuloží');
select t_eq(((admin_catalog_import('[{"path":"auto-moto/test-import","name":"Test import","synonyms":["testík"]}]', true) ->> 'new')::int), 1, 'import: uložení');
select t_text((select path from search_categories('testik', 1)), 'auto-moto/test-import', 'import: synonymum hned ve hledání');
select t_eq((jsonb_array_length(admin_catalog_export()) > 250)::int, 1, 'export celého katalogu');
reset role;
delete from categories where path = 'auto-moto/test-import';
delete from provider_categories where company_id in (:'company_a', :'company_b');
delete from app.inquiries where id in (:'inq_dsg', :'inq_leg');

-- ---------- EET (076) ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-0000000000a1');
select t_fails(format($q$insert into eet_settings (company_id, eic, unit_id) values (%L, 'CZ25020137', 11)$q$, :'company_a'), 'EET: kancelář nastavení nevytvoří');
select t_login('00000000-0000-0000-0000-00000000000a');
insert into eet_settings (company_id, eic, unit_id, environment) values (:'company_a', 'CZ25020137', 11, 'playground');
select t_fails(format($q$update eet_settings set next_seq = 1000 where company_id = %L$q$, :'company_a'), 'EET: číselnou řadu nejde přepsat ručně');
select t_fails(format($q$insert into eet_settings (company_id, eic) values (%L, 'XX123')$q$, :'company_b'), 'EET: majitel A nenastaví firmu B');
select t_text(eet_next_seq(:'company_a'), to_char(now() at time zone 'Europe/Prague', 'YYYY') || '-000001', 'EET: první pořadové číslo');
select t_text(eet_next_seq(:'company_a'), to_char(now() at time zone 'Europe/Prague', 'YYYY') || '-000002', 'EET: číslo se posouvá');
insert into eet_records (company_id, environment, eic, unit_id, register_id, seq, sale_at, amount)
  values (:'company_a', 'playground', 'CZ25020137', 11, 'iRemeslo', 'T-1', now(), 100) returning id as eet_rec \gset
select t_fails(format($q$update eet_records set amount = 1 where id = %L$q$, :'eet_rec'), 'EET: částku odeslané tržby nejde změnit');
select t_eq(t_affected(format($q$update eet_records set status = 'ok', pok = 'x' where id = %L$q$, :'eet_rec')), 1, 'EET: výsledek odeslání jde zapsat');
select t_login('00000000-0000-0000-0000-0000000000a1');
select t_eq((select count(*) from eet_settings where company_id = :'company_a'), 1, 'EET: kancelář vidí nastavení');
select t_eq(t_affected(format($q$update eet_settings set unit_id = 12 where company_id = %L$q$, :'company_a')), 0, 'EET: kancelář nastavení nezmění');
select t_text(eet_next_seq(:'company_a'), to_char(now() at time zone 'Europe/Prague', 'YYYY') || '-000003', 'EET: kancelář smí přidělit číslo tržby');
select t_login('00000000-0000-0000-0000-0000000000a2');
select t_eq((select count(*) from eet_records), 0, 'EET: pracovník tržby nevidí');
select t_fails(format($q$select eet_next_seq(%L)$q$, :'company_a'), 'EET: pracovník číslo nepřidělí');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_eq((select count(*) from eet_settings) + (select count(*) from eet_records), 0, 'EET: firma B nic z firmy A nevidí');
select t_fails(format($q$select eet_next_seq(%L)$q$, :'company_a'), 'EET: cizí firma číslo nepřidělí');
select t_eq(t_affected(format($q$update eet_records set status = 'error' where id = %L$q$, :'eet_rec')), 0, 'EET: cizí firma výsledek nezmění');
set role anon;
select t_fails(format($q$select eet_next_seq(%L)$q$, :'company_a'), 'EET: nepřihlášený nic');
reset role;

-- ---------- veřejný adresář řemeslníků ----------
insert into firm_directory (ico, name, obec, okres, nace, person) values
  ('00000019', 'TEST adresář viditelný', 'Brno', 'CZ0642', '4321', true),
  ('00000027', 'TEST adresář skrytý', 'Brno', 'CZ0642', '4321', false),
  ('00000043', 'TEST adresář zz s.r.o. v likvidaci', 'Brno', 'CZ0642', '4334', false);
update firm_directory set hidden_at = now() where ico = '00000027';
select t_text((select hidden_reason from firm_directory where ico = '00000043' and hidden_at is not null), 'likvidace', 'adresář: firma v likvidaci se při importu rovnou skryje');
select app_directory_renumber();
select app_directory_recount();
select t_eq((select pos from firm_directory where ico = '00000019'), 2, 'adresář: pořadí v okrese podle názvu');
set role anon;
select t_eq((select count(*) from firm_directory where ico in ('00000019','00000027')), 1, 'adresář: návštěvník vidí jen neskryté firmy');
select t_fails($q$update firm_directory set name = 'x' where ico = '00000019'$q$, 'adresář: návštěvník nic nepřepíše');
select t_fails($q$insert into firm_directory (ico, name, okres) values ('00000035', 'x', 'CZ0642')$q$, 'adresář: návštěvník nic nepřidá');
select t_eq((select count(*) from directory_counts() where okres = 'CZ0642'), 1, 'adresář: počty podle okresů');
select t_eq((select cardinality(directory_icos_okres('CZ0642', 0))), 1, 'adresář: mapa webu jen s neskrytými firmami');
select t_fails('select directory_icos(0)', 'adresář: stará mapa s hlubokým OFFSETem není pro návštěvníky');
select t_fails('select app_directory_recount()', 'adresář: přepočet smí jen správce');
select t_fails('select app_directory_renumber()', 'adresář: přečíslování smí jen správce');
select t_text((public.directory_search('CZ0642', '4321', 'viditeln', 1)->'items'->0->>'ico'), '00000019', 'adresář: hledání podle oboru a názvu');
select t_eq(jsonb_array_length(public.directory_search('CZ0642', '4334', null, 1)->'items'), 0, 'adresář: hledání nevrací firmy v likvidaci');
select t_eq(jsonb_array_length(public.directory_search('CZ0642', null, '00000019', 1)->'items'), 1, 'adresář: hledání podle IČO');
select t_eq(jsonb_array_length(public.directory_search('CZ0642', null, '%_', 1)->'items'), 0, 'adresář: zástupné znaky v hledání nic nenajdou');
select hide_directory_firm('00000019');
select t_eq((select count(*) from firm_directory where ico = '00000019'), 0, 'adresář: kdokoli může stránku skrýt (námitka)');
select t_eq((select n from firm_directory_okres where okres = 'CZ0642'), 0, 'adresář: skrytí sníží počet v okrese');
reset role;

-- ---------- registr firem pro hledání „služba + místo“ (105) ----------
insert into firm_registry (ico, name, obec, okres, nace, person) values
  ('00000051', 'TEST autoservis Brno', 'Brno', 'CZ0642', '45200', false),
  ('00000060', 'TEST autoservis Kuřim', 'Kuřim', 'CZ0643', '45200', false),
  ('00000078', 'TEST autoservis v likvidaci', 'Brno', 'CZ0642', '45200', false),
  ('00000086', 'TEST doprava Brno', 'Brno', 'CZ0642', '49410', false);
insert into firm_directory (ico, name, obec, okres, nace, person) values
  ('00000094', 'TEST elektro Brno', 'Brno', 'CZ0642', '43210', true);
select id as cat_auto from categories where path = 'auto-moto/autoservisy' \gset
select id as cat_elektro from categories where path = 'remeslne-prace/elektrikari' \gset
set role anon;
select t_eq((public.search_registry(:'cat_auto', 'Brno', 'CZ0642')->>'total')::int, 1, 'registr: autoservis v okrese, bez jiných oborů a firem v likvidaci');
select t_text((public.search_registry(:'cat_auto', 'Brno', 'CZ0642')->'items'->0->>'src'), 'registr', 'registr: zdroj výsledku');
select t_eq((public.search_registry(:'cat_auto', null, null, 'jihomoravsky')->>'total')::int, 2, 'registr: jen kraj (z PSČ) → celý kraj');
select t_eq((public.search_registry(:'cat_auto', null, null, null)->>'total')::int, 0, 'registr: bez místa nic');
select t_text((public.search_registry(:'cat_elektro', 'Brno', 'CZ0642')->'items'->0->>'ico'), '00000094', 'registr: stavební obor z adresáře');
select t_fails($q$insert into firm_registry (ico, name, okres) values ('00000108', 'x', 'CZ0642')$q$, 'registr: návštěvník nic nepřidá');
select hide_directory_firm('00000051');
select t_eq((public.search_registry(:'cat_auto', 'Brno', 'CZ0642')->>'total')::int, 0, 'registr: skrytí na žádost platí i pro registr');
reset role;

-- ---------- hledání „služba + místo“ (IR-06) ----------
select app.directory_obce_refresh();
set role anon;
select t_text((public.place_suggest('brno')->0->>'region'), 'jihomoravsky', 'hledání: obec Brno → Jihomoravský kraj');
select t_text((public.place_suggest('BRN')->0->>'obec'), 'Brno', 'hledání: obec podle začátku názvu, bez ohledu na velikost písmen');
select t_eq(jsonb_array_length(public.place_suggest('%')), 0, 'hledání: zástupné znaky v obci nic nenajdou');
select t_eq((public.search_provider_count('00000000-0000-0000-0000-000000000000', 'jihomoravsky')), 0, 'hledání: neznámý obor = 0 firem');
reset role;
delete from provider_categories;
insert into provider_categories (company_id, category_id) values (:'company_a', :'cat_dsg');
update inquiry_alert_settings set regions = '{praha}' where company_id = :'company_a';
select t_eq(public.search_provider_count(:'cat_dsg', 'praha'), 1, 'hledání: ověřená firma se specializací v kraji se započítá');
select t_eq(public.search_provider_count(:'cat_dsg', 'jihomoravsky'), 0, 'hledání: firma mimo svou oblast působení se nezapočítá');
select t_eq(public.search_provider_count(:'cat_auto', 'praha'), 1, 'hledání: specialista se započítá i u nadřazeného oboru');
set session_replication_role = replica; update companies set ico_verified_at = null where id = :'company_a'; set session_replication_role = origin;
select t_eq(public.search_provider_count(:'cat_dsg', 'praha'), 0, 'hledání: firma bez ověřeného IČO se nezapočítá');
delete from provider_categories where company_id = :'company_a';

-- ---------- zakázky: ruční stav a smazání ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');  -- majitel A
insert into jobs (company_id, title, client_id) values (:'company_a', 'Zakázka ke smazání', :'client_a') returning id as jdel \gset
select t_text(set_job_status(:'jdel', 'rejected'), 'rejected', 'zakázka: stav jde ručně změnit (zamítnuto)');
select t_text(set_job_status(:'jdel', 'in_progress'), 'in_progress', 'zakázka: stav jde ručně změnit (probíhá)');
select t_fails(format('select set_job_status(%L, %L)', :'jdel', 'paid'), 'zakázka bez faktury nemůže být zaplacená');
select t_fails(format('select set_job_status(%L, %L)', :'jdel', 'nesmysl'), 'zakázka: neznámý stav nejde nastavit');
insert into documents (company_id, job_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'jdel', :'client_a', 'invoice', 'standard', 700, '{"lines":[]}') returning id as jdel_inv \gset
insert into documents (company_id, job_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'jdel', :'client_a', 'quote', 'standard', 700, '{"lines":[]}') returning id as jdel_draft \gset
select issue_document(:'jdel_inv', '2029-03-01');
select t_fails(format('select set_job_status(%L, %L)', :'jdel', 'rejected'), 'zakázka s fakturou: stav mimo vyfakturováno/zaplaceno nejde');
select t_text(set_job_status(:'jdel', 'invoiced'), 'invoiced', 'zakázka s fakturou: vyfakturováno jde');
select t_fails(format('select set_job_status(%L, %L)', :'jdel', 'paid'), 'zakázka s nezaplacenou fakturou nemůže být zaplacená');
select t_login('00000000-0000-0000-0000-0000000000a2');  -- pracovník A
select t_fails(format('select delete_job(%L)', :'jdel'), 'pracovník zakázku smazat nemůže');
select t_login('00000000-0000-0000-0000-00000000000b');  -- majitel B
select t_fails(format('select delete_job(%L)', :'jdel'), 'cizí firma zakázku smazat nemůže');
select t_login('00000000-0000-0000-0000-00000000000a');
select t_eq((delete_job(:'jdel')->>'kept_documents')::int, 1, 'smazání zakázky: vystavená faktura zůstane');
select t_eq((select count(*)::int from jobs where id = :'jdel'), 0, 'smazaná zakázka zmizela');
select t_eq((select count(*)::int from documents where id = :'jdel_draft'), 0, 'smazání zakázky: koncept dokladu se smaže');
select t_eq((select count(*)::int from documents where id = :'jdel_inv' and job_id is null and number is not null), 1, 'smazání zakázky: faktura zůstane se svým číslem bez zakázky');
select t_fails(format('update documents set job_id = null where id = %L', :'inv1'), 'bez smazání zakázky nejde vystavený doklad odpojit');
reset role;

-- ---------- listiny: ruční stav a smazání ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
insert into jobs (company_id, title, client_id, status) values (:'company_a', 'Zakázka s nabídkou', :'client_a', 'quote_sent') returning id as ljob \gset
insert into documents (company_id, job_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'ljob', :'client_a', 'quote', 'standard', 500, '{"lines":[]}') returning id as lq \gset
select issue_document(:'lq', '2029-04-01');
select t_text(set_document_status(:'lq', 'sent'), 'sent', 'listina: nabídku jde označit jako odeslanou');
select t_text(set_document_status(:'lq', 'accepted'), 'accepted', 'nabídka: přijetí jde zapsat ručně');
select t_text((select status from jobs where id = :'ljob'), 'approved', 'ručně přijatá nabídka: zakázka je odsouhlasená');
select t_text(set_document_status(:'lq', 'rejected'), 'rejected', 'nabídka: rozhodnutí jde změnit na odmítnutí');
select t_text((select status from jobs where id = :'ljob'), 'rejected', 'ručně odmítnutá nabídka: zakázka je zamítnutá');
select t_text(set_document_status(:'lq', 'sent'), 'sent', 'nabídka: rozhodnutí jde zrušit');
select t_text((select status from jobs where id = :'ljob'), 'quote_sent', 'zrušené rozhodnutí: zakázka zpět na odeslanou nabídku');
select t_text(set_document_status(:'lq', 'canceled'), 'canceled', 'listina: nabídku jde zrušit');
select t_text(set_document_status(:'lq', 'issued'), 'issued', 'listina: zrušenou nabídku jde obnovit');
select t_fails(format('select set_document_status(%L, %L)', :'jdel_inv', 'canceled'), 'fakturu nejde rušit přes stav listiny');
select t_fails(format('select delete_document(%L)', :'jdel_inv'), 'fakturu nejde smazat jako listinu');
insert into documents (company_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'client_a', 'contract', 'standard', 500, '{"lines":[]}') returning id as lc \gset
select issue_document(:'lc', '2029-04-01');
insert into documents (company_id, client_id, type, vat_mode, total_due, snapshot, related_document_id)
  values (:'company_a', :'client_a', 'amendment', 'standard', 0, '{"lines":[]}', :'lc') returning id as la \gset
select issue_document(:'la', '2029-04-01');
select t_fails(format('select set_document_status(%L, %L)', :'lc', 'accepted'), 'smlouva nemá stav přijato');
select t_fails(format('select delete_document(%L)', :'lc'), 'smlouvu s dodatkem nejde smazat');
select t_login('00000000-0000-0000-0000-0000000000a2');
select t_fails(format('select delete_document(%L)', :'la'), 'pracovník listinu smazat nemůže');
select t_fails(format('select set_document_status(%L, %L)', :'la', 'sent'), 'pracovník stav listiny měnit nemůže');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_fails(format('select delete_document(%L)', :'la'), 'cizí firma listinu smazat nemůže');
select t_login('00000000-0000-0000-0000-00000000000a');
select delete_document(:'la');
select delete_document(:'lc');
select t_eq((select count(*)::int from documents where id in (:'la', :'lc')), 0, 'dodatek a pak smlouva jdou smazat');
select delete_document(:'lq');
select t_eq((select count(*)::int from documents where id = :'lq'), 0, 'nabídka jde smazat i s rozhodnutím');
select t_text((select status from jobs where id = :'ljob'), 'inquiry', 'smazaná jediná nabídka: zakázka zpět v poptávce');
select t_fails(format('delete from documents where id = %L', :'inv1'), 'vystavený doklad přímo smazat dál nejde');
reset role;

-- ---------- opravný daňový doklad (dobropis) ----------
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
insert into documents (company_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'client_a', 'invoice', 'standard', 1210, '{"lines":[]}') returning id as cr1 \gset
select issue_document(:'cr1', '2029-05-01') as cr1_no \gset
insert into documents (company_id, client_id, type, vat_mode, total_due, snapshot, related_document_id)
  values (:'company_a', :'client_a', 'credit_note', 'standard', -100, jsonb_build_object('relatedNumber', :'cr1_no', 'fullCredit', false), :'cr1') returning id as cn_part \gset
select t_fails(format('select issue_credit_note(%L)', :'cn_part'), 'nezaplacenou fakturu nejde opravit částečně');
insert into documents (company_id, client_id, type, vat_mode, total_due, snapshot, related_document_id)
  values (:'company_a', :'client_a', 'credit_note', 'standard', -1000, jsonb_build_object('relatedNumber', :'cr1_no', 'fullCredit', true), :'cr1') returning id as cn_bad \gset
select t_fails(format('select issue_credit_note(%L)', :'cn_bad'), 'celý dobropis musí sedět s částkou faktury');
insert into documents (company_id, client_id, type, vat_mode, total_due, snapshot, related_document_id)
  values (:'company_a', :'client_a', 'credit_note', 'standard', -1210, jsonb_build_object('relatedNumber', :'cr1_no', 'fullCredit', true), :'cr1') returning id as cn1 \gset
select t_login('00000000-0000-0000-0000-0000000000a2');
select t_fails(format('select issue_credit_note(%L)', :'cn1'), 'pracovník dobropis vystavit nemůže');
select t_login('00000000-0000-0000-0000-00000000000a');
select t_text((issue_credit_note(:'cn1')->>'settled'), 'true', 'celý dobropis k nezaplacené faktuře se hned vyrovná');
select t_text((select status from documents where id = :'cr1'), 'canceled', 'opravená nezaplacená faktura se nic nedluží (stornováno)');
select t_text((select number from documents where id = :'cn1'), 'DB-' || extract(year from now() at time zone 'Europe/Prague')::int || '-001', 'dobropis má číslo z řady DB');
select t_fails(format('update documents set status = %L where id = %L', 'issued', :'cr1'), 'stav opravené faktury ručně měnit nejde');
-- zaplacená faktura: částečný dobropis → vrácení peněz
insert into documents (company_id, client_id, type, vat_mode, total_due, snapshot)
  values (:'company_a', :'client_a', 'invoice', 'standard', 1210, '{"lines":[]}') returning id as cr2 \gset
select issue_document(:'cr2', '2029-05-02') as cr2_no \gset
insert into payments (company_id, document_id, paid_on, amount, method) values (:'company_a', :'cr2', '2029-05-03', 1210, 'bank');
update documents set status = 'paid' where id = :'cr2';
insert into documents (company_id, client_id, type, vat_mode, total_due, snapshot, related_document_id)
  values (:'company_a', :'client_a', 'credit_note', 'standard', -121, jsonb_build_object('relatedNumber', :'cr2_no', 'fullCredit', false), :'cr2') returning id as cn2 \gset
select t_text((issue_credit_note(:'cn2')->>'settled'), 'false', 'dobropis k zaplacené faktuře čeká na vrácení peněz');
select t_fails(format('select unmark_paid(%L)', :'cr2'), 'faktuře s dobropisem nejde zrušit zaplacení');
insert into documents (company_id, client_id, type, vat_mode, total_due, snapshot, related_document_id)
  values (:'company_a', :'client_a', 'credit_note', 'standard', -1210, jsonb_build_object('relatedNumber', :'cr2_no', 'fullCredit', false), :'cr2') returning id as cn3 \gset
select t_fails(format('select issue_credit_note(%L)', :'cn3'), 'součet oprav nesmí přesáhnout fakturu');
select mark_credit_refunded(:'cn2', current_date, 'bank');
select t_eq((select sum(amount)::int from payments where document_id = :'cn2'), -121, 'vrácení peněz je záporná platba');
select t_text((select status from documents where id = :'cr2'), 'paid', 'částečný dobropis: faktura zůstane zaplacená');
select unmark_credit_refunded(:'cn2');
select t_text((select status from documents where id = :'cn2'), 'issued', 'vrácení peněz jde vzít zpět');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_fails(format('select mark_credit_refunded(%L, %L, %L)', :'cn2', '2029-05-04', 'bank'), 'cizí firma vrácení zapsat nemůže');
-- ---------- veřejný profil firmy (110) ----------
reset role;
select set_config('app.ares', 'on', false) \g /dev/null
update companies set ico_verified_at = now() where id = :'company_a';
select set_config('app.ares', 'off', false) \g /dev/null
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_eq((select count(*)::int from (select public.company_public_profile('25020137') p) x where p is null), 1, 'nezveřejněný profil není vidět');
select t_text(save_company_profile(:'company_a', true, 'Malujeme byty v Praze.', true, false), '25020137', 'majitel uloží profil');
insert into storage.objects (bucket_id, name) values ('company-profiles', :'company_a' || '/g-abc12345.jpg');
insert into storage.objects (bucket_id, name) values ('company-profiles', :'company_a' || '/logo-abc12345.png');
select set_company_profile_logo(:'company_a', :'company_a' || '/logo-abc12345.png');
select t_fails(format($q$insert into storage.objects (bucket_id, name) values ('company-profiles', %L)$q$, :'company_b' || '/g-abc12345.jpg'),
  'do galerie cizí firmy nahrát nejde');
select t_fails(format($q$insert into storage.objects (bucket_id, name) values ('company-profiles', %L)$q$, :'company_a' || '/jiny-abc12345.jpg'),
  'do profilu jde nahrát jen logo nebo fotka galerie');
select t_fails(format('select save_company_profile(%L, true, null, true, true)', :'company_b'), 'cizí profil uložit nejde');
select t_fails(format('select set_company_profile_logo(%L, %L)', :'company_a', :'company_a' || '/logo-neexistuje1.png'), 'logo musí být nahrané');
-- titulní fotka (115)
insert into storage.objects (bucket_id, name) values ('company-profiles', :'company_a' || '/cover-abc12345.jpg');
select t_text(set_company_profile_cover(:'company_a', :'company_a' || '/cover-abc12345.jpg'), '25020137', '115: majitel nastaví titulní fotku');
select t_fails(format('select set_company_profile_cover(%L, %L)', :'company_a', :'company_a' || '/cover-neexistuje1.jpg'), '115: titulní fotka musí být nahraná');
select t_fails(format('select set_company_profile_cover(%L, %L)', :'company_a', :'company_a' || '/g-abc12345.jpg'), '115: titulní fotka nesmí být fotka galerie');
select t_fails(format('select set_company_profile_cover(%L, null)', :'company_b'), '115: cizí titulní fotku měnit nejde');
select t_fails(format($q$insert into storage.objects (bucket_id, name) values ('company-profiles', %L)$q$, :'company_b' || '/cover-abc12345.jpg'),
  '115: titulní fotku cizí firmě nahrát nejde');
select t_login('00000000-0000-0000-0000-0000000000a1');
select t_fails(format('select save_company_profile(%L, false, null, true, true)', :'company_a'), 'profil upravuje jen majitel, ne kancelář');
select t_fails(format($q$insert into storage.objects (bucket_id, name) values ('company-profiles', %L)$q$, :'company_a' || '/g-def12345.jpg'),
  'kancelář do galerie nenahrává');
set role anon;
select t_text((public.company_public_profile('25020137')->>'about'), 'Malujeme byty v Praze.', 'zveřejněný profil ověřené firmy vidí každý');
select t_eq(jsonb_array_length(public.company_public_profile('25020137')->'gallery'), 1, 'profil ukáže fotky galerie');
select t_text((public.company_public_profile('25020137')->>'logo'), :'company_a' || '/logo-abc12345.png', 'profil ukáže logo');
select t_text((public.company_public_profile('25020137')->>'cover'), :'company_a' || '/cover-abc12345.jpg', '115: profil ukáže titulní fotku');
select t_eq(jsonb_array_length(public.company_public_profile('25020137')->'gallery'), 1, '115: titulní fotka se nepočítá do galerie');
select t_eq((select count(*)::int from (select public.company_public_profile('25020137')->'email' e) x where e = 'null'::jsonb or e is null), 1, 'skrytý e-mail profil neukáže');
select public.profile_event('25020137', 'view');
select public.profile_event('25020137', 'web');
select public.profile_event('25020137', 'nesmysl');
select public.profile_event('27074358', 'view');
select t_eq(jsonb_array_length(public.company_profile_list()), 1, 'seznam profilů obsahuje jen zveřejněné');
select t_fails('select * from app.profile_stats', 'statistiky nikdo cizí přímo nečte');
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select t_eq(((my_company_profile(:'company_a')->'stats_30d'->>'views'))::int, 1, 'majitel vidí počet zobrazení');
select t_eq(((my_company_profile(:'company_a')->'stats_30d'->>'web'))::int, 1, 'majitel vidí kliknutí na web');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_fails(format('select my_company_profile(%L)', :'company_a'), 'cizí firma statistiky nevidí');
select t_eq((select count(*)::int from (select public.company_public_profile('27074358') p) x where p is null), 1, 'firma bez profilu se neukáže');
reset role;
update auth.users set banned_until = now() + interval '1 day' where id = '00000000-0000-0000-0000-00000000000a';
select t_eq((select count(*)::int from (select public.company_public_profile('25020137') p) x where p is null), 1, 'profil zablokovaného majitele se skryje');
update auth.users set banned_until = null where id = '00000000-0000-0000-0000-00000000000a';
reset role;

-- ---------- účet zdarma: nabídka na poptávku bez předplatného (111) ----------
set app.ares = 'on';
select t_login(null) \g /dev/null
update companies set read_only = true, ico_verified_at = coalesce(ico_verified_at, now()) where id = :'company_a';
reset app.ares;
insert into app.inquiries (status, confirmed_at, category, region, title, description, city, street, term, contact_name, contact_phone, contact_email, token_hash)
values ('open', now(), 'malovani', 'praha', 'Výmalba pokoje 20 m2', 'Výmalba pokoje, bílá, strop i stěny.', 'Praha', 'Krátká 3', 'month', 'Petr Zadavatel', '+420 777 000 222', 'petr-111@example.cz', 'offer-test-111')
returning id as finq \gset
set role authenticated;
select t_login('00000000-0000-0000-0000-00000000000a');
select (send_offer(:'company_a', :'finq', 9500, null, '2 dny', 'Pokoj vymalujeme za dva dny včetně zakrytí.') ->> 'id')::uuid as foffer \gset
select t_text(my_offer_for(:'company_a', :'finq') #>> '{offer,status}', 'sent', '111: majitel bez předplatného (jen pro čtení) pošle nabídku na poptávku');
select t_eq(withdraw_offer(:'company_a', :'foffer')::int, 1, '111: majitel bez předplatného nabídku i stáhne');
select t_login('00000000-0000-0000-0000-0000000000a1');
select t_fails(format('select send_offer(%L, %L, 9000, null, null, %L)', :'company_a', :'finq', 'Kancelář bez předplatného nabídku neposílá.'),
  '111: bez předplatného nabídku nepošle kancelář, jen majitel');
select t_login('00000000-0000-0000-0000-00000000000b');
select t_fails(format('select send_offer(%L, %L, 9000, null, null, %L)', :'company_a', :'finq', 'Za cizí firmu bez předplatného taky ne.'),
  '111: za cizí firmu nabídku poslat nejde ani bez předplatného');
reset role;
select t_login(null) \g /dev/null
update companies set read_only = false where id = :'company_a';
delete from app.inquiry_offers where inquiry_id = :'finq';
delete from app.inquiries where id = :'finq';

-- ---------- přidat firmu bez registrace: účet automaticky, heslo odkazem z e-mailu (112) ----------
set role anon;
select t_login(null) \g /dev/null
select signup_add_firm('  Nova.Firma@Example.CZ ', 'NahodneHeslo-112-xyz') as af_user \gset
reset role;
select t_text((select email from auth.users where id = :'af_user'), 'nova.firma@example.cz', '112: e-mail uložený malými písmeny');
select t_text((select raw_user_meta_data ->> 'auto_account' from auth.users where id = :'af_user'), 'true', '112: účet označený jako založený automaticky');
select t_eq((select count(*)::int from auth.users where id = :'af_user' and encrypted_password = extensions.crypt('NahodneHeslo-112-xyz', encrypted_password)), 1,
  '112: s heslem z prohlížeče jde poprvé přihlásit');
select t_eq((select count(*)::int from auth.identities where user_id = :'af_user' and provider = 'email'), 1, '112: založená identita e-mail');
select t_eq((select count(*)::int from app.unverified_users where user_id = :'af_user'), 1, '112: e-mail zatím nepotvrzený');
select t_eq((select count(*)::int from app.email_verifications where user_id = :'af_user'), 0, '112: neposílá se běžný potvrzovací e-mail');
select t_eq((select count(*)::int from app.password_resets where user_id = :'af_user' and expires_at > now() + interval '6 days'), 1, '112: odkaz na heslo platí 7 dní');
select t_eq((select count(*)::int from app.email_log where to_email = 'nova.firma@example.cz' and kind = 'firma_pridana'), 1, '112: e-mail „firma je přidaná“ v logu');
select t_text((select body ->> 'subject' from net._test_requests order by id desc limit 1), 'Vaše firma je přidaná na iRemeslo.cz', '112: e-mail odešel přes Resend');
select t_eq((select count(*)::int from net._test_requests where body ->> 'html' like '%nova.firma@example.cz%' and body ->> 'subject' like 'Vaše firma%'), 1,
  '112: v e-mailu je přihlašovací e-mail');
select t_eq((select count(*)::int from net._test_requests where body ->> 'html' like '%NahodneHeslo%'), 0, '112: heslo se e-mailem neposílá');
select substring((select body ->> 'html' from net._test_requests order by id desc limit 1) from '/prihlaseni/nove-heslo\?t=([0-9a-f]{64})') as af_token \gset
select t_eq(length(:'af_token'), 64, '112: v e-mailu je odkaz na nastavení hesla');
set role anon;
select t_text((password_reset_info(:'af_token') ->> 'ok'), 'true', '112: odkaz z e-mailu platí');
select t_fails($q$select signup_add_firm('nova.firma@example.cz', 'JineHeslo-112-abc')$q$, '112: stejný e-mail nejde přidat dvakrát');
select t_fails($q$select signup_with_password('NOVA.FIRMA@example.cz', 'JineHeslo-112-abc')$q$, '112: ani běžnou registrací');
select t_fails($q$select signup_add_firm('neplatny-email', 'NahodneHeslo-112-xyz')$q$, '112: neplatný e-mail neprojde');
select t_text(reset_password(:'af_token', 'MojeNoveHeslo112'), 'nova.firma@example.cz', '112: heslo se nastaví odkazem z e-mailu');
reset role;
select t_eq((select count(*)::int from app.unverified_users where user_id = :'af_user'), 0, '112: nastavení hesla potvrdí e-mail');
select t_eq((select count(*)::int from auth.users where id = :'af_user' and encrypted_password = extensions.crypt('MojeNoveHeslo112', encrypted_password)), 1,
  '112: přihlášení novým heslem');
delete from auth.users where id = :'af_user';

-- ---------- provoz a bezpečnost (113) ----------
select t_eq((select count(*)::int from app.directory_hide_log where ico in ('00000019', '00000051') and hidden), 2, '113: každé skrytí firmy se zapíše');
insert into firm_directory (ico, name, obec, okres, nace, person) values ('00000116', 'TEST limit skrytí', 'Brno', 'CZ0642', '43210', false);
insert into app.directory_hide_log (ico, hidden) select lpad(g::text, 8, '9'), true from generate_series(1, 30) g;
set role anon;
select t_eq(hide_directory_firm('00000116')::int, 0, '113: nad limitem 30 za hodinu se nic neskryje');
select t_eq(hide_directory_firm('abc')::int, 0, '113: neplatné IČO se ignoruje');
reset role;
select t_eq((select count(*)::int from firm_directory where ico = '00000116' and hidden_at is null), 1, '113: firma zůstala v adresáři');
select t_eq((select count(*)::int from app.error_log where source = 'adresar' and message like 'Skrytí firmy z adresáře zastaveno limitem%'), 1, '113: zastavení limitem jde do přehledu chyb');
delete from app.directory_hide_log where ico like '9%';
set role anon;
select t_eq(hide_directory_firm('00000116')::int, 1, '113: pod limitem skrytí funguje');
reset role;
delete from firm_directory where ico = '00000116';

update app.email_log set checked_at = now() where checked_at is null;
insert into net._http_response (id, status_code, content) values (-77131, 200, '{"id":"ok"}'), (-77132, 429, '{"message":"daily quota exceeded"}');
insert into app.email_log (to_email, kind, request_id, error, created_at) values
  ('ok@example.cz', 'test_ok', -77131, null, now() - interval '10 minutes'),
  ('limit@example.cz', 'test_limit', -77132, null, now() - interval '10 minutes'),
  ('chyba@example.cz', 'test_chyba', null, 'chybí klíč Resend', now() - interval '10 minutes'),
  ('ceka@example.cz', 'test_ceka', -77133, null, now() - interval '10 minutes');
select t_eq(app.check_email_failures(), 2, '113: hlídání e-mailů najde 2 neodeslané (limit Resend, chybějící klíč)');
select t_eq((select count(*)::int from app.error_log where source = 'email' and message like 'E-mail se neodeslal (test_limit): Resend 429%'), 1, '113: chyba Resend v přehledu chyb');
select t_eq((select count(*)::int from app.error_log where source = 'email' and message = 'E-mail se neodeslal (test_chyba): chybí klíč Resend'), 1, '113: chybějící klíč v přehledu chyb');
select t_eq((select count(*)::int from app.email_log where kind = 'test_ceka' and checked_at is null), 1, '113: e-mail bez odpovědi se zatím jen čeká');
select t_eq(app.check_email_failures(), 0, '113: stejný e-mail se nehlásí dvakrát');
update app.email_log set created_at = now() - interval '2 hours' where kind = 'test_ceka';
select t_eq(app.check_email_failures(), 1, '113: bez odpovědi po hodině = chyba');
set role anon;
select t_fails('select app.check_email_failures()', '113: hlídání e-mailů nespustí návštěvník');
reset role;
delete from app.email_log where kind like 'test_%';
delete from net._http_response where id in (-77131, -77132);
delete from app.error_log where source in ('email', 'adresar');
select t_eq((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'is_listina'
  and exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')), 1, '113: pomocné funkce mají pevnou search_path');

-- ---------- hledání ukáže zveřejněné profily ověřených firem (114) ----------
reset role;
delete from provider_categories where company_id = :'company_a';
insert into provider_categories (company_id, category_id) values (:'company_a', :'cat_dsg');
update inquiry_alert_settings set regions = '{praha}' where company_id = :'company_a';
update app.company_profiles set published = true, about = 'Malujeme byty v Praze.' where company_id = :'company_a';
select set_config('app.ares', 'on', false) \g /dev/null
update companies set ico_verified_at = coalesce(ico_verified_at, now()) where id = :'company_a';
select set_config('app.ares', 'off', false) \g /dev/null
set role anon;
select t_eq(jsonb_array_length(public.search_providers(:'cat_dsg', 'praha')), 1, '114: hledání vypíše firmu se zveřejněným profilem');
select t_text((public.search_providers(:'cat_dsg', 'praha')->0->>'ico'), '25020137', '114: s IČO pro odkaz na profil');
select t_text((public.search_providers(:'cat_dsg', 'praha')->0->>'about'), 'Malujeme byty v Praze.', '114: s krátkým popisem');
select t_eq(jsonb_array_length(public.search_providers(:'cat_auto', 'praha')), 1, '114: specialista i u nadřazeného oboru');
select t_eq(jsonb_array_length(public.search_providers(:'cat_dsg', 'jihomoravsky')), 0, '114: mimo oblast působení se nevypíše');
select t_eq(jsonb_array_length(public.search_providers(:'cat_dsg', null)), 1, '114: bez kraje (místo nepoznané) se vypíše');
reset role;
update app.company_profiles set published = false where company_id = :'company_a';
set role anon;
select t_eq(jsonb_array_length(public.search_providers(:'cat_dsg', 'praha')), 0, '114: nezveřejněný profil se nevypíše (zůstane jen v počtu)');
select t_eq(public.search_provider_count(:'cat_dsg', 'praha'), 1, '114: počet ověřených firem se nemění');
reset role;
update app.company_profiles set published = true where company_id = :'company_a';
update auth.users set banned_until = now() + interval '1 day' where id = '00000000-0000-0000-0000-00000000000a';
select t_eq(jsonb_array_length(public.search_providers(:'cat_dsg', 'praha')), 0, '114: profil zablokovaného majitele se nevypíše');
update auth.users set banned_until = null where id = '00000000-0000-0000-0000-00000000000a';
delete from provider_categories where company_id = :'company_a';

\echo
\echo 'VŠECHNY DATABÁZOVÉ TESTY PROŠLY'
