-- iŘemeslo – průmysly pro firmy (oddělené od profesí pro řemeslníky).
-- Profese (/remeslnici, poptávky, upozornění) zůstávají beze změny. Průmysl si volitelně vybere firma,
-- která není řemeslník (IT, reklama, výroba…). Obojí je nepovinné; nejvýš 5 položek z každého.

create table if not exists public.industries (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 2 and 60),
  name text not null unique check (length(name) between 2 and 80),
  sort int not null default 0,
  published boolean not null default true
);
alter table public.industries enable row level security;
drop policy if exists industries_read on public.industries;
create policy industries_read on public.industries for select using (published);
grant select on public.industries to anon, authenticated;

create table if not exists public.company_industries (
  company_id uuid not null references public.companies(id) on delete cascade,
  industry_slug text not null references public.industries(slug) on delete cascade on update cascade,
  created_at timestamptz not null default now(),
  primary key (company_id, industry_slug)
);
alter table public.company_industries enable row level security;
drop policy if exists company_industries_read on public.company_industries;
create policy company_industries_read on public.company_industries for select using (app.is_member(company_id));
grant select on public.company_industries to authenticated;

create or replace function app.company_industries_limit() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('company_industries:' || new.company_id::text));
  if (select count(*) from public.company_industries where company_id = new.company_id) >= 5 then
    raise exception 'firma může mít nejvýše 5 průmyslů' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists company_industries_limit on public.company_industries;
create trigger company_industries_limit before insert on public.company_industries
  for each row execute function app.company_industries_limit();

/** Nastaví průmysly firmy (nahradí dosavadní). Smí jen majitel. */
create or replace function public.set_company_industries(p_company uuid, p_slugs text[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v text[];
begin
  if not app.is_owner(p_company) then raise exception 'průmysl firmy může měnit jen majitel' using errcode = '42501'; end if;
  select coalesce(array_agg(distinct s), '{}') into v from unnest(coalesce(p_slugs, '{}')) s where s is not null and s <> '';
  if cardinality(v) > 5 then raise exception 'firma může mít nejvýše 5 průmyslů' using errcode = '23514'; end if;
  if exists (select 1 from unnest(v) s where not exists (select 1 from public.industries i where i.slug = s and i.published)) then
    raise exception 'neznámý průmysl' using errcode = '22023';
  end if;
  delete from public.company_industries where company_id = p_company and industry_slug <> all (v);
  insert into public.company_industries (company_id, industry_slug)
  select p_company, s from unnest(v) s on conflict do nothing;
end $$;
revoke all on function app.company_industries_limit() from public, anon, authenticated;
revoke all on function public.set_company_industries(uuid, text[]) from public, anon;
grant execute on function public.set_company_industries(uuid, text[]) to authenticated;

insert into public.industries (slug, name, sort) values
  ('automobilovy-prumysl', 'Automobilový průmysl', 1),
  ('strojirensky-prumysl', 'Strojírenský průmysl', 2),
  ('elektrotechnicky-prumysl', 'Elektrotechnický průmysl', 3),
  ('chemicky-prumysl', 'Chemický průmysl', 4),
  ('farmaceuticky-prumysl', 'Farmaceutický průmysl', 5),
  ('potravinarsky-prumysl', 'Potravinářský průmysl', 6),
  ('textilni-a-odevni-prumysl', 'Textilní a oděvní průmysl', 7),
  ('drevozpracujici-a-nabytkarsky-prumysl', 'Dřevozpracující a nábytkářský průmysl', 8),
  ('papirensky-a-polygraficky-prumysl', 'Papírenský a polygrafický průmysl', 9),
  ('sklarsky-a-keramicky-prumysl', 'Sklářský a keramický průmysl', 10),
  ('hutnictvi-a-kovovyroba', 'Hutnictví a kovovýroba', 11),
  ('plastikarsky-a-gumarensky-prumysl', 'Plastikářský a gumárenský průmysl', 12),
  ('letecky-a-kosmicky-prumysl', 'Letecký a kosmický průmysl', 13),
  ('obranny-prumysl', 'Obranný průmysl', 14),
  ('tezebni-prumysl', 'Těžební průmysl', 15),
  ('energetika', 'Energetika', 16),
  ('stavebnictvi', 'Stavebnictví', 17),
  ('architektura-a-projektovani', 'Architektura a projektování', 18),
  ('reality-a-sprava-nemovitosti', 'Reality a správa nemovitostí', 19),
  ('it-a-software', 'IT a software', 20),
  ('telekomunikace', 'Telekomunikace', 21),
  ('reklamni-prumysl', 'Reklamní a marketingový průmysl', 22),
  ('media-a-vydavatelstvi', 'Média a vydavatelství', 23),
  ('filmovy-a-hudebni-prumysl', 'Filmový a hudební průmysl', 24),
  ('herni-prumysl', 'Herní průmysl', 25),
  ('design-a-moda', 'Design a móda', 26),
  ('doprava-a-logistika', 'Doprava a logistika', 27),
  ('velkoobchod', 'Velkoobchod', 28),
  ('maloobchod-a-e-shopy', 'Maloobchod a e-shopy', 29),
  ('gastronomie-a-hotelnictvi', 'Gastronomie a hotelnictví', 30),
  ('cestovni-ruch', 'Cestovní ruch', 31),
  ('finance-a-bankovnictvi', 'Finance a bankovnictví', 32),
  ('pojistovnictvi', 'Pojišťovnictví', 33),
  ('ucetnictvi-a-dane', 'Účetnictví a daně', 34),
  ('pravni-sluzby', 'Právní služby', 35),
  ('poradenstvi-a-konzultace', 'Poradenství a konzultace', 36),
  ('personalistika-a-agentury-prace', 'Personalistika a agentury práce', 37),
  ('zdravotnictvi', 'Zdravotnictví', 38),
  ('socialni-sluzby', 'Sociální služby', 39),
  ('vzdelavani', 'Vzdělávání', 40),
  ('veda-a-vyzkum', 'Věda a výzkum', 41),
  ('zemedelstvi-a-lesnictvi', 'Zemědělství a lesnictví', 42),
  ('voda-odpady-a-zivotni-prostredi', 'Voda, odpady a životní prostředí', 43),
  ('bezpecnostni-sluzby', 'Bezpečnostní služby', 44),
  ('uklidove-a-facility-sluzby', 'Úklidové a facility služby', 45),
  ('sport-a-fitness', 'Sport a fitness', 46),
  ('kosmetika-a-wellness', 'Kosmetika a wellness', 47),
  ('kultura-a-umeni', 'Kultura a umění', 48),
  ('verejna-sprava', 'Veřejná správa', 49),
  ('neziskovy-sektor', 'Neziskový sektor', 50)
on conflict (slug) do nothing;
