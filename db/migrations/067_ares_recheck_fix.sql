-- iŘemeslo – oprava 064: opakované ověření už ověřené firmy nesmí skončit chybou „IČO používá jiná firma“
-- (dvě firmy se stejným IČO ověřené před pravidlem 040). Taková firma zůstane ověřená a doplní se jí zápis v rejstříku.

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
        if not exists (select 1 from public.companies c where c.id = r.company_id and c.ico = r.ico and c.ico_verified_at is not null)
           and exists (select 1 from public.companies c where c.ico = r.ico and c.id <> r.company_id and c.ico_verified_at is not null) then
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

-- Oprava stavu u firem, kterým nové ověření z 064 omylem zapsalo chybu, a doplnění zápisu z uložené odpovědi ARES.
do $$
declare
  r record;
  j jsonb;
begin
  for r in
    select a.company_id, a.request_id from app.ares_checks a join public.companies c on c.id = a.company_id
    where a.status = 'error' and a.detail like 'IČO už v iŘemeslo používá jiná%' and c.ico_verified_at is not null and c.ico = a.ico
  loop
    update app.ares_checks set status = 'verified', checked_at = now(),
      detail = (select ares_name from public.companies where id = r.company_id) where company_id = r.company_id;
    begin
      select content::jsonb into j from net._http_response where id = r.request_id;
    exception when others then
      j := null;
    end;
    if j is not null then perform app.register_entry_after_verify(r.company_id, j); end if;
  end loop;
end $$;
