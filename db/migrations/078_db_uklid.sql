-- iŘemeslo – úklid databáze: pryč všechno, co web už nepoužívá.
--  1) Profese (nahradil je katalog oborů): tabulky professions, company_professions, category_professions a jejich funkce.
--  2) Průmysly (dřívější „poptávky pro firmy“, nahradil je katalog): industries, company_industries, sloupec inquiries.industry
--     a obor poptávky „prumysl“ (žádná taková poptávka neexistuje a formulář ji už vytvořit neumí).
--  3) Tabulky bez dat i bez použití: time_entries (výkazy hodin), category_translations, support_access_log.
--  4) Funkce, které nevolá web, jiná funkce, trigger, plánovač ani pravidla přístupu.
-- Funkce, které na odstraněné věci odkazovaly, jsou přepsané bez nich (jinak beze změny).

-- 4) nepoužívané funkce -------------------------------------------------------------------------------------------------
do $$
declare f regprocedure;
begin
  -- podle názvu (všechny varianty parametrů)
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where (n.nspname, p.proname) in (('app', 'inquiry_budget_legacy_ok'), ('app', 'svj_revision_kind_label'),
             ('public', 'admin_ares_checks'), ('public', 'admin_recheck_ares'), ('public', 'admin_inquiry_matching'),
             ('public', 'admin_set_inquiry_categories'), ('public', 'email_registered'), ('public', 'record_material_usage'),
             ('public', 'worker_job_materials'), ('public', 'worker_job_work'), ('public', 'admin_log_support_access'),
             ('public', 'admin_professions'), ('public', 'admin_save_profession'), ('public', 'admin_delete_profession'),
             ('public', 'set_company_professions'), ('public', 'set_company_industries'))
  loop
    execute format('drop function %s', f);
  end loop;
end $$;

-- 1+2) funkce přepsané bez profesí a průmyslů ---------------------------------------------------------------------------
create or replace function public.catalog_node(p_path text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  c public.categories%rowtype;
  red text;
begin
  select * into c from public.categories where path = p_path;
  if not found then
    select x.path into red from public.category_redirects r join public.categories x on x.id = r.category_id
     where r.old_path = p_path and app.category_visible(x.id);
    return case when red is not null then jsonb_build_object('redirect', red) end;
  end if;
  if not app.category_visible(c.id) then return null; end if;
  return jsonb_build_object(
    'id', c.id, 'name', c.name, 'slug', c.slug, 'path', c.path, 'level', c.level, 'type', c.type, 'description', c.description,
    'icon', c.icon, 'image_url', c.image_url, 'seo_title', c.seo_title, 'seo_description', c.seo_description,
    'updated_at', c.updated_at,
    'breadcrumbs', (select jsonb_agg(jsonb_build_object('name', x.name, 'path', x.path) order by a.depth desc)
                    from app.category_ancestors(c.id) a join public.categories x on x.id = a.id),
    'children', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'path', x.path, 'description', x.description,
                   'children', (select count(*) from public.categories y where y.parent_id = x.id and y.is_active))
                   order by x.sort_order, x.name), '[]'::jsonb)
                 from public.categories x where x.parent_id = c.id and x.is_active),
    'siblings', (select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'path', x.path) order by x.sort_order, x.name), '[]'::jsonb)
                 from public.categories x where x.parent_id is not distinct from c.parent_id and x.id <> c.id and x.is_active),
    'synonyms', (select coalesce(jsonb_agg(s.synonym order by s.synonym), '[]'::jsonb) from public.category_synonyms s where s.category_id = c.id),
    'providers', (select count(distinct pc.company_id) from public.provider_categories pc
                  where pc.category_id in (select d.id from public.categories d where d.path = c.path or d.path like c.path || '/%')),
    'open_inquiries', (select count(distinct i.id) from app.inquiry_categories ic join app.inquiries i on i.id = ic.inquiry_id
                       join public.categories d on d.id = ic.category_id
                       where (d.path = c.path or d.path like c.path || '/%') and i.status = 'open' and not i.is_demo and i.expires_at >= now())
  );
end $function$;

create or replace function app.inquiry_candidates(p_inquiry uuid)
 returns table(company_id uuid, category_id uuid, reason text, label text)
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  with inq as (
    select i.* from app.inquiries i where i.id = p_inquiry
  ), icats as (
    select ic.category_id, c.path from app.inquiry_categories ic join public.categories c on c.id = ic.category_id
    where ic.inquiry_id = p_inquiry
    union all
    select c.id, c.path from inq join public.categories c on c.legacy_category = inq.category and c.is_active
    where inq.category <> 'jine' and not exists (select 1 from app.inquiry_categories x where x.inquiry_id = p_inquiry)
  ), anc as (
    select distinct a.id from icats, app.category_ancestors(icats.category_id) a where a.depth > 0
  ), pcs as (
    select pc.company_id, pc.category_id, c.path, c.name,
           case when exists (select 1 from icats x where c.path = x.path or c.path like x.path || '/%') then 'specialista'
                when c.id in (select id from anc) and c.level >= 2 then 'specialista'
                when c.id in (select id from anc) then 'nadrazeny_obor' end as reason,
           case when cardinality(pc.regions) > 0 then pc.regions else coalesce(s.regions, '{}') end as regions
    from public.provider_categories pc
    join public.categories c on c.id = pc.category_id and c.is_active
    left join public.inquiry_alert_settings s on s.company_id = pc.company_id
  ), ok as (
    select p.* from pcs p, inq
    where p.reason is not null and (cardinality(p.regions) = 0 or inq.region is null or inq.region = any (p.regions))
  ), best as (
    select distinct on (ok.company_id) ok.company_id, ok.category_id, ok.reason, ok.name
    from ok order by ok.company_id, (ok.reason = 'specialista') desc, length(ok.path) desc
  )
  select b.company_id, b.category_id, b.reason, b.name from best b
  where b.reason = 'specialista' or not exists (select 1 from best x where x.reason = 'specialista')
$function$;

create or replace function app.inquiry_offers_json(iid uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  select coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', o.id, 'firm', c.name, 'ares_name', c.ares_name, 'ico', c.ico, 'city', c.city, 'web', c.web,
      'price', o.price, 'vat_note', o.vat_note, 'start_date', o.start_date, 'duration', o.duration, 'message', o.message,
      'valid_until', o.valid_until, 'status', o.status, 'created_at', o.created_at,
      'rating', app.company_rating(c.id),
      'reviews', (select coalesce(jsonb_agg(jsonb_build_object('rating', rv.rating, 'text', rv.text, 'author', rv.author, 'city', rv.city,
                    'created_at', rv.created_at, 'reply', rv.reply) order by rv.created_at desc), '[]'::jsonb)
                  from (select * from app.reviews where company_id = c.id and status = 'published' order by created_at desc limit 3) rv),
      'phone', case when o.status = 'accepted' then c.phone end,
      'email', case when o.status = 'accepted' then coalesce(c.email, (select u.email from public.memberships m join auth.users u on u.id = m.user_id
                                                                     where m.company_id = c.id and m.role = 'owner' order by m.created_at limit 1)) end)
      order by case o.status when 'accepted' then 0 when 'sent' then 1 else 2 end, o.price)
    from app.inquiry_offers o join public.companies c on c.id = o.company_id
    where o.inquiry_id = iid and o.status <> 'withdrawn'), '[]'::jsonb)
$function$;

create or replace function public.my_alert_settings(p_company uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare s public.inquiry_alert_settings%rowtype;
begin
  if not app.is_staff(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  select * into s from public.inquiry_alert_settings where company_id = p_company;
  return jsonb_build_object(
    'enabled', coalesce(s.enabled, true), 'frequency', coalesce(s.frequency, 'instant'), 'regions', to_jsonb(coalesce(s.regions, '{}')),
    'verified', (select c.ico_verified_at is not null from public.companies c where c.id = p_company),
    'sent_30d', (select count(distinct date_trunc('hour', a.sent_at)) from app.inquiry_alerts_sent a where a.company_id = p_company and a.sent_at > now() - interval '30 days'),
    'inquiries_30d', (select count(*) from app.inquiry_alerts_sent a where a.company_id = p_company and a.sent_at > now() - interval '30 days'));
end $function$;

create or replace function app.inquiry_public(i app.inquiries)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  select jsonb_build_object(
    'id', i.id, 'slug', i.slug, 'created_at', coalesce(i.confirmed_at, i.created_at), 'status',
    case when i.status = 'open' and i.expires_at < now() then 'expired' else i.status end,
    'category', i.category, 'title', i.title, 'quantity', i.quantity, 'unit', i.unit,
    'budget_kind', i.budget_kind, 'budget_min', i.budget_min, 'budget_max', i.budget_max,
    'description', i.description, 'city', i.city, 'zip', i.zip, 'region', i.region,
    'term', i.term, 'term_from', i.term_from, 'term_date', i.term_date,
    'expires_at', i.expires_at, 'is_demo', i.is_demo,
    'photos', case when i.photos_folder is not null and i.status in ('pending', 'open') then app.inquiry_photos(i.photos_folder) else '[]'::jsonb end,
    'views', (select count(*) from app.inquiry_contact_views v where v.inquiry_id = i.id)
  )
$function$;

drop function if exists public.list_inquiries(text, text, integer, integer, text, integer, text[], text, text[]);
create function public.list_inquiries(p_category text default null, p_city text default null, p_limit integer default 20,
  p_offset integer default 0, p_region text default null, p_days integer default null, p_categories text[] default null)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  with live as (
    select * from app.inquiries i where i.status = 'open' and i.expires_at >= now()
  ), f as (
    select * from live i
    where not i.is_demo
      and (coalesce(p_category, '') = '' or i.category = p_category)
      and (cardinality(coalesce(p_categories, '{}')) = 0 or i.category = any (p_categories))
      and (coalesce(p_region, '') = '' or i.region = p_region)
      and (p_days is null or coalesce(i.confirmed_at, i.created_at) >= now() - make_interval(days => least(greatest(p_days, 1), 365)))
      and (coalesce(trim(p_city), '') = '' or i.city ilike '%' || replace(replace(trim(p_city), '%', ''), '_', '') || '%'
           or i.zip like replace(replace(trim(p_city), ' ', ''), '%', '') || '%'
           or replace(i.zip, ' ', '') like replace(replace(trim(p_city), ' ', ''), '%', '') || '%')
  ), real_count as (
    select count(*) as n from live where not is_demo
  )
  select jsonb_build_object(
    'total', (select count(*) from f),
    'real_total', (select n from real_count),
    'items', coalesce((select jsonb_agg(app.inquiry_public(x) order by coalesce(x.confirmed_at, x.created_at) desc)
                       from (select * from f order by coalesce(confirmed_at, created_at) desc
                             limit least(greatest(coalesce(p_limit, 20), 1), 50) offset greatest(coalesce(p_offset, 0), 0)) x), '[]'::jsonb),
    'demo', case when (select n from real_count) >= 5 then '[]'::jsonb else
      coalesce((select jsonb_agg(app.inquiry_public(x) order by x.created_at desc)
                from (select * from live where is_demo order by created_at desc
                      limit least(greatest(coalesce(p_limit, 20), 1), 50)) x), '[]'::jsonb) end
  )
$function$;
grant execute on function public.list_inquiries(text, text, integer, integer, text, integer, text[]) to anon, authenticated;

-- process_inquiry_alerts a submit_inquiry: jen vypuštěné odkazy na průmysl (zbytek těla beze změny)
do $$
declare d text;
begin
  d := pg_get_functiondef('app.process_inquiry_alerts(text)'::regprocedure);
  d := replace(d, 'i.term, i.term_from, i.term_date, i.industry, i.category, i.category_id', 'i.term, i.term_from, i.term_date, i.category, i.category_id');
  d := replace(d, 'coalesce(app.category_breadcrumb(r.category_id), (select d.name from public.industries d where d.slug = r.industry),',
                  'coalesce(app.category_breadcrumb(r.category_id),');
  d := replace(d, E'                           when ''prumysl'' then ''průmyslu '' || app.html_escape(r.label)\n', '');
  d := replace(d, E'                           else ''profesí '' || app.html_escape(r.label) end;', E'                           else ''oboru '' || app.html_escape(r.label) end;');
  if d ~* 'industr|profes' then raise exception 'process_inquiry_alerts: zůstal odkaz na průmysl/profese'; end if;
  execute d;

  d := pg_get_functiondef('public.submit_inquiry(jsonb)'::regprocedure);
  d := replace(d, E'  v_industry text;\n', '');
  d := replace(d, E'  v_industry := case when v_category = ''prumysl'' then nullif(p ->> ''industry'', '''') end;\n', '');
  d := replace(d, E'  if v_category = ''prumysl'' and (v_industry is null or not exists (select 1 from public.industries d where d.slug = v_industry and d.published)) then\n    raise exception ''vyberte průmysl'' using errcode = ''22023'';\n  end if;\n', '');
  d := replace(d, 'insert into app.inquiries (category, category_id, industry, title,', 'insert into app.inquiries (category, category_id, title,');
  d := replace(d, 'values (v_category, v_category_id, v_industry, v_title,', 'values (v_category, v_category_id, v_title,');
  if d ~* 'industr|prumysl' then raise exception 'submit_inquiry: zůstal odkaz na průmysl'; end if;
  execute d;

  d := pg_get_functiondef('app.inquiry_category_label(text)'::regprocedure);
  d := replace(d, E'\n    when ''prumysl'' then ''Průmysl a služby pro firmy'' else ''Jiné'' end', E'\n    else ''Jiné'' end');
  if d ~ 'prumysl' then raise exception 'inquiry_category_label: zůstal průmysl'; end if;
  execute d;
end $$;

-- 1) profese ------------------------------------------------------------------------------------------------------------
drop table if exists public.category_professions;
drop table if exists public.company_professions;
drop table if exists public.professions;
drop function if exists app.company_professions_limit();

-- 2) průmysly -----------------------------------------------------------------------------------------------------------
alter table app.inquiries drop constraint if exists inquiries_industry_check;
alter table app.inquiries drop column if exists industry;
drop table if exists public.company_industries;
drop table if exists public.industries;
drop function if exists app.company_industries_limit();
alter table app.inquiries drop constraint if exists inquiries_category_check;
alter table app.inquiries add constraint inquiries_category_check check (category = any (array[
  'malovani', 'fasady', 'cisteni', 'renovace', 'strechy', 'podlahy', 'obklady', 'zednicke', 'instalace', 'elektro',
  'tesarske', 'zahrada', 'uklid', 'auto', 'jine']));
alter table app.inquiry_matches drop constraint if exists inquiry_matches_reason_check;
alter table app.inquiry_matches add constraint inquiry_matches_reason_check check (reason = any (array['specialista', 'nadrazeny_obor']));

-- 3) prázdné nepoužívané tabulky ----------------------------------------------------------------------------------------
drop table if exists public.time_entries;
drop table if exists public.category_translations;
drop table if exists public.support_access_log;
