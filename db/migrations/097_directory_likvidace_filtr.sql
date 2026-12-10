-- IR-02: adresář z veřejného registru – bez subjektů v likvidaci, konkurzu nebo insolvenci; filtr oboru a hledání v okrese.
-- Důvod skrytí: 'namitka' (firma se ozvala), 'likvidace' (podle názvu v registru). Skrytá firma: mimo seznam, sitemap i /firma/[IČO].
alter table public.firm_directory add column if not exists hidden_reason text;
update public.firm_directory set hidden_reason = 'namitka' where hidden_at is not null and hidden_reason is null;

create or replace function app.directory_name_inactive(p_name text) returns boolean
language sql immutable as $$
  select coalesce(p_name, '') ~* '(v\s*likvidaci|\mv\s*likv\.|v\s*konkurzu|v\s*insolvenci|v\s*úpadku)';
$$;

update public.firm_directory set hidden_at = now(), hidden_reason = 'likvidace', updated_at = now()
where hidden_at is null and app.directory_name_inactive(name);

-- Nový import: subjekt v likvidaci se rovnou skryje.
create or replace function app.firm_directory_hide_inactive() returns trigger
language plpgsql as $$
begin
  if new.hidden_at is null and app.directory_name_inactive(new.name) then
    new.hidden_at := now(); new.hidden_reason := 'likvidace';
  end if;
  return new;
end $$;
drop trigger if exists firm_directory_hide_inactive on public.firm_directory;
create trigger firm_directory_hide_inactive before insert or update of name on public.firm_directory
  for each row execute function app.firm_directory_hide_inactive();

create or replace function public.hide_directory_firm(p_ico text)
returns boolean language sql volatile security definer set search_path = public, pg_temp as $$
  with h as (
    update public.firm_directory set hidden_at = now(), hidden_reason = 'namitka', updated_at = now()
    where ico = p_ico and hidden_at is null
    returning okres
  ), c as (
    update public.firm_directory_okres o set n = greatest(o.n - 1, 0) from h where o.okres = h.okres returning true
  )
  select exists (select 1 from h);
$$;

-- Seznam okresu s filtrem: obor (předpona kódu CZ-NACE) a/nebo název či IČO. Po 100, o jeden víc = je další strana.
create or replace function public.directory_search(p_okres text, p_nace text default null, p_q text default null, p_page int default 1)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with q as (select nullif(regexp_replace(coalesce(p_nace, ''), '\D', '', 'g'), '') as nace,
                    nullif(btrim(coalesce(p_q, '')), '') as t),
  rows as (
    select f.ico, f.name, f.obec, f.okres, f.nace, f.person, f.founded
    from public.firm_directory f, q
    where f.okres = p_okres and f.hidden_at is null
      and (q.nace is null or f.nace like q.nace || '%')
      and (q.t is null or f.ico = regexp_replace(q.t, '\s', '', 'g')
           or f.name ilike '%' || replace(replace(replace(q.t, '\', ''), '%', ''), '_', '\_') || '%')
    order by f.pos
    limit 101 offset (least(greatest(coalesce(p_page, 1), 1), 200) - 1) * 100
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(to_jsonb(r)) from (select * from rows limit 100) r), '[]'::jsonb),
    'more', (select count(*) from rows) > 100);
$$;
revoke all on function public.directory_search(text, text, text, int) from public;
grant execute on function public.directory_search(text, text, text, int) to anon, authenticated;

select public.app_directory_recount();

-- Počet firem registrovaných na platformě s IČO ověřeným v ARES (odděleně od čísel z registru).
create or replace function public.platform_firm_count() returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int from public.companies
  where ico_verified_at is not null and name <> 'TEST e2e (smazat)' and name not like '%(TEST, smazat)';
$$;
revoke all on function public.platform_firm_count() from public;
grant execute on function public.platform_firm_count() to anon, authenticated;
