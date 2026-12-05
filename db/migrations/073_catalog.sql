-- iŘemeslo – katalog oborů a služeb (technické zadání „Poptávkový portál – katalog oborů“).
--
-- Strom libovolné hloubky (obor → kategorie → podkategorie → služba → …), synonyma a klíčová slova
-- pro vyhledávání s tolerancí překlepů, dynamická pole poptávkového formuláře, specializace dodavatelů
-- s kraji, zařazení poptávek do kategorií (zákazník / automaticky / administrátor) a audit párování.
--
-- Navazuje na dosavadní model: pevné kategorie poptávek (inquiries.category) zůstávají kvůli starším
-- stránkám a filtrům – odvodí se z katalogu (legacy_category nejbližšího předka). Profese (/remeslnici)
-- zůstávají jako texty stránek; jejich výběr firmami se převede na specializace (provider_categories).
-- Katalog mění jen provozovatel (app.is_platform_admin); každá změna jde do auditu.

create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

/** Text bez diakritiky a malými písmeny (pro hledání). unaccent se slovníkem je immutable. */
create or replace function app.norm(t text) returns text
language sql immutable parallel safe set search_path = extensions, pg_temp as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, '')))
$$;


-- ---------------------------------------------------------------------------
-- Strom kategorií
-- ---------------------------------------------------------------------------

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories(id) on delete restrict,
  name varchar(150) not null check (length(btrim(name)) between 2 and 150),
  slug varchar(180) not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  description text check (length(description) <= 5000),
  level int not null default 1,
  type varchar(20) not null default 'industry' check (type in ('industry', 'category', 'subcategory', 'service')),
  path text not null default '',
  icon varchar(100),
  image_url text check (image_url is null or image_url ~ '^https://'),
  sort_order int not null default 0,
  is_active boolean not null default true,
  is_featured boolean not null default false,
  seo_title varchar(255),
  seo_description text check (length(seo_description) <= 500),
  -- vazba na dosavadní pevné kategorie poptávek (dědí se z nejbližšího předka)
  legacy_category text check (legacy_category in ('malovani', 'fasady', 'cisteni', 'renovace', 'strechy', 'podlahy', 'obklady',
    'zednicke', 'instalace', 'elektro', 'tesarske', 'zahrada', 'uklid', 'auto', 'jine')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists categories_parent_slug on public.categories (coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), slug);
create unique index if not exists categories_path on public.categories (path);
create index if not exists categories_parent on public.categories (parent_id, sort_order);
create index if not exists categories_active on public.categories (is_active);
create index if not exists categories_name_trgm on public.categories using gin (app.norm(name) extensions.gin_trgm_ops);

create table if not exists public.category_synonyms (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  synonym varchar(180) not null check (length(btrim(synonym)) between 2 and 180),
  unique (category_id, synonym)
);
create index if not exists category_synonyms_trgm on public.category_synonyms using gin (app.norm(synonym) extensions.gin_trgm_ops);

create table if not exists public.category_keywords (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  keyword varchar(120) not null check (length(btrim(keyword)) between 2 and 120),
  unique (category_id, keyword)
);
create index if not exists category_keywords_trgm on public.category_keywords using gin (app.norm(keyword) extensions.gin_trgm_ops);

/**
 * Pole poptávkového formuláře služby. Formulář služby = pole jejích předků (obecná) + vlastní (konkrétní).
 * options: ["DSG","CVT",…]; validation: {"min":0,"max":100000,"maxLength":200,"pattern":"…"};
 * show_if: {"key":"pojizdne","equals":["Ne"]} – pole se ukáže (a je povinné) jen při dané odpovědi;
 * repeatable: odpověď je seznam (např. víc místností), nejvýš 20 položek.
 * Typ file = fotky/dokumenty poptávky (nahrávají se do úložiště poptávky).
 */
create table if not exists public.category_form_fields (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  key varchar(40) not null check (key ~ '^[a-z][a-z0-9_]{0,39}$'),
  label varchar(150) not null check (length(btrim(label)) between 2 and 150),
  type varchar(20) not null check (type in ('text', 'number', 'select', 'multiselect', 'date', 'textarea', 'file')),
  placeholder varchar(150),
  help text check (length(help) <= 500),
  required boolean not null default false,
  sort_order int not null default 0,
  options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  validation jsonb not null default '{}'::jsonb check (jsonb_typeof(validation) = 'object'),
  show_if jsonb check (show_if is null or (jsonb_typeof(show_if) = 'object' and show_if ? 'key' and jsonb_typeof(show_if -> 'equals') = 'array')),
  repeatable boolean not null default false,
  is_active boolean not null default true,
  unique (category_id, key),
  check (type not in ('select', 'multiselect') or jsonb_array_length(options) between 1 and 50)
);

/** Přesměrování starých adres po změně slugu nebo přesunu (301). */
create table if not exists public.category_redirects (
  old_path text primary key,
  category_id uuid not null references public.categories(id) on delete cascade,
  created_at timestamptz not null default now()
);

/** Příprava na jazykové mutace. */
create table if not exists public.category_translations (
  category_id uuid not null references public.categories(id) on delete cascade,
  lang varchar(5) not null check (lang ~ '^[a-z]{2}(-[A-Z]{2})?$' and lang <> 'cs'),
  name varchar(150) not null,
  description text,
  seo_title varchar(255),
  seo_description text,
  primary key (category_id, lang)
);

/** Dosavadní profese (/remeslnici) ↔ kategorie katalogu (převod výběru firem a odkazy na stránky profesí). */
create table if not exists public.category_professions (
  category_id uuid not null references public.categories(id) on delete cascade,
  profession_slug text not null references public.professions(slug) on delete cascade on update cascade,
  primary key (category_id, profession_slug)
);

/** Specializace dodavatele; regions = obsluhované kraje (prázdné = podle nastavení upozornění, tj. i celá ČR). */
create table if not exists public.provider_categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  regions text[] not null default '{}' check (regions <@ array['praha', 'stredocesky', 'jihocesky', 'plzensky', 'karlovarsky',
    'ustecky', 'liberecky', 'kralovehradecky', 'pardubicky', 'vysocina', 'jihomoravsky', 'olomoucky', 'zlinsky', 'moravskoslezsky']),
  created_at timestamptz not null default now(),
  unique (company_id, category_id)
);
create index if not exists provider_categories_category on public.provider_categories (category_id);

/** Zařazení poptávky (jedna primární + nejvýš 3 další). source: customer / auto / admin. */
create table if not exists app.inquiry_categories (
  inquiry_id uuid not null references app.inquiries(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete restrict,
  is_primary boolean not null default false,
  source text not null default 'customer' check (source in ('customer', 'auto', 'admin')),
  confidence numeric(4, 3) check (confidence between 0 and 1),
  assigned_by uuid references auth.users(id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (inquiry_id, category_id)
);
create unique index if not exists inquiry_categories_primary on app.inquiry_categories (inquiry_id) where is_primary;
create index if not exists inquiry_categories_category on app.inquiry_categories (category_id);

alter table app.inquiries add column if not exists category_id uuid references public.categories(id) on delete restrict;
alter table app.inquiries add column if not exists form_answers jsonb not null default '{}'::jsonb;
alter table app.inquiries add column if not exists classification jsonb;

/** Proč byl dodavatel osloven (audit párování). */
create table if not exists app.inquiry_matches (
  inquiry_id uuid not null references app.inquiries(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  reason text not null check (reason in ('specialista', 'nadrazeny_obor', 'profese', 'prumysl')),
  region text,
  created_at timestamptz not null default now(),
  primary key (inquiry_id, company_id)
);

/** Audit změn katalogu. */
create table if not exists app.catalog_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid,
  table_name text not null,
  action text not null,
  row_id uuid,
  before jsonb,
  after jsonb
);
create index if not exists catalog_audit_at on app.catalog_audit (at desc);

-- ---------------------------------------------------------------------------
-- Údržba stromu: úroveň, typ, cesta, kontrola cyklů, přesměrování
-- ---------------------------------------------------------------------------

create or replace function app.categories_before() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  p public.categories%rowtype;
begin
  new.name := btrim(new.name);
  if new.slug is null or new.slug = '' then new.slug := app.slugify(new.name, 80); end if;
  if new.parent_id is not null then
    if tg_op = 'UPDATE' and new.parent_id = new.id then
      raise exception 'kategorie nemůže být sama sobě nadřazená' using errcode = '22023';
    end if;
    if tg_op = 'UPDATE' and exists (
      with recursive up as (
        select c.id, c.parent_id from public.categories c where c.id = new.parent_id
        union all
        select c.id, c.parent_id from public.categories c join up on c.id = up.parent_id
      ) select 1 from up where up.id = new.id) then
      raise exception 'kategorii nejde přesunout pod vlastní podkategorii (cyklus)' using errcode = '22023';
    end if;
    select * into p from public.categories where id = new.parent_id;
    if not found then raise exception 'nadřazená kategorie neexistuje' using errcode = '23503'; end if;
    new.level := p.level + 1;
    new.path := p.path || '/' || new.slug;
  else
    new.level := 1;
    new.path := new.slug;
  end if;
  if new.level > 8 then raise exception 'katalog dovoluje nejvýše 8 úrovní' using errcode = '22023'; end if;
  new.type := case new.level when 1 then 'industry' when 2 then 'category' when 3 then 'subcategory' else 'service' end;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists categories_before on public.categories;
create trigger categories_before before insert or update on public.categories
  for each row execute function app.categories_before();

create or replace function app.categories_after() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.path is distinct from old.path then
    -- stará adresa přesměruje na kategorii; nová adresa nesmí zůstat přesměrovaná jinam
    delete from public.category_redirects where old_path = new.path;
    insert into public.category_redirects (old_path, category_id) values (old.path, new.id)
      on conflict (old_path) do update set category_id = excluded.category_id, created_at = now();
    -- podstrom: přepočítat cesty dětí (rekurzivně přes tentýž trigger)
    update public.categories set path = path where parent_id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists categories_after on public.categories;
create trigger categories_after after update on public.categories
  for each row execute function app.categories_after();

/** Bezpečné mazání: jen bez podkategorií, dodavatelů a poptávek – jinak deaktivovat. */
create or replace function app.categories_before_delete() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from public.categories where parent_id = old.id) then
    raise exception 'kategorie má podkategorie – nejdřív je přesuňte nebo smažte, případně ji jen deaktivujte' using errcode = '23503';
  end if;
  if exists (select 1 from public.provider_categories where category_id = old.id) then
    raise exception 'kategorii mají vybranou dodavatelé – deaktivujte ji místo smazání' using errcode = '23503';
  end if;
  if exists (select 1 from app.inquiry_categories where category_id = old.id)
     or exists (select 1 from app.inquiries where category_id = old.id) then
    raise exception 'ke kategorii patří poptávky – deaktivujte ji místo smazání' using errcode = '23503';
  end if;
  return old;
end $$;
drop trigger if exists categories_before_delete on public.categories;
create trigger categories_before_delete before delete on public.categories
  for each row execute function app.categories_before_delete();

/** Audit všech změn katalogu (kdo, co, před/po). */
create or replace function app.catalog_audit_trigger() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  rid uuid;
begin
  -- kaskádní přepočet cest podstromu (update bez změny dat) do auditu nepíšeme
  if tg_op = 'UPDATE' and to_jsonb(new) - 'updated_at' - 'path' - 'level' - 'type' = to_jsonb(old) - 'updated_at' - 'path' - 'level' - 'type' then
    return null;
  end if;
  rid := coalesce((to_jsonb(new) ->> 'id'), (to_jsonb(old) ->> 'id'), (to_jsonb(new) ->> 'category_id'), (to_jsonb(old) ->> 'category_id'))::uuid;
  insert into app.catalog_audit (user_id, table_name, action, row_id, before, after)
  values (auth.uid(), tg_table_name, lower(tg_op), rid,
          case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;
do $$
declare t text;
begin
  foreach t in array array['categories', 'category_synonyms', 'category_keywords', 'category_form_fields', 'category_translations', 'category_professions'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function app.catalog_audit_trigger()', t || '_audit', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Oprávnění (RLS): veřejně jen aktivní; měnit smí jen provozovatel
-- ---------------------------------------------------------------------------

/** Pro pravidla RLS katalogu (anonym nemá přístup ke schématu app). */
create or replace function public.catalog_is_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(app.is_platform_admin(), false)
$$;
revoke all on function public.catalog_is_admin() from public;
grant execute on function public.catalog_is_admin() to anon, authenticated;

alter table public.categories enable row level security;
alter table public.category_synonyms enable row level security;
alter table public.category_keywords enable row level security;
alter table public.category_form_fields enable row level security;
alter table public.category_redirects enable row level security;
alter table public.category_translations enable row level security;
alter table public.category_professions enable row level security;
alter table public.provider_categories enable row level security;
alter table app.inquiry_categories enable row level security;
alter table app.inquiry_matches enable row level security;
alter table app.catalog_audit enable row level security;

drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories for select using (is_active or public.catalog_is_admin());
drop policy if exists categories_admin on public.categories;
create policy categories_admin on public.categories for all to authenticated using (public.catalog_is_admin()) with check (public.catalog_is_admin());

do $$
declare t text;
begin
  foreach t in array array['category_synonyms', 'category_keywords', 'category_form_fields', 'category_translations', 'category_professions', 'category_redirects'] loop
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select using (exists (select 1 from public.categories c where c.id = category_id and (c.is_active or public.catalog_is_admin())))', t || '_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.catalog_is_admin()) with check (public.catalog_is_admin())', t || '_admin', t);
  end loop;
end $$;

grant select on public.categories, public.category_synonyms, public.category_keywords, public.category_form_fields,
  public.category_redirects, public.category_translations, public.category_professions to anon, authenticated;
grant insert, update, delete on public.categories, public.category_synonyms, public.category_keywords, public.category_form_fields,
  public.category_redirects, public.category_translations, public.category_professions to authenticated;

drop policy if exists provider_categories_read on public.provider_categories;
create policy provider_categories_read on public.provider_categories for select using (app.is_member(company_id) or public.catalog_is_admin());
grant select on public.provider_categories to authenticated;
-- zápis jen funkcí set_provider_categories (limit, kontrola kategorií)

-- ---------------------------------------------------------------------------
-- Pomocné funkce
-- ---------------------------------------------------------------------------

/** Kategorie a všichni předci (od kořene). */
create or replace function app.category_ancestors(p_id uuid) returns table (id uuid, depth int)
language sql stable set search_path = public, pg_temp as $$
  with recursive up as (
    select c.id, c.parent_id, 0 as d from public.categories c where c.id = p_id
    union all
    select c.id, c.parent_id, up.d + 1 from public.categories c join up on c.id = up.parent_id
  ) select up.id, up.d from up
$$;

/** Je kategorie veřejně vidět (ona i všichni předci aktivní)? */
create or replace function app.category_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p_id is not null and not exists (
    select 1 from app.category_ancestors(p_id) a join public.categories c on c.id = a.id where not c.is_active)
    and exists (select 1 from public.categories where id = p_id)
$$;

/** Dosavadní pevná kategorie poptávky pro kategorii katalogu (nejbližší předek s legacy_category, jinak „jine“). */
create or replace function app.category_legacy(p_id uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select c.legacy_category from app.category_ancestors(p_id) a join public.categories c on c.id = a.id
                   where c.legacy_category is not null order by a.depth limit 1), 'jine')
$$;

/** Drobečková navigace jako text: „Auto-moto › Autoservisy › …“. */
create or replace function app.category_breadcrumb(p_id uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select string_agg(c.name, ' › ' order by a.depth desc) from app.category_ancestors(p_id) a join public.categories c on c.id = a.id
$$;

-- ---------------------------------------------------------------------------
-- Vyhledávání, našeptávání a automatické rozpoznání oboru
-- ---------------------------------------------------------------------------

/**
 * Hledá v názvech, synonymech a klíčových slovech (bez diakritiky, s tolerancí překlepů – trigramy).
 * Vrací i konkrétní služby; mírně zvýhodní konkrétnější (hlubší) kategorie.
 */
create or replace function public.search_categories(q text, lim int default 10)
returns table (id uuid, name text, path text, breadcrumb text, level int, type text, score real, matched text)
language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
declare
  nq text := btrim(app.norm(q));
begin
  if length(nq) < 2 then return; end if;
  lim := least(greatest(coalesce(lim, 10), 1), 50);
  return query
  with terms as (
    select c.id, app.norm(c.name) as t, null::text as via, 1.0::real as w from public.categories c where c.is_active
    union all
    select s.category_id, app.norm(s.synonym), s.synonym, 0.97::real from public.category_synonyms s
    union all
    select k.category_id, app.norm(k.keyword), k.keyword, 0.9::real from public.category_keywords k
  ), scored as (
    select t.id, t.via,
           t.w * greatest(
             case when t.t = nq then 1.0
                  when t.t like nq || '%' then 0.95
                  when t.t like '% ' || nq || '%' or t.t like '%(' || nq || '%' then 0.9
                  when position(nq in t.t) > 0 then 0.8
                  else 0 end,
             extensions.word_similarity(nq, t.t) * 0.85,
             extensions.similarity(nq, t.t) * 0.85)::real as s
    from terms t
  ), best as (
    select distinct on (sc.id) sc.id, sc.s, sc.via from scored sc where sc.s >= 0.38 order by sc.id, sc.s desc
  )
  select c.id, c.name::text, c.path, app.category_breadcrumb(c.id), c.level, c.type::text,
         (b.s + least(c.level, 4) * 0.01)::real, b.via
  from best b join public.categories c on c.id = b.id
  where app.category_visible(c.id)
  order by b.s + least(c.level, 4) * 0.01 desc, c.level desc, c.name
  limit lim;
end $$;
revoke all on function public.search_categories(text, int) from public;
grant execute on function public.search_categories(text, int) to anon, authenticated;

/**
 * Automatické rozpoznání oboru z volného textu poptávky (bez AI): v textu se hledají názvy, synonyma
 * a klíčová slova (celá slova, bez diakritiky). Skóre = délka nejdelší shody + bonus za konkrétnost;
 * jistota = odstup od druhého nejlepšího. Při jistotě pod 0,6 má zákazník/administrátor návrh potvrdit.
 */
create or replace function public.classify_text(t text, lim int default 3) returns jsonb
language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
declare
  nt text := ' ' || regexp_replace(app.norm(left(coalesce(t, ''), 4000)), '[^a-z0-9]+', ' ', 'g') || ' ';
  res jsonb;
begin
  if length(btrim(nt)) < 3 then return '[]'::jsonb; end if;
  with terms as (
    select c.id, regexp_replace(app.norm(c.name), '[^a-z0-9]+', ' ', 'g') as term from public.categories c where c.is_active
    union all select s.category_id, regexp_replace(app.norm(s.synonym), '[^a-z0-9]+', ' ', 'g') from public.category_synonyms s
    union all select k.category_id, regexp_replace(app.norm(k.keyword), '[^a-z0-9]+', ' ', 'g') from public.category_keywords k
  ), hits as (
    select tm.id, max(length(btrim(tm.term))) as len, count(*) as n
    from terms tm
    where length(btrim(tm.term)) >= 3 and position(' ' || btrim(tm.term) || ' ' in nt) > 0
    group by tm.id
  ), ranked as (
    select h.id, (h.len + 2 * least(c.level, 4) + (h.n - 1) * 3)::numeric as score, c.name, c.path
    from hits h join public.categories c on c.id = h.id
    where app.category_visible(c.id)
    order by 2 desc, c.level desc
    limit greatest(lim, 2)
  ), top as (
    select r.*, row_number() over (order by r.score desc) as rn, max(r.score) over () as best,
           coalesce((select r2.score from ranked r2 order by r2.score desc offset 1 limit 1), 0) as second
    from ranked r
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', top.id, 'name', top.name, 'path', top.path,
           'breadcrumb', app.category_breadcrumb(top.id), 'score', top.score,
           'confidence', round(least(1, case when top.rn = 1 then 0.35 + 0.65 * (top.best - top.second) / nullif(top.best, 0)
                                              else 0.35 * top.score / nullif(top.best, 0) end), 3))
         order by top.rn), '[]'::jsonb)
  into res from top where top.rn <= lim;
  return res;
end $$;
revoke all on function public.classify_text(text, int) from public;
grant execute on function public.classify_text(text, int) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Veřejné čtení katalogu
-- ---------------------------------------------------------------------------

/** Celý veřejný strom (ploše; strom si složí klient podle parent_id). */
create or replace function public.catalog_tree() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with recursive vis as (
    select c.* from public.categories c where c.parent_id is null and c.is_active
    union all
    select c.* from public.categories c join vis on c.parent_id = vis.id where c.is_active
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'parent_id', v.parent_id, 'name', v.name, 'slug', v.slug, 'path', v.path,
           'level', v.level, 'type', v.type, 'icon', v.icon, 'featured', v.is_featured, 'sort', v.sort_order)
         order by v.level, v.sort_order, v.name), '[]'::jsonb)
  from vis v
$$;
revoke all on function public.catalog_tree() from public;
grant execute on function public.catalog_tree() to anon, authenticated;

/** Formulář služby: pole předků (obecná) a pak vlastní; pole se stejným klíčem přebije konkrétnější kategorie. */
create or replace function public.category_form(p_category uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(x.f order by x.depth desc, x.sort_order, x.label), '[]'::jsonb) from (
    select distinct on (f.key) f.key, f.sort_order, f.label, a.depth,
           jsonb_build_object('key', f.key, 'label', f.label, 'type', f.type, 'placeholder', f.placeholder, 'help', f.help,
             'required', f.required, 'options', f.options, 'validation', f.validation, 'show_if', f.show_if, 'repeatable', f.repeatable) as f
    from app.category_ancestors(p_category) a
    join public.category_form_fields f on f.category_id = a.id and f.is_active
    where app.category_visible(p_category)
    order by f.key, a.depth
  ) x
$$;
revoke all on function public.category_form(uuid) from public;
grant execute on function public.category_form(uuid) to anon, authenticated;

/** Detail podle cesty: kategorie, drobečky, děti, synonyma; u staré cesty odkaz na novou (301). */
create or replace function public.catalog_node(p_path text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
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
    'professions', (select coalesce(jsonb_agg(jsonb_build_object('slug', p.slug, 'name', p.name)), '[]'::jsonb)
                    from public.category_professions cp join public.professions p on p.slug = cp.profession_slug and p.published
                    where cp.category_id = c.id),
    'providers', (select count(distinct pc.company_id) from public.provider_categories pc
                  where pc.category_id in (select d.id from public.categories d where d.path = c.path or d.path like c.path || '/%')),
    'open_inquiries', (select count(distinct i.id) from app.inquiry_categories ic join app.inquiries i on i.id = ic.inquiry_id
                       join public.categories d on d.id = ic.category_id
                       where (d.path = c.path or d.path like c.path || '/%') and i.status = 'open' and not i.is_demo and i.expires_at >= now())
  );
end $$;
revoke all on function public.catalog_node(text) from public;
grant execute on function public.catalog_node(text) to anon, authenticated;

/**
 * Stránky katalogu do mapy webu: jen viditelné a „ne tenké“ (stejné pravidlo jako indexable() v apps/web/src/lib/catalog/server.ts:
 * popis aspoň 150 znaků, nebo aspoň 3 podkategorie, nebo dodavatel či otevřená poptávka v podstromu).
 */
create or replace function public.catalog_sitemap() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with recursive vis as (
    select c.* from public.categories c where c.parent_id is null and c.is_active
    union all
    select c.* from public.categories c join vis on c.parent_id = vis.id where c.is_active
  )
  select coalesce(jsonb_agg(jsonb_build_object('path', v.path, 'updated_at', v.updated_at, 'level', v.level) order by v.path), '[]'::jsonb)
  from vis v
  where length(coalesce(v.description, '')) >= 150
     or (select count(*) from public.categories y where y.parent_id = v.id and y.is_active) >= 3
     or exists (select 1 from public.provider_categories pc join public.categories d on d.id = pc.category_id
                where d.path = v.path or d.path like v.path || '/%')
     or exists (select 1 from app.inquiry_categories ic join app.inquiries i on i.id = ic.inquiry_id join public.categories d on d.id = ic.category_id
                where (d.path = v.path or d.path like v.path || '/%') and i.status = 'open' and not i.is_demo and i.expires_at >= now())
$$;
revoke all on function public.catalog_sitemap() from public;
grant execute on function public.catalog_sitemap() to anon, authenticated;

/** Otevřené skutečné poptávky v kategorii a jejích podkategoriích (karty na stránce /obory/…). */
create or replace function public.catalog_inquiries(p_path text, p_limit int default 6) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(app.inquiry_public(x) order by x.created_at desc), '[]'::jsonb) from (
    select i.* from app.inquiries i
    where i.status = 'open' and not i.is_demo and i.expires_at >= now()
      and exists (select 1 from app.inquiry_categories ic join public.categories d on d.id = ic.category_id
                  where ic.inquiry_id = i.id and (d.path = p_path or d.path like p_path || '/%'))
    order by i.created_at desc limit least(greatest(coalesce(p_limit, 6), 1), 24)
  ) x
$$;
revoke all on function public.catalog_inquiries(text, int) from public;
grant execute on function public.catalog_inquiries(text, int) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Odpovědi dynamického formuláře – kontrola na serveru
-- ---------------------------------------------------------------------------

create or replace function app.validate_form_answers(p_category uuid, p_answers jsonb, p_has_files boolean) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  f jsonb;
  v jsonb;
  item jsonb;
  items jsonb;
  out jsonb := '{}'::jsonb;
  shown boolean;
  dep jsonb;
  s text;
  n numeric;
begin
  p_answers := coalesce(p_answers, '{}'::jsonb);
  if jsonb_typeof(p_answers) <> 'object' then raise exception 'neplatné odpovědi formuláře' using errcode = '22023'; end if;
  if length(p_answers::text) > 20000 then raise exception 'odpovědi formuláře jsou příliš dlouhé' using errcode = '22023'; end if;
  for f in select * from jsonb_array_elements(public.category_form(p_category)) loop
    -- podmíněné pole: ukáže se jen při dané odpovědi na jiné pole
    shown := true;
    if f -> 'show_if' is not null and jsonb_typeof(f -> 'show_if') = 'object' then
      dep := p_answers -> (f -> 'show_if' ->> 'key');
      shown := dep is not null and (
        (jsonb_typeof(dep) = 'string' and (f -> 'show_if' -> 'equals') ? (dep #>> '{}'))
        or (jsonb_typeof(dep) = 'array' and exists (select 1 from jsonb_array_elements_text(dep) e where (f -> 'show_if' -> 'equals') ? e)));
    end if;
    if not shown then continue; end if;
    if f ->> 'type' = 'file' then
      if (f ->> 'required')::boolean and not p_has_files then
        raise exception 'přiložte: %', f ->> 'label' using errcode = '22023';
      end if;
      continue;
    end if;
    v := p_answers -> (f ->> 'key');
    if v is null or v = 'null'::jsonb or v = '""'::jsonb or v = '[]'::jsonb then
      if (f ->> 'required')::boolean then raise exception 'vyplňte: %', f ->> 'label' using errcode = '22023'; end if;
      continue;
    end if;
    if (f ->> 'repeatable')::boolean then
      if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 20 then
        raise exception 'neplatná hodnota: %', f ->> 'label' using errcode = '22023';
      end if;
      items := v;
    else
      items := jsonb_build_array(v);
    end if;
    for item in select * from jsonb_array_elements(items) loop
      case f ->> 'type'
        when 'number' then
          begin
            n := replace(regexp_replace(item #>> '{}', '\s', '', 'g'), ',', '.')::numeric;
          exception when others then
            raise exception 'zadejte číslo: %', f ->> 'label' using errcode = '22023';
          end;
          if (f -> 'validation' ->> 'min') is not null and n < (f -> 'validation' ->> 'min')::numeric
             or (f -> 'validation' ->> 'max') is not null and n > (f -> 'validation' ->> 'max')::numeric then
            raise exception 'hodnota mimo povolený rozsah: %', f ->> 'label' using errcode = '22023';
          end if;
        when 'select' then
          if jsonb_typeof(item) <> 'string' or not ((f -> 'options') ? (item #>> '{}')) then
            raise exception 'vyberte z nabídky: %', f ->> 'label' using errcode = '22023';
          end if;
        when 'multiselect' then
          if jsonb_typeof(item) <> 'array' or exists (select 1 from jsonb_array_elements(item) e
                                                      where jsonb_typeof(e) <> 'string' or not ((f -> 'options') ? (e #>> '{}'))) then
            raise exception 'vyberte z nabídky: %', f ->> 'label' using errcode = '22023';
          end if;
        when 'date' then
          if (item #>> '{}') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'zadejte datum: %', f ->> 'label' using errcode = '22023'; end if;
          perform (item #>> '{}')::date;
        else
          s := item #>> '{}';
          if jsonb_typeof(item) <> 'string' or length(s) > coalesce((f -> 'validation' ->> 'maxLength')::int, case f ->> 'type' when 'textarea' then 2000 else 200 end) then
            raise exception 'příliš dlouhý text: %', f ->> 'label' using errcode = '22023';
          end if;
          if (f -> 'validation' ->> 'pattern') is not null and s !~ (f -> 'validation' ->> 'pattern') then
            raise exception 'neplatný tvar: %', f ->> 'label' using errcode = '22023';
          end if;
      end case;
    end loop;
    out := out || jsonb_build_object(f ->> 'key', v);
  end loop;
  return out;  -- jen známá a viditelná pole (nic navíc se neuloží)
end $$;
revoke all on function app.validate_form_answers(uuid, jsonb, boolean) from public;

/** Odpovědi formuláře k zobrazení (popisek + hodnota), pořadí podle formuláře. */
create or replace function app.inquiry_answers_view(p_category uuid, p_answers jsonb) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('label', f ->> 'label', 'value', p_answers -> (f ->> 'key'))), '[]'::jsonb)
  from jsonb_array_elements(case when p_category is null then '[]'::jsonb else public.category_form(p_category) end) f
  where p_answers ? (f ->> 'key')
$$;

/** Služba z katalogu a odpovědi formuláře u zveřejněné poptávky (detail poptávky; jen otevřené a uzavřené). */
create or replace function public.inquiry_catalog_info(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'services', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'path', c.path, 'breadcrumb', app.category_breadcrumb(c.id), 'primary', ic.is_primary)
                          order by ic.is_primary desc, c.path)
                        from app.inquiry_categories ic join public.categories c on c.id = ic.category_id
                        where ic.inquiry_id = i.id and app.category_visible(c.id)), '[]'::jsonb),
    'answers', app.inquiry_answers_view(i.category_id, coalesce(i.form_answers, '{}'::jsonb)))
  from app.inquiries i where i.id = p_id and i.status in ('open', 'closed')
$$;
revoke all on function public.inquiry_catalog_info(uuid) from public;
grant execute on function public.inquiry_catalog_info(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Specializace dodavatelů
-- ---------------------------------------------------------------------------

/** Nastaví specializace firmy (nahradí dosavadní). p_items: [{"category_id": "…", "regions": ["praha"]}], nejvýš 30. */
create or replace function public.set_provider_categories(p_company uuid, p_items jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  it jsonb;
  cid uuid;
  regs text[];
begin
  if not app.can_write(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then raise exception 'neplatné specializace' using errcode = '22023'; end if;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 30 then raise exception 'vyberte nejvýše 30 specializací' using errcode = '22023'; end if;
  delete from public.provider_categories where company_id = p_company;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    cid := (it ->> 'category_id')::uuid;
    if not app.category_visible(cid) then raise exception 'neznámá nebo neaktivní kategorie' using errcode = '22023'; end if;
    select coalesce(array_agg(distinct r), '{}') into regs from jsonb_array_elements_text(coalesce(it -> 'regions', '[]'::jsonb)) r;
    insert into public.provider_categories (company_id, category_id, regions) values (p_company, cid, regs)
      on conflict (company_id, category_id) do update set regions = excluded.regions;
  end loop;
end $$;
revoke all on function public.set_provider_categories(uuid, jsonb) from public, anon;
grant execute on function public.set_provider_categories(uuid, jsonb) to authenticated;

create or replace function public.provider_categories_list(p_company uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when app.is_member(p_company) then coalesce(jsonb_agg(jsonb_build_object('category_id', c.id, 'name', c.name, 'path', c.path,
           'breadcrumb', app.category_breadcrumb(c.id), 'regions', to_jsonb(pc.regions), 'active', app.category_visible(c.id),
           'legacy', app.category_legacy(c.id))
         order by c.path), '[]'::jsonb) end
  from public.provider_categories pc join public.categories c on c.id = pc.category_id
  where pc.company_id = p_company
$$;
revoke all on function public.provider_categories_list(uuid) from public, anon;
grant execute on function public.provider_categories_list(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Párování: kteří dodavatelé dostanou poptávku a proč
-- ---------------------------------------------------------------------------

/**
 * Dodavatelé pro poptávku. Specialista = má vybranou kategorii poptávky, konkrétnější (podkategorii/službu) nebo
 * nadřazenou kategorii pod úrovní hlavního oboru. Kdo má jen celý hlavní obor (např. „Auto-moto“ u poptávky „Oprava DSG“),
 * dostane poptávku jen tehdy, když v kraji poptávky není žádný specialista. Autoservis bez specializace na převodovky
 * tak poptávku na DSG nedostane (převodovky jsou v katalogu samostatná kategorie).
 * Kraj: kraje specializace, jinak kraje z nastavení upozornění, jinak celá ČR. Profese a průmysl (dřívější výběr) zůstávají.
 */
create or replace function app.inquiry_candidates(p_inquiry uuid)
returns table (company_id uuid, category_id uuid, reason text, label text)
language sql stable security definer set search_path = public, pg_temp as $$
  with inq as (
    select i.* from app.inquiries i where i.id = p_inquiry
  ), icats as (
    select ic.category_id, c.path from app.inquiry_categories ic join public.categories c on c.id = ic.category_id
    where ic.inquiry_id = p_inquiry
    union all
    -- poptávka bez zařazení v katalogu (starší formuláře): kategorie s odpovídající pevnou kategorií
    select c.id, c.path from inq join public.categories c on c.legacy_category = inq.category and c.is_active
    where inq.category <> 'jine' and not exists (select 1 from app.inquiry_categories x where x.inquiry_id = p_inquiry)
  ), anc as (
    select distinct a.id from icats, app.category_ancestors(icats.category_id) a where a.depth > 0
  ), pcs as (
    select pc.company_id, pc.category_id, c.path, c.name,
           -- specialista: stejná nebo konkrétnější kategorie, případně nadřazená kategorie pod úrovní hlavního oboru
           -- (např. „Střechy“ pokryje „Klempířské práce“); jen hlavní obor (např. celé „Auto-moto“) = záloha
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
  union all
  -- dřívější výběr profesí (firmy, které ještě nemají specializace z katalogu)
  select cp.company_id, null::uuid, 'profese', string_agg(p.name, ', ' order by p.name)
  from inq join public.professions p on p.category = inq.category
  join public.company_professions cp on cp.profession_slug = p.slug
  left join public.inquiry_alert_settings s on s.company_id = cp.company_id
  where not exists (select 1 from public.provider_categories x where x.company_id = cp.company_id)
    and (cardinality(coalesce(s.regions, '{}')) = 0 or inq.region is null or inq.region = any (s.regions))
  group by cp.company_id
  union all
  select ci.company_id, null::uuid, 'prumysl', d.name
  from inq join public.company_industries ci on ci.industry_slug = inq.industry
  join public.industries d on d.slug = ci.industry_slug
  left join public.inquiry_alert_settings s on s.company_id = ci.company_id
  where (cardinality(coalesce(s.regions, '{}')) = 0 or inq.region is null or inq.region = any (s.regions))
$$;
revoke all on function app.inquiry_candidates(uuid) from public;

-- ---------------------------------------------------------------------------
-- Zadání poptávky s katalogem (rozšiřuje submit_inquiry z migrace 062)
-- ---------------------------------------------------------------------------

create or replace function public.submit_inquiry(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_email text := lower(trim(coalesce(p ->> 'contact_email', '')));
  v_title text := trim(coalesce(p ->> 'title', ''));
  v_term text := coalesce(nullif(p ->> 'term', ''), 'flexible');
  v_term_date date := nullif(p ->> 'term_date', '')::date;
  v_term_from date := nullif(p ->> 'term_from', '')::date;
  v_phone text := nullif(regexp_replace(trim(coalesce(p ->> 'contact_phone', '')), '\s+', ' ', 'g'), '');
  v_zip text := nullif(trim(coalesce(p ->> 'zip', '')), '');
  v_region text := coalesce(nullif(p ->> 'region', ''), app.region_from_zip(nullif(trim(coalesce(p ->> 'zip', '')), '')));
  v_folder text := nullif(p ->> 'photos_folder', '');
  v_category text := p ->> 'category';
  v_category_id uuid;
  v_extra uuid[];
  v_answers jsonb := '{}'::jsonb;
  v_class jsonb;
  v_industry text;
  v_bkind text := coalesce(nullif(p ->> 'budget_kind', ''), 'range');
  v_bmin numeric;
  v_bmax numeric;
  v_src text := app.caller_ip_hash();
  token text := encode(gen_random_bytes(32), 'hex');
  new_id uuid;
  link text;
  sent boolean;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then
    raise exception 'neplatný e-mail' using errcode = '22023';
  end if;
  -- Služba z katalogu (nový formulář); pevná kategorie se z ní odvodí.
  if nullif(p ->> 'category_id', '') is not null then
    begin
      v_category_id := (p ->> 'category_id')::uuid;
    exception when others then
      raise exception 'vyberte službu z nabídky' using errcode = '22023';
    end;
    if not app.category_visible(v_category_id) then raise exception 'vyberte službu z nabídky' using errcode = '22023'; end if;
    v_category := app.category_legacy(v_category_id);
    select coalesce(array_agg(distinct x::uuid), '{}') into v_extra
      from jsonb_array_elements_text(coalesce(p -> 'extra_categories', '[]'::jsonb)) x where x ~ '^[0-9a-f-]{36}$';
    v_extra := array_remove(v_extra, v_category_id);
    if cardinality(v_extra) > 3 then raise exception 'vyberte nejvýše 3 další obory' using errcode = '22023'; end if;
    if exists (select 1 from unnest(v_extra) e where not app.category_visible(e)) then
      raise exception 'vyberte obory z nabídky' using errcode = '22023';
    end if;
    v_answers := app.validate_form_answers(v_category_id, p -> 'answers', v_folder is not null);
  end if;
  v_industry := case when v_category = 'prumysl' then nullif(p ->> 'industry', '') end;
  if v_category = 'prumysl' and (v_industry is null or not exists (select 1 from public.industries d where d.slug = v_industry and d.published)) then
    raise exception 'vyberte průmysl' using errcode = '22023';
  end if;
  begin
    v_bmin := nullif(replace(regexp_replace(coalesce(p ->> 'budget_min', ''), '\s', '', 'g'), ',', '.'), '')::numeric;
    v_bmax := nullif(replace(regexp_replace(coalesce(p ->> 'budget_max', ''), '\s', '', 'g'), ',', '.'), '')::numeric;
  exception when others then
    raise exception 'rozpočet zadejte jako částku v Kč' using errcode = '22023';
  end;
  if v_bkind = 'fixed' then v_bmin := coalesce(v_bmin, v_bmax); v_bmax := v_bmin; end if;
  if v_bkind not in ('range', 'fixed') or v_bmin is null or v_bmax is null then
    raise exception 'vyplňte orientační rozpočet' using errcode = '22023';
  elsif v_bmin < 100 or v_bmax > 1000000000 then
    raise exception 'rozpočet musí být mezi 100 Kč a 1 mld. Kč' using errcode = '22023';
  elsif v_bmax < v_bmin then
    raise exception 'rozpočet „do“ nesmí být nižší než „od“' using errcode = '22023';
  end if;
  if v_term = 'date' then
    if v_term_from is null and v_term_date is null then
      raise exception 'zadejte datum zahájení nebo dokončení' using errcode = '22023';
    end if;
    if coalesce(v_term_from, current_date) < current_date or coalesce(v_term_date, current_date) < current_date then
      raise exception 'zadejte termín v budoucnosti' using errcode = '22023';
    end if;
    if v_term_from is not null and v_term_date is not null and v_term_date < v_term_from then
      raise exception 'dokončení nesmí být před zahájením' using errcode = '22023';
    end if;
  end if;
  if v_folder is not null and v_folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'neplatné fotky' using errcode = '22023';
  end if;
  if v_folder is not null and exists (select 1 from app.inquiries where photos_folder = v_folder::uuid) then
    raise exception 'fotky už patří jiné poptávce' using errcode = '22023';
  end if;
  if v_src is not null and ((select count(*) from app.inquiries where src_hash = v_src and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from app.inquiries where src_hash = v_src and created_at > now() - interval '1 day') >= 15) then
    raise exception 'příliš mnoho poptávek z jednoho místa, zkuste to později' using errcode = '53400';
  end if;
  if (select count(*) from app.inquiries where status = 'pending' and created_at > now() - interval '1 hour') >= 300 then
    raise exception 'příliš mnoho poptávek, zkuste to za chvíli' using errcode = '53400';
  end if;
  if (select count(*) from app.inquiries where contact_email = v_email and created_at > now() - interval '1 day') >= 5 then
    raise exception 'z tohoto e-mailu bylo dnes zadáno příliš mnoho poptávek' using errcode = '53400';
  end if;

  -- Automatický návrh oboru z textu (záznam pro kontrolu; o zařazení rozhodl zákazník výběrem služby).
  v_class := jsonb_build_object('suggested', public.classify_text(v_title || ' ' || coalesce(p ->> 'description', ''), 3),
                                'chosen', v_category_id, 'at', now());

  insert into app.inquiries (category, category_id, industry, title, quantity, unit, description, city, zip, region, street, term, term_from, term_date,
                             budget_kind, budget_min, budget_max, form_answers, classification,
                             contact_name, contact_phone, contact_email, token_hash, photos_folder, src_hash)
  values (v_category, v_category_id, v_industry, v_title, nullif(p ->> 'quantity', '')::numeric, nullif(p ->> 'unit', ''),
          trim(coalesce(p ->> 'description', '')), trim(coalesce(p ->> 'city', '')), v_zip, v_region,
          nullif(trim(coalesce(p ->> 'street', '')), ''), v_term, case when v_term = 'date' then v_term_from end,
          case when v_term = 'date' then v_term_date end,
          v_bkind, round(v_bmin), round(v_bmax), v_answers, v_class,
          trim(coalesce(p ->> 'contact_name', '')), v_phone, v_email, encode(digest(token, 'sha256'), 'hex'), v_folder::uuid, v_src)
  returning id into new_id;

  if v_category_id is not null then
    insert into app.inquiry_categories (inquiry_id, category_id, is_primary, source)
    values (new_id, v_category_id, true, 'customer');
    insert into app.inquiry_categories (inquiry_id, category_id, is_primary, source)
    select new_id, e, false, 'customer' from unnest(v_extra) e;
  end if;

  link := rtrim(app.setting('site_url'), '/') || '/poptavky/sprava?t=' || token;
  sent := app.send_email(v_email, 'Potvrďte svou poptávku na iRemeslo.cz', app.email_layout('Potvrďte svou poptávku',
    '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#556273">Děkujeme za zadání poptávky '
    || '<strong style="color:#05264c">„' || app.html_escape(v_title) || '“</strong>.</p>'
    || '<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#556273">Poptávku zveřejníme, jakmile ji potvrdíte. '
    || 'Hned potom ji pošleme e-mailem firmám a řemeslníkům z vašeho oboru a kraje. Ozvou se vám jen ti s IČO ověřeným v ARES.</p>'
    || '<p style="margin:0 0 24px"><a href="' || link || '" style="display:inline-block;background:#fe820d;color:#05264c;'
    || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Potvrdit a zveřejnit poptávku</a></p>'
    || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Stejným odkazem poptávku později uzavřete, '
    || 'až najdete dodavatele. E-mail si proto uschovejte.<br>Tlačítko nefunguje? Zkopírujte tento odkaz do prohlížeče:<br>'
    || '<span style="word-break:break-all;color:#b4540a">' || link || '</span></p>'
    || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Pokud jste poptávku nezadali, e-mail ignorujte – '
    || 'nepotvrzenou poptávku do 3 dnů smažeme.</p>'), 'poptavka');
  return jsonb_build_object('id', new_id, 'email_sent', sent);
end $$;
revoke all on function public.submit_inquiry(jsonb) from public;
grant execute on function public.submit_inquiry(jsonb) to anon, authenticated;

/** Ruční oprava zařazení poptávky provozovatelem (zůstane záznam source = admin). */
create or replace function public.admin_set_inquiry_categories(p_inquiry uuid, p_primary uuid, p_extra uuid[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform app.require_admin();
  if not exists (select 1 from public.categories where id = p_primary) then raise exception 'neznámá kategorie' using errcode = '22023'; end if;
  if cardinality(coalesce(p_extra, '{}')) > 3 then raise exception 'nejvýše 3 další obory' using errcode = '22023'; end if;
  delete from app.inquiry_categories where inquiry_id = p_inquiry;
  insert into app.inquiry_categories (inquiry_id, category_id, is_primary, source, assigned_by) values (p_inquiry, p_primary, true, 'admin', auth.uid());
  insert into app.inquiry_categories (inquiry_id, category_id, is_primary, source, assigned_by)
  select p_inquiry, e, false, 'admin', auth.uid() from unnest(array_remove(coalesce(p_extra, '{}'), p_primary)) e
  on conflict do nothing;
  update app.inquiries set category_id = p_primary, category = app.category_legacy(p_primary) where id = p_inquiry;
  perform app.log_admin('inquiry_categories', null, null, jsonb_build_object('inquiry', p_inquiry, 'primary', p_primary, 'extra', p_extra));
end $$;
revoke all on function public.admin_set_inquiry_categories(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.admin_set_inquiry_categories(uuid, uuid, uuid[]) to authenticated;

/** Pro administraci: zařazení poptávky a koho párování oslovilo (s důvodem). */
create or replace function public.admin_inquiry_matching(p_inquiry uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.require_admin();
  return jsonb_build_object(
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'breadcrumb', app.category_breadcrumb(c.id), 'primary', ic.is_primary,
                    'source', ic.source, 'confidence', ic.confidence) order by ic.is_primary desc), '[]'::jsonb)
                   from app.inquiry_categories ic join public.categories c on c.id = ic.category_id where ic.inquiry_id = p_inquiry),
    'classification', (select classification from app.inquiries where id = p_inquiry),
    'candidates', (select coalesce(jsonb_agg(jsonb_build_object('company', co.name, 'reason', x.reason, 'label', x.label)), '[]'::jsonb)
                   from app.inquiry_candidates(p_inquiry) x join public.companies co on co.id = x.company_id),
    'sent', (select coalesce(jsonb_agg(jsonb_build_object('company', co.name, 'reason', m.reason, 'region', m.region, 'at', m.created_at,
               'category', app.category_breadcrumb(m.category_id)) order by m.created_at), '[]'::jsonb)
             from app.inquiry_matches m join public.companies co on co.id = m.company_id where m.inquiry_id = p_inquiry)
  );
end $$;
revoke all on function public.admin_inquiry_matching(uuid) from public, anon;
grant execute on function public.admin_inquiry_matching(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Upozornění: rozeslání podle párování (nahrazuje verzi z migrace 062)
-- ---------------------------------------------------------------------------

create or replace function app.process_inquiry_alerts(p_frequency text) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
  r record;
  sent int := 0;
  link text;
  token text;
  v_budget text;
  v_label text;
  v_qty text;
  v_term text;
  v_excerpt text;
  v_why text;
begin
  if p_frequency <> 'instant' then return 0; end if;
  for r in
    with cand as (
      select i.id from app.inquiries i
      where i.status = 'open' and not i.is_demo and i.expires_at >= now()
        and coalesce(i.confirmed_at, i.created_at) >= now() - interval '3 days'
    ), pairs as (
      select distinct on (x.company_id, c.id) x.company_id, c.id as inquiry_id, x.category_id as match_category, x.reason, x.label
      from cand c cross join lateral app.inquiry_candidates(c.id) x
      order by x.company_id, c.id, (x.reason = 'specialista') desc, (x.reason = 'nadrazeny_obor') desc
    ), firms as (
      select co.id as company_id, co.name,
             (select u.email from public.memberships m join auth.users u on u.id = m.user_id
              where m.company_id = co.id and m.role = 'owner' and app.email_verified(u.id) order by m.created_at limit 1) as email
      from public.companies co
      left join public.inquiry_alert_settings s on s.company_id = co.id
      where co.ico_verified_at is not null and not co.read_only and app.subscription_ok(co.id) and coalesce(s.enabled, true)
    ), matches as (
      select f.company_id, f.name, f.email, p.inquiry_id, p.match_category, p.reason, p.label,
             row_number() over (partition by f.company_id order by p.inquiry_id) as nr
      from pairs p join firms f on f.company_id = p.company_id
      where f.email is not null
        and not exists (select 1 from app.inquiry_alerts_sent a where a.company_id = f.company_id and a.inquiry_id = p.inquiry_id)
    )
    select m.company_id, m.name, m.email, m.inquiry_id, m.match_category, m.reason, m.label,
           i.title, i.city, i.region, i.slug, i.description, i.budget_kind, i.budget_min, i.budget_max, i.unit, i.quantity,
           i.term, i.term_from, i.term_date, i.industry, i.category, i.category_id
    from matches m join app.inquiries i on i.id = m.inquiry_id
    where m.nr <= 10
    order by m.company_id, m.nr
  loop
    insert into public.inquiry_alert_settings (company_id) values (r.company_id) on conflict (company_id) do nothing;
    select s.unsubscribe_token into token from public.inquiry_alert_settings s where s.company_id = r.company_id;

    link := site || '/poptavky/' || coalesce(r.slug, r.inquiry_id::text);
    v_budget := app.inquiry_budget_label(r.budget_kind, r.budget_min, r.budget_max);
    v_label := coalesce(app.category_breadcrumb(r.category_id), (select d.name from public.industries d where d.slug = r.industry),
                        app.inquiry_category_label(r.category));
    v_qty := case when r.unit = 'pausal' then 'paušál'
                when r.quantity is not null then replace(trim_scale(r.quantity)::text, '.', ',') || coalesce(' ' || case r.unit when 'm2' then 'm²' else r.unit end, '') end;
    v_term := case r.term when 'asap' then 'ihned' when 'month' then 'do měsíce' when 'quarter' then 'do 3 měsíců'
                        when 'date' then concat_ws(' – ', to_char(r.term_from, 'FMDD. FMMM. YYYY'), to_char(r.term_date, 'FMDD. FMMM. YYYY'))
                        else 'dohodou' end;
    v_excerpt := case when length(r.description) > 280 then left(r.description, 277) || '…' else r.description end;
    v_why := case r.reason when 'specialista' then 'vaší specializace ' || app.html_escape(r.label)
                           when 'nadrazeny_obor' then 'vašeho oboru ' || app.html_escape(r.label) || ' (specialista v kraji zatím není)'
                           when 'prumysl' then 'průmyslu ' || app.html_escape(r.label)
                           else 'profesí ' || app.html_escape(r.label) end;

    perform app.send_email(r.email,
      'Nová poptávka: ' || r.title || ' (' || r.city || ')',
      app.email_layout('Nová poptávka ve vašem oboru',
        '<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#556273">Zákazník právě zveřejnil poptávku, která odpovídá '
        || 'vašim specializacím a krajům. Kontakt a možnost poslat nabídku najdete v detailu poptávky.</p>'
        || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border:1px solid #dfe4eb;border-radius:12px">'
        || '<tr><td style="padding:16px 18px">'
        || '<div style="font-size:13px;font-weight:700;color:#b4540a;text-transform:uppercase;letter-spacing:.03em">' || app.html_escape(v_label) || '</div>'
        || '<a href="' || link || '" style="display:block;margin-top:4px;color:#05264c;font-size:19px;font-weight:700;text-decoration:none">' || app.html_escape(r.title) || '</a>'
        || '<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:12px;font-size:15px;line-height:1.6;color:#05264c">'
        || '<tr><td style="padding-right:14px;color:#556273">Rozpočet</td><td style="font-weight:700">'
        ||   coalesce(app.html_escape(v_budget), 'neuveden') || '</td></tr>'
        || '<tr><td style="padding-right:14px;color:#556273">Místo</td><td>' || app.html_escape(r.city) || coalesce(', ' || app.region_label(r.region), '') || '</td></tr>'
        || '<tr><td style="padding-right:14px;color:#556273">Termín</td><td>' || app.html_escape(v_term) || '</td></tr>'
        || coalesce('<tr><td style="padding-right:14px;color:#556273">Rozsah</td><td>' || app.html_escape(v_qty) || '</td></tr>', '')
        || '</table>'
        || '<p style="margin:12px 0 0;font-size:14px;line-height:1.5;color:#556273">' || app.html_escape(v_excerpt) || '</p>'
        || '</td></tr></table>'
        || '<p style="margin:0 0 24px"><a href="' || link || '" style="display:inline-block;background:#fe820d;color:#05264c;'
        || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Zobrazit poptávku a reagovat</a></p>'
        || '<p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#556273">Upozornění dostáváte jako ' || app.html_escape(r.name)
        || ' podle ' || v_why
        || '. <a href="' || site || '/app/nastaveni#upozorneni" style="color:#b4540a">Změnit specializace nebo kraje</a> · '
        || '<a href="' || site || '/upozorneni/odhlasit?t=' || token || '" style="color:#b4540a">Odhlásit upozornění</a></p>'),
      'inquiry_alert');

    insert into app.inquiry_alerts_sent (company_id, inquiry_id) values (r.company_id, r.inquiry_id) on conflict do nothing;
    insert into app.inquiry_matches (inquiry_id, company_id, category_id, reason, region)
    values (r.inquiry_id, r.company_id, r.match_category, r.reason, r.region) on conflict do nothing;
    sent := sent + 1;
  end loop;
  return sent;
end $$;
revoke all on function app.process_inquiry_alerts(text) from public;

-- ---------------------------------------------------------------------------
-- Administrace: počty, hromadný import (náhled + uložení)
-- ---------------------------------------------------------------------------

create or replace function public.admin_catalog_stats() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.require_admin();
  return (select coalesce(jsonb_object_agg(c.id, jsonb_build_object(
      'providers', (select count(*) from public.provider_categories pc where pc.category_id = c.id),
      'inquiries', (select count(*) from app.inquiry_categories ic where ic.inquiry_id is not null and ic.category_id = c.id),
      'fields', (select count(*) from public.category_form_fields f where f.category_id = c.id),
      'synonyms', (select count(*) from public.category_synonyms s where s.category_id = c.id))), '{}'::jsonb)
    from public.categories c);
end $$;
revoke all on function public.admin_catalog_stats() from public, anon;
grant execute on function public.admin_catalog_stats() to authenticated;

/**
 * Hromadný import. p_rows: [{"path":"auto-moto/autoservisy","name":"Autoservisy","description":…,"sort_order":…,
 * "is_active":…,"synonyms":["…"],"keywords":["…"],"fields":[{…}]}]. Řádek se páruje podle cesty (existující = úprava).
 * Rodič musí existovat nebo být dřív v souboru. p_apply = false jen ověří a vrátí náhled (nic neuloží).
 */
create or replace function public.admin_catalog_import(p_rows jsonb, p_apply boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r jsonb;
  i int := 0;
  errs jsonb := '[]'::jsonb;
  preview jsonb := '[]'::jsonb;
  seen text[] := '{}';
  v_path text;
  v_parent_path text;
  v_slug text;
  v_parent uuid;
  v_id uuid;
  v_exists boolean;
  n_new int := 0;
  n_upd int := 0;
  s text;
  f jsonb;
begin
  perform app.require_admin();
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'soubor musí obsahovat seznam kategorií' using errcode = '22023'; end if;
  if jsonb_array_length(p_rows) > 5000 then raise exception 'najednou nejvýše 5000 řádků' using errcode = '22023'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1;
    v_path := btrim(coalesce(r ->> 'path', ''), '/ ');
    v_slug := split_part(v_path, '/', array_length(string_to_array(v_path, '/'), 1));
    v_parent_path := nullif(regexp_replace(v_path, '/?[^/]*$', ''), '');
    if v_path !~ '^[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$' then
      errs := errs || jsonb_build_object('row', i, 'error', 'neplatná cesta „' || coalesce(r ->> 'path', '') || '“ (jen a-z, 0-9, pomlčky, lomítka)');
      continue;
    end if;
    if length(btrim(coalesce(r ->> 'name', ''))) < 2 then
      errs := errs || jsonb_build_object('row', i, 'error', 'chybí název (' || v_path || ')');
      continue;
    end if;
    if v_path = any (seen) then
      errs := errs || jsonb_build_object('row', i, 'error', 'cesta je v souboru dvakrát: ' || v_path);
      continue;
    end if;
    if v_parent_path is not null and not (v_parent_path = any (seen)) and not exists (select 1 from public.categories where path = v_parent_path) then
      errs := errs || jsonb_build_object('row', i, 'error', 'neexistuje nadřazená kategorie ' || v_parent_path);
      continue;
    end if;
    seen := seen || v_path;
    v_exists := exists (select 1 from public.categories where path = v_path);
    if v_exists then n_upd := n_upd + 1; else n_new := n_new + 1; end if;
    if i <= 200 then preview := preview || jsonb_build_object('row', i, 'path', v_path, 'name', r ->> 'name', 'action', case when v_exists then 'úprava' else 'nová' end); end if;
  end loop;

  if p_apply and jsonb_array_length(errs) = 0 then
    for r in select * from jsonb_array_elements(p_rows) loop
      v_path := btrim(r ->> 'path', '/ ');
      v_slug := split_part(v_path, '/', array_length(string_to_array(v_path, '/'), 1));
      v_parent_path := nullif(regexp_replace(v_path, '/?[^/]*$', ''), '');
      v_parent := (select id from public.categories where path = v_parent_path);
      select id into v_id from public.categories where path = v_path;
      if v_id is null then
        insert into public.categories (parent_id, name, slug, description, sort_order, is_active, is_featured, icon, seo_title, seo_description, legacy_category)
        values (v_parent, btrim(r ->> 'name'), v_slug, nullif(r ->> 'description', ''), coalesce((r ->> 'sort_order')::int, 0),
                coalesce((r ->> 'is_active')::boolean, true), coalesce((r ->> 'is_featured')::boolean, false), nullif(r ->> 'icon', ''),
                nullif(r ->> 'seo_title', ''), nullif(r ->> 'seo_description', ''), nullif(r ->> 'legacy_category', ''))
        returning id into v_id;
      else
        update public.categories set name = btrim(r ->> 'name'),
          description = case when r ? 'description' then nullif(r ->> 'description', '') else description end,
          sort_order = coalesce((r ->> 'sort_order')::int, sort_order),
          is_active = coalesce((r ->> 'is_active')::boolean, is_active),
          is_featured = coalesce((r ->> 'is_featured')::boolean, is_featured),
          icon = case when r ? 'icon' then nullif(r ->> 'icon', '') else icon end,
          seo_title = case when r ? 'seo_title' then nullif(r ->> 'seo_title', '') else seo_title end,
          seo_description = case when r ? 'seo_description' then nullif(r ->> 'seo_description', '') else seo_description end
        where id = v_id;
      end if;
      if r ? 'synonyms' then
        delete from public.category_synonyms where category_id = v_id;
        for s in select distinct btrim(x) from jsonb_array_elements_text(r -> 'synonyms') x where length(btrim(x)) >= 2 loop
          insert into public.category_synonyms (category_id, synonym) values (v_id, s);
        end loop;
      end if;
      if r ? 'keywords' then
        delete from public.category_keywords where category_id = v_id;
        for s in select distinct btrim(x) from jsonb_array_elements_text(r -> 'keywords') x where length(btrim(x)) >= 2 loop
          insert into public.category_keywords (category_id, keyword) values (v_id, s);
        end loop;
      end if;
      if r ? 'fields' then
        delete from public.category_form_fields where category_id = v_id;
        for f in select * from jsonb_array_elements(r -> 'fields') loop
          insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
          values (v_id, f ->> 'key', f ->> 'label', f ->> 'type', f ->> 'placeholder', f ->> 'help', coalesce((f ->> 'required')::boolean, false),
                  coalesce((f ->> 'sort_order')::int, 0), coalesce(f -> 'options', '[]'), coalesce(f -> 'validation', '{}'),
                  case when f -> 'show_if' is null or f -> 'show_if' = 'null'::jsonb then null else f -> 'show_if' end,
                  coalesce((f ->> 'repeatable')::boolean, false));
        end loop;
      end if;
    end loop;
    perform app.log_admin('catalog_import', null, null, jsonb_build_object('new', n_new, 'updated', n_upd));
  end if;
  return jsonb_build_object('ok', jsonb_array_length(errs) = 0, 'applied', p_apply and jsonb_array_length(errs) = 0,
                            'new', n_new, 'updated', n_upd, 'errors', errs, 'preview', preview);
end $$;
revoke all on function public.admin_catalog_import(jsonb, boolean) from public, anon;
grant execute on function public.admin_catalog_import(jsonb, boolean) to authenticated;

/** Export celého katalogu (i neaktivních) pro administraci a zálohu. */
create or replace function public.admin_catalog_export() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('path', c.path, 'name', c.name, 'description', c.description, 'sort_order', c.sort_order,
      'is_active', c.is_active, 'is_featured', c.is_featured, 'icon', c.icon, 'seo_title', c.seo_title, 'seo_description', c.seo_description,
      'legacy_category', c.legacy_category,
      'synonyms', (select coalesce(jsonb_agg(s.synonym order by s.synonym), '[]'::jsonb) from public.category_synonyms s where s.category_id = c.id),
      'keywords', (select coalesce(jsonb_agg(k.keyword order by k.keyword), '[]'::jsonb) from public.category_keywords k where k.category_id = c.id),
      'fields', (select coalesce(jsonb_agg(jsonb_build_object('key', f.key, 'label', f.label, 'type', f.type, 'placeholder', f.placeholder, 'help', f.help,
                   'required', f.required, 'sort_order', f.sort_order, 'options', f.options, 'validation', f.validation, 'show_if', f.show_if,
                   'repeatable', f.repeatable) order by f.sort_order, f.key), '[]'::jsonb)
                 from public.category_form_fields f where f.category_id = c.id))
    order by c.level, c.path), '[]'::jsonb) from public.categories c);
end $$;
revoke all on function public.admin_catalog_export() from public, anon;
grant execute on function public.admin_catalog_export() to authenticated;

/** Historie změn katalogu pro administraci (nejnovější první). */
create or replace function public.admin_catalog_audit(p_limit int default 200, p_row uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'user', u.email, 'table', a.table_name, 'action', a.action, 'row_id', a.row_id,
      'name', coalesce(a.after ->> 'name', a.before ->> 'name', a.after ->> 'synonym', a.before ->> 'synonym', a.after ->> 'label', a.before ->> 'label',
                       a.after ->> 'keyword', a.before ->> 'keyword'),
      'path', coalesce(a.after ->> 'path', a.before ->> 'path'),
      'changes', (select jsonb_object_agg(k, jsonb_build_array(a.before -> k, a.after -> k)) from jsonb_object_keys(coalesce(a.after, '{}')) k
                  where a.before is not null and a.after is not null and a.before -> k is distinct from a.after -> k and k not in ('updated_at')))
    order by a.at desc, a.id desc), '[]'::jsonb)
    from (select * from app.catalog_audit x where p_row is null or x.row_id = p_row order by x.at desc, x.id desc limit least(greatest(coalesce(p_limit, 200), 1), 1000)) a
    left join auth.users u on u.id = a.user_id);
end $$;
revoke all on function public.admin_catalog_audit(int, uuid) from public, anon;
grant execute on function public.admin_catalog_audit(int, uuid) to authenticated;
