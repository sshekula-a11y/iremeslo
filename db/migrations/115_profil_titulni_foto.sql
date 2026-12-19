-- iŘemeslo – veřejný profil: volitelná titulní (profilová) fotka nad hlavičkou profilu.
-- Soubor company-profiles/<id firmy>/cover-<náhodné>.(jpg|png|webp); nahrává a mění jen majitel, nejvýš 2 (výměna).
-- Bez titulní fotky se profil zobrazí bez ní (dřív se automaticky brala první fotka galerie).

alter table app.company_profiles add column if not exists cover text
  check (cover is null or cover ~ '^[0-9a-f-]{36}/cover-[0-9a-z]{6,32}\.(jpg|png|webp)$');

create or replace function app.profile_json(p_company uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'ico', c.ico, 'name', c.name, 'ares_name', c.ares_name, 'city', c.city, 'web', c.web,
    'phone', case when coalesce(p.show_phone, true) then nullif(btrim(c.phone), '') end,
    'email', case when coalesce(p.show_email, true) then nullif(btrim(c.email), '') end,
    'about', p.about, 'logo', p.logo, 'cover', p.cover, 'gallery', app.profile_gallery(c.id),
    'verified', c.ico_verified_at is not null, 'since', c.created_at,
    'rating', app.company_rating(c.id),
    'regions', to_jsonb(coalesce((select s.regions from public.inquiry_alert_settings s where s.company_id = c.id), '{}')),
    'categories', (select coalesce(jsonb_agg(cat.name order by cat.path), '[]'::jsonb)
                   from public.provider_categories pc join public.categories cat on cat.id = pc.category_id
                   where pc.company_id = c.id and app.category_visible(cat.id)),
    'reviews', (select coalesce(jsonb_agg(jsonb_build_object('rating', rv.rating, 'text', rv.text, 'author', rv.author, 'city', rv.city,
                  'category', rv.category, 'created_at', rv.created_at, 'reply', rv.reply) order by rv.created_at desc), '[]'::jsonb)
                from (select * from app.reviews where company_id = c.id and status = 'published' order by created_at desc limit 20) rv))
  from public.companies c left join app.company_profiles p on p.company_id = c.id
  where c.id = p_company
$$;
revoke all on function app.profile_json(uuid) from public, anon, authenticated;

/** Nastavit nebo odebrat titulní fotku profilu (soubor už je nahraný v úložišti). */
create or replace function public.set_company_profile_cover(p_company uuid, p_name text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.is_owner(p_company) then raise exception 'profil upravuje jen majitel firmy' using errcode = '42501'; end if;
  if p_name is not null and (p_name !~ ('^' || p_company::text || '/cover-[0-9a-z]{6,32}\.(jpg|png|webp)$')
     or not exists (select 1 from storage.objects where bucket_id = 'company-profiles' and name = p_name)) then
    raise exception 'titulní fotka není nahraná';
  end if;
  insert into app.company_profiles (company_id, cover) values (p_company, p_name)
  on conflict (company_id) do update set cover = excluded.cover, updated_at = now();
  return (select ico from public.companies where id = p_company);
end $$;
revoke all on function public.set_company_profile_cover(uuid, text) from public, anon;
grant execute on function public.set_company_profile_cover(uuid, text) to authenticated;

/** Smí se obrázek nahrát? Jen majitel do složky své firmy; galerie nejvýš 12 fotek, logo a titulní fotka nejvýš 2 (výměna). */
create or replace function public.company_profile_upload_ok(p_name text) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_folder text := split_part(p_name, '/', 1);
begin
  if p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(logo|g|cover)-[0-9a-z]{6,32}\.(jpg|png|webp)$' then return false; end if;
  if not app.is_owner(v_folder::uuid) then return false; end if;
  if p_name like v_folder || '/g-%'
     and (select count(*) from storage.objects where bucket_id = 'company-profiles' and name like v_folder || '/g-%') >= 12 then return false; end if;
  if p_name like v_folder || '/logo-%'
     and (select count(*) from storage.objects where bucket_id = 'company-profiles' and name like v_folder || '/logo-%') >= 2 then return false; end if;
  if p_name like v_folder || '/cover-%'
     and (select count(*) from storage.objects where bucket_id = 'company-profiles' and name like v_folder || '/cover-%') >= 2 then return false; end if;
  return true;
end $$;
revoke all on function public.company_profile_upload_ok(text) from public, anon;
grant execute on function public.company_profile_upload_ok(text) to authenticated;
