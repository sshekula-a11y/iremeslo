-- iŘemeslo – čitelné adresy poptávek pro vyhledávače:
--   /poptavky/poptavam-nahozeni-omitky-nymburk-60fefcc9  (název + obec bez diakritiky + 8 znaků z ID)
-- Adresa vznikne při zadání a už se nemění (odkazy z e-mailů a vyhledávačů zůstanou platné).
-- Staré adresy s celým ID dál fungují – web je trvale přesměruje na novou.
-- Zpětně kompatibilní: nový sloupec, nová funkce, inquiry_public vrací navíc „slug“.

/** Text → kousek adresy: malá písmena bez diakritiky, slova spojená pomlčkou, nejvýš `max` znaků (celá slova). */
create or replace function app.slugify(t text, max int default 70) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case
    when length(s) <= max then s
    -- delší text zkrátit na celá slova (když by nezbylo nic, tvrdě na max znaků)
    else coalesce(nullif(regexp_replace(substring(s from 1 for max + 1), '-[^-]*$', ''), ''), substring(s from 1 for max))
  end
  from (
    select trim(both '-' from regexp_replace(
      translate(lower(coalesce(t, '')),
        'áäčďéěëíľĺňóôöřŕšťúůüýžàâæçèêîïœùûÿ',
        'aacdeeeillnooorrstuuuyzaaaceeiioeuuy'),
      '[^a-z0-9]+', '-', 'g')) as s
  ) x
$$;

alter table app.inquiries add column if not exists slug text;

create or replace function app.inquiry_set_slug() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.slug is null then
    new.slug := concat_ws('-', nullif(app.slugify(new.title || ' ' || coalesce(new.city, ''), 70), ''), left(replace(new.id::text, '-', ''), 8));
  end if;
  return new;
end $$;
drop trigger if exists inquiries_slug on app.inquiries;
create trigger inquiries_slug before insert on app.inquiries for each row execute function app.inquiry_set_slug();

-- Doplnění u stávajících poptávek
update app.inquiries set slug = concat_ws('-', nullif(app.slugify(title || ' ' || coalesce(city, ''), 70), ''), left(replace(id::text, '-', ''), 8))
where slug is null;
-- Při (velmi nepravděpodobné) shodě prvních 8 znaků ID dostane mladší poptávka delší kód
update app.inquiries i set slug = concat_ws('-', nullif(app.slugify(title || ' ' || coalesce(city, ''), 70), ''), left(replace(id::text, '-', ''), 16))
where exists (select 1 from app.inquiries j where j.slug = i.slug and j.created_at < i.created_at);

alter table app.inquiries alter column slug set not null;
create unique index if not exists inquiries_slug_key on app.inquiries (slug);

/** Stejná veřejná data jako dosud + slug. */
create or replace function app.inquiry_public(i app.inquiries) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', i.id, 'slug', i.slug, 'created_at', coalesce(i.confirmed_at, i.created_at), 'status',
    case when i.status = 'open' and i.expires_at < now() then 'expired' else i.status end,
    'category', i.category, 'title', i.title, 'quantity', i.quantity, 'unit', i.unit,
    'description', i.description, 'city', i.city, 'zip', i.zip, 'region', i.region,
    'term', i.term, 'term_from', i.term_from, 'term_date', i.term_date,
    'expires_at', i.expires_at, 'is_demo', i.is_demo,
    -- fotky jen u nepotvrzené a aktivní poptávky (po uzavření je úklid smaže)
    'photos', case when i.photos_folder is not null and i.status in ('pending', 'open') then app.inquiry_photos(i.photos_folder) else '[]'::jsonb end,
    'views', (select count(*) from app.inquiry_contact_views v where v.inquiry_id = i.id)
  )
$$;
revoke all on function app.inquiry_public(app.inquiries) from public, anon, authenticated;

/** Poptávka podle čitelné adresy – stejná pravidla viditelnosti jako get_inquiry(id). */
create or replace function public.get_inquiry_by_slug(p_slug text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select public.get_inquiry(i.id) from app.inquiries i where i.slug = lower(p_slug) and p_slug ~ '^[a-z0-9-]{1,100}$'
$$;
revoke all on function public.get_inquiry_by_slug(text), app.slugify(text, int), app.inquiry_set_slug() from public;
grant execute on function public.get_inquiry_by_slug(text) to anon, authenticated;
