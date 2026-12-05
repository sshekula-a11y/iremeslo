-- iŘemeslo – zápis v rejstříku (na doklady) se po zadání IČO doplní sám všem firmám.
--
-- Po ověření IČO v ARES (app.process_ares_checks) se u firmy s prázdným „Zápis v rejstříku“:
--  * zapsané ve veřejném rejstříku (ARES VR aktivní) pošle dotaz na spisovou značku a uloží
--    „Zapsáno v obchodním rejstříku vedeném …, oddíl C, vložka 12345“,
--  * u živnostníka (jen RŽP) uloží „Zapsán v živnostenském rejstříku“.
-- Vyplněný údaj se nikdy nepřepisuje. Stávající ověřené firmy s prázdným údajem se doplní hned (dotaz do ARES).
-- Text odpovídá apps/web/src/lib/register-entry.ts (formatRegisterEntry).

alter table app.ares_checks add column if not exists vr_request_id bigint;
alter table app.ares_checks add column if not exists vr_requested_at timestamptz;
alter table app.ares_checks add column if not exists vr_attempts int not null default 0;

/** Spisová značka z odpovědi ARES VR → text na doklady (null, když ji ARES neuvádí). */
create or replace function app.register_entry_from_vr(j jsonb) returns text
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  zaznam jsonb;
  sz jsonb;
  oddil text;
  court text;
  reg text;
begin
  select z into zaznam from jsonb_array_elements(coalesce(j -> 'zaznamy', '[]')) z
  order by (z ->> 'primarniZaznam')::boolean desc nulls last limit 1;
  if zaznam is null then return null; end if;
  -- poslední platná značka (bez data výmazu) s oddílem a vložkou
  select s into sz from jsonb_array_elements(coalesce(zaznam -> 'spisovaZnacka', '[]')) with ordinality as t(s, n)
  where coalesce(s ->> 'oddil', '') <> '' and coalesce(s ->> 'vlozka', '') <> '' and s ->> 'datumVymazu' is null
  order by n desc limit 1;
  if sz is null then return null; end if;
  oddil := btrim(sz ->> 'oddil');
  court := case upper(coalesce(sz ->> 'soud', ''))
    when 'MSPH' then 'Městským soudem v Praze'
    when 'KSCB' then 'Krajským soudem v Českých Budějovicích'
    when 'KSPL' then 'Krajským soudem v Plzni'
    when 'KSUL' then 'Krajským soudem v Ústí nad Labem'
    when 'KSHK' then 'Krajským soudem v Hradci Králové'
    when 'KSBR' then 'Krajským soudem v Brně'
    when 'KSOS' then 'Krajským soudem v Ostravě'
  end;
  reg := case upper(oddil)
    when 'L' then 'spolkovém rejstříku'
    when 'N' then 'nadačním rejstříku'
    when 'U' then 'rejstříku ústavů'
    when 'S' then 'rejstříku společenství vlastníků jednotek'
    when 'O' then 'rejstříku obecně prospěšných společností'
    else 'obchodním rejstříku'
  end;
  return 'Zapsáno ' || case when reg ~ '^[sz]' then 've ' else 'v ' end || reg
    || coalesce(' vedeném ' || court, '') || ', oddíl ' || oddil || ', vložka ' || (sz ->> 'vlozka');
end $$;
revoke all on function app.register_entry_from_vr(jsonb) from public, anon, authenticated;

/** Dotaz na spisovou značku do ARES VR (jen když firma zápis ještě nemá). */
create or replace function app.register_entry_request(p_company uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ico text;
begin
  select ico into v_ico from public.companies where id = p_company and coalesce(btrim(register_entry), '') = '';
  if v_ico is null then return; end if;
  update app.ares_checks set
    vr_request_id = net.http_get(
      url := 'https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty-vr/' || v_ico,
      headers := '{"Accept": "application/json"}'::jsonb,
      timeout_milliseconds := 10000),
    vr_requested_at = now(), vr_attempts = vr_attempts + 1
  where company_id = p_company;
end $$;
revoke all on function app.register_entry_request(uuid) from public, anon, authenticated;

/** Po ověření IČO: podle registrací v ARES doplní zápis (živnostník hned, veřejný rejstřík dotazem). */
create or replace function app.register_entry_after_verify(p_company uuid, j jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from public.companies where id = p_company and coalesce(btrim(register_entry), '') = '') then return; end if;
  if j #>> '{seznamRegistraci,stavZdrojeVr}' = 'AKTIVNI' then
    update app.ares_checks set vr_attempts = 0 where company_id = p_company;
    perform app.register_entry_request(p_company);
  elsif j #>> '{seznamRegistraci,stavZdrojeRzp}' = 'AKTIVNI' then
    update public.companies set register_entry = 'Zapsán v živnostenském rejstříku'
    where id = p_company and coalesce(btrim(register_entry), '') = '';
  end if;
end $$;
revoke all on function app.register_entry_after_verify(uuid, jsonb) from public, anon, authenticated;

/** Přečte odpovědi ARES VR a uloží zápis do prázdného údaje. Výpadek = další pokus (nejvýš 3×). */
create or replace function app.process_register_entries() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  resp record;
  j jsonb;
  v text;
  n int := 0;
begin
  for r in select * from app.ares_checks where vr_request_id is not null order by vr_requested_at limit 200 loop
    select status_code, content into resp from net._http_response where id = r.vr_request_id;
    if not found then
      if r.vr_requested_at < now() - interval '10 minutes' then
        if r.vr_attempts >= 3 then
          update app.ares_checks set vr_request_id = null where company_id = r.company_id;
        else
          perform app.register_entry_request(r.company_id);
        end if;
      end if;
      continue;
    end if;
    if resp.status_code = 200 then
      begin
        j := resp.content::jsonb;
      exception when others then
        j := null;
      end;
      v := case when j is not null and j ->> 'icoId' is distinct from null and j ->> 'icoId' <> r.ico then null
                else app.register_entry_from_vr(j) end;
      if v is not null then
        update public.companies set register_entry = v
        where id = r.company_id and ico = r.ico and coalesce(btrim(register_entry), '') = '';
      end if;
      update app.ares_checks set vr_request_id = null where company_id = r.company_id;
    elsif resp.status_code in (400, 404) or r.vr_attempts >= 3 then
      update app.ares_checks set vr_request_id = null where company_id = r.company_id;
    elsif r.vr_requested_at < now() - interval '5 minutes' then
      perform app.register_entry_request(r.company_id);
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function app.process_register_entries() from public, anon, authenticated;

-- Ověření v ARES: navíc doplní zápis v rejstříku; opakované ověření stejného IČO nemění datum ověření.
create or replace function app.process_ares_checks() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  resp record;
  j jsonb;
  n int := 0;
begin
  for r in select * from app.ares_checks where status = 'pending' order by requested_at limit 200 loop
    select status_code, content into resp from net._http_response where id = r.request_id;
    if not found then
      if r.requested_at < now() - interval '10 minutes' then
        if r.attempts >= 5 then
          update app.ares_checks set status = 'error', checked_at = now(), detail = 'ARES neodpověděl' where company_id = r.company_id;
        else
          perform app.ares_request(r.company_id);
        end if;
      end if;
      continue;
    end if;

    if resp.status_code = 200 then
      begin
        j := resp.content::jsonb;
      exception when others then
        j := null;
      end;
      if j is not null and j ->> 'ico' = r.ico then
        if exists (select 1 from public.companies c where c.ico = r.ico and c.id <> r.company_id and c.ico_verified_at is not null) then
          update app.ares_checks set status = 'error', checked_at = now(),
            detail = 'IČO už v iŘemeslo používá jiná ověřená firma – napište na info@iremeslo.cz' where company_id = r.company_id;
        else
          perform set_config('app.ares', 'on', true);
          update public.companies set ico_verified_at = coalesce(ico_verified_at, now()), ares_name = left(j ->> 'obchodniJmeno', 300)
          where id = r.company_id and ico = r.ico;
          perform set_config('app.ares', 'off', true);
          update app.ares_checks set status = 'verified', checked_at = now(), detail = left(j ->> 'obchodniJmeno', 300) where company_id = r.company_id;
          perform app.register_entry_after_verify(r.company_id, j);
        end if;
      else
        update app.ares_checks set status = 'error', checked_at = now(), detail = 'nečekaná odpověď ARES' where company_id = r.company_id;
      end if;
    elsif resp.status_code in (400, 404) then
      update app.ares_checks set status = 'not_found', checked_at = now(), detail = 'IČO v ARES nenalezeno' where company_id = r.company_id;
    elsif r.attempts >= 5 then
      update app.ares_checks set status = 'error', checked_at = now(), detail = 'ARES vrátil ' || coalesce(resp.status_code::text, '?') where company_id = r.company_id;
    elsif r.requested_at < now() - interval '5 minutes' then
      perform app.ares_request(r.company_id);
    end if;
    n := n + 1;
  end loop;
  perform app.process_register_entries();
  return n;
end $$;
revoke all on function app.process_ares_checks() from public, anon, authenticated;

-- Stávající ověřené firmy bez zápisu: nové ověření v ARES (doplní zápis, datum ověření zůstane).
do $$
declare c uuid;
begin
  for c in select id from public.companies
           where ico is not null and ico_verified_at is not null and coalesce(btrim(register_entry), '') = ''
  loop
    perform app.ares_request(c);
  end loop;
end $$;
