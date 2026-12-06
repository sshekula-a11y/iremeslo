-- iŘemeslo – kraje u jednotlivých specializací zrušené. Kde firma pracuje, určuje jedna „oblast působení“
-- pro celou firmu (inquiry_alert_settings.regions, nejvýš 5 krajů; prázdné = celá ČR).
--  1) Firmy, které měly kraje u specializací a celou ČR jako oblast: oblast = sjednocení krajů specializací
--     (jen když měly kraje u všech specializací a vejdou se do 5 – jinak zůstává celá ČR, ať o nic nepřijdou).
--  2) Párování poptávek, seznam a ukládání specializací bez krajů; sloupec provider_categories.regions pryč.

-- 1) převod krajů -----------------------------------------------------------------------------------------------------
with spec as (
  select pc.company_id, bool_and(cardinality(pc.regions) > 0) as all_set,
         (select coalesce(array_agg(distinct r order by r), '{}') from public.provider_categories x, unnest(x.regions) r where x.company_id = pc.company_id) as regs
  from public.provider_categories pc group by pc.company_id
), todo as (
  select s.company_id, s.regs from spec s
  left join public.inquiry_alert_settings a on a.company_id = s.company_id
  where s.all_set and cardinality(s.regs) between 1 and 5 and cardinality(coalesce(a.regions, '{}')) = 0
)
insert into public.inquiry_alert_settings (company_id, regions)
select company_id, regs from todo
on conflict (company_id) do update set regions = excluded.regions;

-- 2) funkce bez krajů u specializací ----------------------------------------------------------------------------------
create or replace function public.set_provider_categories(p_company uuid, p_items jsonb)
 returns void
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  it jsonb;
  cid uuid;
begin
  if not app.can_write(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then raise exception 'neplatné specializace' using errcode = '22023'; end if;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 30 then raise exception 'vyberte nejvýše 30 specializací' using errcode = '22023'; end if;
  delete from public.provider_categories where company_id = p_company;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    cid := (it ->> 'category_id')::uuid;
    if not app.category_visible(cid) then raise exception 'neznámá nebo neaktivní kategorie' using errcode = '22023'; end if;
    insert into public.provider_categories (company_id, category_id) values (p_company, cid)
      on conflict (company_id, category_id) do nothing;
  end loop;
end $function$;

create or replace function public.provider_categories_list(p_company uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  select case when app.is_member(p_company) then coalesce(jsonb_agg(jsonb_build_object('category_id', c.id, 'name', c.name, 'path', c.path,
           'breadcrumb', app.category_breadcrumb(c.id), 'active', app.category_visible(c.id),
           'legacy', app.category_legacy(c.id))
         order by c.path), '[]'::jsonb) end
  from public.provider_categories pc join public.categories c on c.id = pc.category_id
  where pc.company_id = p_company
$function$;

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
           coalesce(s.regions, '{}') as regions  -- oblast působení firmy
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

alter table public.provider_categories drop constraint if exists provider_categories_regions_check;
alter table public.provider_categories drop column if exists regions;
