-- IR-06: hledání „služba + místo“ na úvodní stránce.
--  1) app.directory_obce – obce ČR (z adresáře firem) s okresem a krajem; našeptávač obce bez diakritiky.
--  2) public.place_suggest(q) – obce pro našeptávač / převod obce na kraj.
--  3) public.search_provider_count(kategorie, kraj) – kolik ověřených firem na iRemeslo se na obor specializuje v kraji
--     (stejná pravidla jako párování poptávek: obor nebo jeho podobor, nadřazený obor od 2. úrovně, oblast působení).

create table if not exists app.directory_obce (
  obec text not null,
  okres text not null,
  region text not null,
  n int not null,
  norm text not null,
  primary key (obec, okres)
);
create index if not exists directory_obce_norm on app.directory_obce (norm text_pattern_ops);
alter table app.directory_obce enable row level security;

create or replace function app.region_from_okres(p_okres text) returns text
language sql immutable as $$
  select case
    when p_okres like 'CZ01%' then 'praha'
    when p_okres like 'CZ02%' then 'stredocesky'
    when p_okres like 'CZ031%' then 'jihocesky'
    when p_okres like 'CZ032%' then 'plzensky'
    when p_okres like 'CZ041%' then 'karlovarsky'
    when p_okres like 'CZ042%' then 'ustecky'
    when p_okres like 'CZ051%' then 'liberecky'
    when p_okres like 'CZ052%' then 'kralovehradecky'
    when p_okres like 'CZ053%' then 'pardubicky'
    when p_okres like 'CZ063%' then 'vysocina'
    when p_okres like 'CZ064%' then 'jihomoravsky'
    when p_okres like 'CZ071%' then 'olomoucky'
    when p_okres like 'CZ072%' then 'zlinsky'
    when p_okres like 'CZ080%' then 'moravskoslezsky'
  end
$$;

create or replace function app.directory_obce_refresh() returns void
language sql security definer set search_path = public, pg_temp as $$
  delete from app.directory_obce;
  insert into app.directory_obce (obec, okres, region, n, norm)
  select d.obec, d.okres, app.region_from_okres(d.okres), count(*)::int, app.norm(d.obec)
  from public.firm_directory d
  where coalesce(d.obec, '') <> '' and app.region_from_okres(d.okres) is not null
  group by d.obec, d.okres;
$$;
select app.directory_obce_refresh();

/** Obce pro našeptávač: nejdřív přesná shoda (bez diakritiky), pak začátek názvu, větší obce dřív. */
create or replace function public.place_suggest(p_q text, p_limit int default 8)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with q as (select app.norm(btrim(left(coalesce(p_q, ''), 60))) as t)
  select coalesce(jsonb_agg(jsonb_build_object('obec', o.obec, 'okres', o.okres, 'region', o.region) order by o.exact desc, o.n desc, o.obec), '[]'::jsonb)
  from (
    select d.obec, d.okres, d.region, d.n, (d.norm = q.t) as exact
    from app.directory_obce d, q
    where length(q.t) >= 2 and d.norm like replace(replace(replace(q.t, '\', '\\'), '%', '\%'), '_', '\_') || '%'
    order by (d.norm = q.t) desc, d.n desc, d.obec
    limit least(greatest(coalesce(p_limit, 8), 1), 20)
  ) o
$$;
grant execute on function public.place_suggest(text, int) to anon, authenticated;

/** Počet ověřených firem (IČO z ARES), které se na obor specializují v daném kraji. Bez zkušebních firem. */
create or replace function public.search_provider_count(p_category uuid, p_region text)
returns int language sql stable security definer set search_path = public, pg_temp as $$
  with cat as (
    select c.id, c.path from public.categories c where c.id = p_category and c.is_active
  ), anc as (
    select a.id from cat, app.category_ancestors(cat.id) a where a.depth > 0
  )
  select count(distinct pc.company_id)::int
  from public.provider_categories pc
  join public.categories c on c.id = pc.category_id and c.is_active
  join public.companies co on co.id = pc.company_id
  left join public.inquiry_alert_settings s on s.company_id = pc.company_id
  cross join cat
  where co.ico_verified_at is not null
    and co.name <> 'TEST e2e (smazat)' and co.name not like '%(TEST, smazat)'
    and (c.path = cat.path or c.path like cat.path || '/%' or (c.id in (select id from anc) and c.level >= 2))
    and (p_region is null or cardinality(coalesce(s.regions, '{}')) = 0 or p_region = any (s.regions))
$$;
grant execute on function public.search_provider_count(uuid, text) to anon, authenticated;
