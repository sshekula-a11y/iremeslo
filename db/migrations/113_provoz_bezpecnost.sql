-- 113: provoz a bezpečnost
--  1) Skrytí firmy z adresáře (námitka) smí kdokoli, ale s limitem: skript by jinak mohl hromadně skrýt
--     celý adresář. Celkem 30 za hodinu a 100 za den (jedna adresa 5 za hodinu); každé skrytí se zapíše,
--     aby šlo hromadné zneužití dohledat a vrátit. Nad limitem se nic neskryje a chyba jde do /ssh/chyby.
--  2) Hlídání e-mailů: každých 15 minut se zkontrolují odpovědi Resend; neodeslaný e-mail (limit, chybný klíč,
--     odmítnutí) se zapíše do přehledu chyb a správce ho dostane v denním souhrnu.
--  3) Pevná search_path u pomocných funkcí (upozornění Supabase „function_search_path_mutable“).

-- 1) Skrytí firmy s limitem a záznamem
create table if not exists app.directory_hide_log (
  id bigint generated always as identity primary key,
  ico text not null,
  src_hash text,
  hidden boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists directory_hide_log_created_idx on app.directory_hide_log (created_at desc);
alter table app.directory_hide_log enable row level security;

create or replace function public.hide_directory_firm(p_ico text)
returns boolean language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v_src text := app.caller_ip_hash();
  v_ok boolean;
  v_okres text;
begin
  if p_ico is null or p_ico !~ '^\d{8}$' then return false; end if;
  if (select count(*) from app.directory_hide_log where hidden and created_at > now() - interval '1 hour') >= 30
     or (select count(*) from app.directory_hide_log where hidden and created_at > now() - interval '1 day') >= 100
     or (v_src is not null and (select count(*) from app.directory_hide_log where src_hash = v_src and created_at > now() - interval '1 hour') >= 5) then
    perform public.report_error('adresar', '/firma/' || p_ico, 'Skrytí firmy z adresáře zastaveno limitem – možné hromadné zneužití, zkontrolujte app.directory_hide_log', null);
    return false;
  end if;

  update public.firm_directory set hidden_at = now(), hidden_reason = 'namitka', updated_at = now()
  where ico = p_ico and hidden_at is null
  returning okres into v_okres;
  if v_okres is not null then
    update public.firm_directory_okres set n = greatest(n - 1, 0) where okres = v_okres;
  end if;
  update public.firm_registry set hidden_at = now(), hidden_reason = 'namitka', updated_at = now()
  where ico = p_ico and hidden_at is null;
  v_ok := v_okres is not null or found;

  insert into app.directory_hide_log (ico, src_hash, hidden) values (p_ico, v_src, v_ok);
  return v_ok;
end $$;
revoke all on function public.hide_directory_firm(text) from public;
grant execute on function public.hide_directory_firm(text) to anon, authenticated;

-- 2) Hlídání neodeslaných e-mailů
alter table app.email_log add column if not exists checked_at timestamptz;
create index if not exists email_log_unchecked_idx on app.email_log (created_at) where checked_at is null;

create or replace function app.check_email_failures() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  n int := 0;
begin
  for r in
    select l.id, l.kind, l.error, l.request_id, l.created_at, h.status_code, h.content, h.error_msg
    from app.email_log l
    left join net._http_response h on h.id = l.request_id
    where l.checked_at is null and l.created_at < now() - interval '2 minutes'
    order by l.id
    limit 2000
  loop
    -- Odpověď ještě nepřišla: počkat (nejdéle 1 hodinu, pak je to chyba).
    if r.error is null and r.request_id is not null and r.status_code is null and r.error_msg is null
       and r.created_at > now() - interval '1 hour' then
      continue;
    end if;
    if r.error is not null or r.request_id is null or r.status_code is null or r.status_code not between 200 and 299 then
      perform public.report_error('email', r.kind,
        'E-mail se neodeslal (' || r.kind || '): ' || coalesce(
          r.error,
          'Resend ' || r.status_code || ' ' || left(coalesce(r.content, ''), 160),
          r.error_msg,
          'bez odpovědi od Resend'), null);
      n := n + 1;
    end if;
    update app.email_log set checked_at = now() where id = r.id;
  end loop;
  return n;
end $$;
revoke all on function app.check_email_failures() from public, anon, authenticated;

-- Starší e-maily už se nekontrolují (odpovědi Resend se po 6 hodinách mažou).
update app.email_log set checked_at = now() where checked_at is null and created_at < now() - interval '1 hour';

do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('iremeslo-email-failures', '*/15 * * * *', 'select app.check_email_failures()');
  end if;
end $$;

-- 3) Pevná search_path u pomocných funkcí
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app' and p.proname in ('billing_vat_pct', 'svj_defect_status_label', 'svj_category_ok', 'quote_next_reminder',
      'directory_name_inactive', 'firm_directory_hide_inactive', 'region_from_okres', 'is_listina')
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
  loop
    execute format('alter function %s set search_path = public, pg_temp', f.sig);
  end loop;
end $$;
