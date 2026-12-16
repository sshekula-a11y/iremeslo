-- iŘemeslo – veřejný profil registrované firmy na /firma/<IČO>: logo, fotogalerie, odkaz na web, kontakt,
-- reference (ověřená hodnocení), obory a oblast působení. Majitel ho zapne v aplikaci (/app/profil) a vidí statistiky
-- (zobrazení profilu a kliknutí na web, telefon a e-mail). Profil je zdarma i po skončení zkušebního období.
--  * zveřejní se jen profil firmy s IČO ověřeným v ARES, jejíž majitel není zablokovaný,
--  * obrázky jsou ve veřejném úložišti company-profiles/<id firmy>/(logo|g)-<náhodné>.(jpg|png|webp),
--    nahrávat a mazat smí jen majitel firmy, galerie nejvýš 12 fotek, 5 MB na soubor.

create table if not exists app.company_profiles (
  company_id uuid primary key references public.companies(id) on delete cascade,
  published boolean not null default false,
  about text check (about is null or length(about) <= 1500),
  show_phone boolean not null default true,
  show_email boolean not null default true,
  logo text check (logo is null or logo ~ '^[0-9a-f-]{36}/logo-[0-9a-z]{6,32}\.(jpg|png|webp)$'),
  published_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table app.company_profiles enable row level security;

create table if not exists app.profile_stats (
  company_id uuid not null references public.companies(id) on delete cascade,
  day date not null,
  views int not null default 0,
  web int not null default 0,
  phone int not null default 0,
  email int not null default 0,
  primary key (company_id, day)
);
alter table app.profile_stats enable row level security;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('company-profiles', 'company-profiles', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

/** Firma se zveřejněným profilem pro IČO (ověřené IČO, majitel nezablokovaný). */
create or replace function app.profile_company(p_ico text) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select c.id from public.companies c join app.company_profiles p on p.company_id = c.id
  where p_ico ~ '^\d{8}$' and c.ico = p_ico and p.published and c.ico_verified_at is not null
    and exists (select 1 from public.memberships m join auth.users u on u.id = m.user_id
                where m.company_id = c.id and m.role = 'owner' and coalesce(u.banned_until, '-infinity') <= now())
  order by p.published_at desc nulls last limit 1
$$;
revoke all on function app.profile_company(text) from public, anon, authenticated;

/** Fotky galerie firmy (názvy souborů) v pořadí nahrání. */
create or replace function app.profile_gallery(p_company uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(o.name order by o.created_at, o.name), '[]'::jsonb)
  from storage.objects o where o.bucket_id = 'company-profiles' and o.name like p_company::text || '/g-%'
$$;
revoke all on function app.profile_gallery(uuid) from public, anon, authenticated;

/** Údaje profilu (stejný tvar pro veřejnou stránku i náhled v aplikaci). */
create or replace function app.profile_json(p_company uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'ico', c.ico, 'name', c.name, 'ares_name', c.ares_name, 'city', c.city, 'web', c.web,
    'phone', case when coalesce(p.show_phone, true) then nullif(btrim(c.phone), '') end,
    'email', case when coalesce(p.show_email, true) then nullif(btrim(c.email), '') end,
    'about', p.about, 'logo', p.logo, 'gallery', app.profile_gallery(c.id),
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

/** Veřejný profil podle IČO (null = firma profil nezveřejnila). */
create or replace function public.company_public_profile(p_ico text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select app.profile_json(app.profile_company(p_ico)) where app.profile_company(p_ico) is not null
$$;
revoke all on function public.company_public_profile(text) from public;
grant execute on function public.company_public_profile(text) to anon, authenticated;

/** IČO všech zveřejněných profilů (sitemap, výpisy). */
create or replace function public.company_profile_list() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('ico', x.ico, 'name', x.name, 'city', x.city, 'updated_at', x.updated_at) order by x.name), '[]'::jsonb)
  from (select distinct on (c.ico) c.ico, c.name, c.city, p.updated_at
        from public.companies c join app.company_profiles p on p.company_id = c.id
        where p.published and app.profile_company(c.ico) = c.id) x
$$;
revoke all on function public.company_profile_list() from public;
grant execute on function public.company_profile_list() to anon, authenticated;

/** Zápis do statistik profilu: zobrazení stránky nebo kliknutí na web, telefon, e-mail. */
create or replace function public.profile_event(p_ico text, p_kind text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  co uuid := app.profile_company(p_ico);
  d date := (now() at time zone 'Europe/Prague')::date;
begin
  if co is null or p_kind not in ('view', 'web', 'phone', 'email') then return; end if;
  insert into app.profile_stats (company_id, day) values (co, d) on conflict do nothing;
  -- pojistka proti nafukování: nejvýš 5000 zápisů jednoho druhu za den
  update app.profile_stats set
    views = views + case when p_kind = 'view' and views < 5000 then 1 else 0 end,
    web = web + case when p_kind = 'web' and web < 5000 then 1 else 0 end,
    phone = phone + case when p_kind = 'phone' and phone < 5000 then 1 else 0 end,
    email = email + case when p_kind = 'email' and email < 5000 then 1 else 0 end
  where company_id = co and day = d;
end $$;
revoke all on function public.profile_event(text, text) from public;
grant execute on function public.profile_event(text, text) to anon, authenticated;

/** Profil vlastní firmy pro nastavení: obsah, stav zveřejnění, statistiky za 30 dní a celkem. */
create or replace function public.my_company_profile(p_company uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  p app.company_profiles%rowtype;
  d date := (now() at time zone 'Europe/Prague')::date;
begin
  if not app.is_member(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  select * into p from app.company_profiles where company_id = p_company;
  return app.profile_json(p_company) || jsonb_build_object(
    'published', coalesce(p.published, false), 'show_phone', coalesce(p.show_phone, true), 'show_email', coalesce(p.show_email, true),
    'live', app.profile_company((select ico from public.companies where id = p_company)) = p_company,
    'stats_30d', (select jsonb_build_object('views', coalesce(sum(views), 0), 'web', coalesce(sum(web), 0),
                    'phone', coalesce(sum(phone), 0), 'email', coalesce(sum(email), 0))
                  from app.profile_stats where company_id = p_company and day > d - 30),
    'stats_total', (select jsonb_build_object('views', coalesce(sum(views), 0), 'web', coalesce(sum(web), 0),
                    'phone', coalesce(sum(phone), 0), 'email', coalesce(sum(email), 0))
                  from app.profile_stats where company_id = p_company));
end $$;
revoke all on function public.my_company_profile(uuid) from public, anon;
grant execute on function public.my_company_profile(uuid) to authenticated;

/** Uložit profil (jen majitel; zdarma i bez předplatného). Vrací IČO pro obnovení stránky. */
create or replace function public.save_company_profile(p_company uuid, p_published boolean, p_about text, p_show_phone boolean, p_show_email boolean)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_about text := nullif(btrim(coalesce(p_about, '')), '');
begin
  if not app.is_owner(p_company) then raise exception 'profil upravuje jen majitel firmy' using errcode = '42501'; end if;
  if length(v_about) > 1500 then raise exception 'popis firmy je delší než 1500 znaků'; end if;
  insert into app.company_profiles (company_id, published, about, show_phone, show_email, published_at, updated_at)
  values (p_company, coalesce(p_published, false), v_about, coalesce(p_show_phone, true), coalesce(p_show_email, true),
          case when p_published then now() end, now())
  on conflict (company_id) do update set published = excluded.published, about = excluded.about,
    show_phone = excluded.show_phone, show_email = excluded.show_email,
    published_at = case when excluded.published and not app.company_profiles.published then now() else app.company_profiles.published_at end,
    updated_at = now();
  return (select ico from public.companies where id = p_company);
end $$;
revoke all on function public.save_company_profile(uuid, boolean, text, boolean, boolean) from public, anon;
grant execute on function public.save_company_profile(uuid, boolean, text, boolean, boolean) to authenticated;

/** Nastavit nebo odebrat logo profilu (soubor už je nahraný v úložišti). */
create or replace function public.set_company_profile_logo(p_company uuid, p_name text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.is_owner(p_company) then raise exception 'profil upravuje jen majitel firmy' using errcode = '42501'; end if;
  if p_name is not null and (split_part(p_name, '/', 1) <> p_company::text
     or not exists (select 1 from storage.objects where bucket_id = 'company-profiles' and name = p_name)) then
    raise exception 'logo není nahrané';
  end if;
  insert into app.company_profiles (company_id, logo) values (p_company, p_name)
  on conflict (company_id) do update set logo = excluded.logo, updated_at = now();
  return (select ico from public.companies where id = p_company);
end $$;
revoke all on function public.set_company_profile_logo(uuid, text) from public, anon;
grant execute on function public.set_company_profile_logo(uuid, text) to authenticated;

/** Smí se obrázek nahrát? Jen majitel do složky své firmy; galerie nejvýš 12 fotek, loga nejvýš 2 (výměna). */
create or replace function public.company_profile_upload_ok(p_name text) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_folder text := split_part(p_name, '/', 1);
begin
  if p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(logo|g)-[0-9a-z]{6,32}\.(jpg|png|webp)$' then return false; end if;
  if not app.is_owner(v_folder::uuid) then return false; end if;
  if p_name like v_folder || '/g-%'
     and (select count(*) from storage.objects where bucket_id = 'company-profiles' and name like v_folder || '/g-%') >= 12 then return false; end if;
  if p_name like v_folder || '/logo-%'
     and (select count(*) from storage.objects where bucket_id = 'company-profiles' and name like v_folder || '/logo-%') >= 2 then return false; end if;
  return true;
end $$;

/** Smazat obrázek smí majitel firmy. */
create or replace function public.company_profile_owner(p_name text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and app.is_owner(split_part(p_name, '/', 1)::uuid)
$$;
revoke all on function public.company_profile_upload_ok(text), public.company_profile_owner(text) from public, anon;
grant execute on function public.company_profile_upload_ok(text), public.company_profile_owner(text) to authenticated;

drop policy if exists company_profiles_insert on storage.objects;
create policy company_profiles_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'company-profiles' and public.company_profile_upload_ok(name));
drop policy if exists company_profiles_select on storage.objects;
create policy company_profiles_select on storage.objects for select to authenticated
  using (bucket_id = 'company-profiles' and public.company_profile_owner(name));
drop policy if exists company_profiles_delete on storage.objects;
create policy company_profiles_delete on storage.objects for delete to authenticated
  using (bucket_id = 'company-profiles' and public.company_profile_owner(name));
