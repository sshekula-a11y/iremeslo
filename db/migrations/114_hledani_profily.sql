-- 114: hledání „služba + místo“ ukáže ověřené firmy na iRemeslo se zveřejněným profilem
--  Dosud stránka /hledat u firem registrovaných na iRemeslo ukazovala jen počet; seznam s odkazy byl jen z registru ČSÚ.
--  Firma, která si zveřejnila profil (a není v registru pod svým oborem), tak ve výsledcích nebyla vidět vůbec.
--  public.search_providers vrací stejné firmy, jaké počítá search_provider_count (obor nebo podobor, nadřazený obor
--  od 2. úrovně, oblast působení), ale jen ty se zveřejněným profilem (app.profile_company: ověřené IČO, majitel
--  není zablokovaný). Nezveřejněné firmy zůstávají jen v počtu.

create or replace function public.search_providers(p_category uuid, p_region text default null, p_limit int default 20)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with cat as (
    select c.id, c.path from public.categories c where c.id = p_category and c.is_active
  ), anc as (
    select a.id from cat, app.category_ancestors(cat.id) a where a.depth > 0
  ), hits as (
    select distinct co.id, co.ico, co.name, co.city, p.logo, p.about, p.published_at
    from public.provider_categories pc
    join public.categories c on c.id = pc.category_id and c.is_active
    join public.companies co on co.id = pc.company_id
    join app.company_profiles p on p.company_id = co.id and p.published
    left join public.inquiry_alert_settings s on s.company_id = pc.company_id
    cross join cat
    where co.ico_verified_at is not null
      and co.name <> 'TEST e2e (smazat)' and co.name not like '%(TEST, smazat)'
      and (c.path = cat.path or c.path like cat.path || '/%' or (c.id in (select id from anc) and c.level >= 2))
      and (p_region is null or cardinality(coalesce(s.regions, '{}')) = 0 or p_region = any (s.regions))
      and app.profile_company(co.ico) = co.id
  )
  select coalesce(jsonb_agg(jsonb_build_object('ico', h.ico, 'name', h.name, 'city', h.city, 'logo', h.logo,
           'about', left(regexp_replace(coalesce(h.about, ''), '\s+', ' ', 'g'), 180))
         order by h.published_at, h.name), '[]'::jsonb)
  from (select * from hits order by published_at, name limit least(greatest(coalesce(p_limit, 20), 1), 50)) h
$$;
revoke all on function public.search_providers(uuid, text, int) from public;
grant execute on function public.search_providers(uuid, text, int) to anon, authenticated;
