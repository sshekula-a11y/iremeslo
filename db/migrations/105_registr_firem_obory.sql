-- Hledání „služba + místo“: k ověřeným firmám na iRemeslo přidáme firmy z veřejného registru (ČSÚ RES / ARES).
--  1) public.firm_registry – aktivní subjekty z RES v dalších oborech (auto, doprava, úklid, zahrady, dřevo, kov, projekce…).
--     Stavební obory (CZ-NACE 41, 43) zůstávají v public.firm_directory (adresář /adresar, /firma/[IČO]).
--     U fyzických osob jen jméno a obec. Subjekty v likvidaci se skryjí, na žádost se skryje kdokoli (hide_directory_firm).
--  2) public.category_nace – obor katalogu → předpony kódů CZ-NACE (podobor bez řádku dědí po nadřazeném oboru).
--  3) public.search_registry(...) – firmy z registru pro obor v okrese (nebo kraji), nejdřív z hledané obce.

create table if not exists public.firm_registry (
  ico text primary key check (ico ~ '^[0-9]{8}$'),
  name text not null,
  obec text not null default '',
  okres text not null,
  nace text not null default '',
  person boolean not null default false,
  founded date,
  hidden_at timestamptz,
  hidden_reason text,
  updated_at timestamptz not null default now()
);
create index if not exists firm_registry_okres_nace on public.firm_registry (okres, nace) where hidden_at is null;
create index if not exists firm_directory_okres_nace on public.firm_directory (okres, nace) where hidden_at is null;

alter table public.firm_registry enable row level security;
drop policy if exists firm_registry_public on public.firm_registry;
create policy firm_registry_public on public.firm_registry for select to anon, authenticated using (hidden_at is null);
revoke insert, update, delete on public.firm_registry from anon, authenticated;
grant select on public.firm_registry to anon, authenticated;

drop trigger if exists firm_registry_hide_inactive on public.firm_registry;
create trigger firm_registry_hide_inactive before insert or update of name on public.firm_registry
  for each row execute function app.firm_directory_hide_inactive();

create table if not exists public.category_nace (
  path text primary key,
  prefixes text[] not null check (cardinality(prefixes) > 0)
);
alter table public.category_nace enable row level security;
drop policy if exists category_nace_public on public.category_nace;
create policy category_nace_public on public.category_nace for select to anon, authenticated using (true);
revoke insert, update, delete on public.category_nace from anon, authenticated;
grant select on public.category_nace to anon, authenticated;

insert into public.category_nace (path, prefixes) values
  ('auto-moto', '{4520,4540}'),
  ('auto-moto/motoservisy', '{4540,4520}'),
  ('auto-moto/prodej-automobilu', '{4511}'),
  ('auto-moto/nahradni-dily-auto', '{4532}'),
  ('auto-moto/pujcovny-vozidel', '{7711}'),
  ('auto-moto/odtahove-sluzby', '{5221,4520}'),
  ('auto-moto/stk-emise', '{7120}'),
  ('auto-moto/automobilovy-prumysl', '{29}'),
  ('bezpecnost-ochrana', '{8010,8020,8030}'),
  ('bezpecnost-ochrana/alarmy', '{8020,4321}'),
  ('bezpecnost-ochrana/kamerove-systemy', '{8020,4321}'),
  ('bezpecnost-ochrana/pristupove-systemy', '{8020,4321}'),
  ('bezpecnost-ochrana/detekcni-systemy', '{8020,4321}'),
  ('bezpecnost-ochrana/bezpecnostni-dvere', '{4332}'),
  ('bezpecnost-ochrana/pozarni-ochrana', '{7120,8020}'),
  ('bezpecnost-ochrana/trezory', '{2599,8020}'),
  ('bezpecnost-ochrana/bozp', '{7120}'),
  ('cisteni-uklid', '{8121,8122,8129}'),
  ('cisteni-uklid/ddd', '{8129}'),
  ('cisteni-uklid/vyklizeni', '{3811,3821}'),
  ('cisteni-uklid/cisteni-kanalizace', '{3700,8129}'),
  ('cisteni-uklid/udrzba-objektu', '{8110,8121}'),
  ('cisteni-uklid/vyskove-prace', '{8122,4399}'),
  ('cisteni-uklid/cisteni-strech', '{8122,4391}'),
  ('cisteni-uklid/cisteni-fasad', '{8122,4334}'),
  ('doprava-logistika', '{4941,4942}'),
  ('doprava-logistika/stehovani', '{4942,4941}'),
  ('doprava-logistika/kuryri', '{5320}'),
  ('doprava-logistika/skladovani', '{5210}'),
  ('doprava-logistika/logistika', '{5210,4941}'),
  ('doprava-logistika/preprava-osob', '{4939}'),
  ('doprava-logistika/kontejnery', '{3811,4941}'),
  ('doprava-logistika/jerabnicke-prace', '{4399,4941}'),
  ('drevo-nabytek-interiery', '{1623,3101,3102,3109,9524}'),
  ('drevo-nabytek-interiery/calounictvi', '{9524,3109}'),
  ('drevo-nabytek-interiery/renovace-nabytku', '{9524,3109}'),
  ('drevo-nabytek-interiery/drevene-podlahy', '{4333}'),
  ('drevo-nabytek-interiery/drevostavby', '{1623,4120}'),
  ('drevo-nabytek-interiery/interierovy-design', '{7410}'),
  ('drevo-nabytek-interiery/palety-obaly', '{1624}'),
  ('drevo-nabytek-interiery/zpracovani-dreva', '{1610}'),
  ('drevo-nabytek-interiery/dvere-okna', '{1623,4332}'),
  ('elektro-energetika', '{4321}'),
  ('elektro-energetika/klimatizace', '{4322}'),
  ('elektro-energetika/vzduchotechnika', '{4322}'),
  ('elektro-energetika/tepelna-cerpadla', '{4322}'),
  ('elektro-energetika/solarni-ohrev', '{4322}'),
  ('elektro-energetika/revize-elektro', '{4321,7120}'),
  ('elektro-energetika/energeticke-audity', '{7112}'),
  ('reality-sprava', '{6831,6832}'),
  ('reality-sprava/projektovani', '{7111,7112}'),
  ('reality-sprava/stavebni-dozor', '{7112}'),
  ('reality-sprava/energeticke-prukazy', '{7112}'),
  ('reality-sprava/technicke-inspekce', '{7120}'),
  ('reality-sprava/facility-management', '{8110}'),
  ('reality-sprava/udrzba-nemovitosti', '{8110,4399}'),
  ('remeslne-prace', '{43}'),
  ('remeslne-prace/elektrikari', '{4321}'),
  ('remeslne-prace/instalateri', '{4322}'),
  ('remeslne-prace/topenari', '{4322}'),
  ('remeslne-prace/plynari', '{4322}'),
  ('remeslne-prace/maliri-naterace', '{4334}'),
  ('remeslne-prace/obkladaci', '{4333}'),
  ('remeslne-prace/podlahari', '{4333}'),
  ('remeslne-prace/sadrokartonari', '{4331,4339}'),
  ('remeslne-prace/sklenari', '{4334}'),
  ('remeslne-prace/tesari', '{4391,1623}'),
  ('remeslne-prace/truhlari', '{4332,1623,3109}'),
  ('remeslne-prace/zamecnici', '{2511,2562}'),
  ('remeslne-prace/svareci', '{2562,2511}'),
  ('remeslne-prace/calounici', '{9524}'),
  ('remeslne-prace/montazni-prace', '{4329,3320}'),
  ('remeslne-prace/opravy-domacnosti', '{4399,9522,9529}'),
  ('stavebnictvi', '{41,43}'),
  ('stavebnictvi/strechy', '{4391}'),
  ('stavebnictvi/tesarske-konstrukce', '{4391,1623}'),
  ('stavebnictvi/demolice', '{4311}'),
  ('stavebnictvi/zemni-prace', '{4312}'),
  ('stavebnictvi/zaklady', '{4312,4399}'),
  ('stavebnictvi/zednicke-prace', '{4120,4399}'),
  ('stavebnictvi/novostavby', '{4120}'),
  ('stavebnictvi/stavebni-firmy', '{4120}'),
  ('stavebnictvi/rekonstrukce-bytu-domu', '{4120,433}'),
  ('stavebnictvi/fasady-zatepleni', '{4399,4334}'),
  ('stavebnictvi/hydroizolace', '{4399}'),
  ('stavebnictvi/betonarske-prace', '{4399}'),
  ('stavebnictvi/bazeny-pergoly-terasy', '{4399}'),
  ('stavebnictvi/ploty-brany', '{4399,2511}'),
  ('stavebnictvi/kominy', '{4399,8122}'),
  ('stavebnictvi/asfaltovani', '{4211,4399}'),
  ('stavebnictvi/chodniky-parkoviste', '{4211,4399}'),
  ('stavebnictvi/zamkove-dlazby', '{4211,4399}'),
  ('strojirenstvi-prumysl', '{2511,2512,2561,2562,2599,3311,3312,3320,2822}'),
  ('strojirenstvi-prumysl/servis-stroju', '{3312,3320}'),
  ('strojirenstvi-prumysl/udrzba-linek', '{3312,3320}'),
  ('strojirenstvi-prumysl/vyroba-stroju', '{3320,2822}'),
  ('strojirenstvi-prumysl/ocelove-konstrukce', '{2511}'),
  ('strojirenstvi-prumysl/cnc-obrabeni', '{2562}'),
  ('strojirenstvi-prumysl/soustruzeni-frezovani', '{2562}'),
  ('strojirenstvi-prumysl/povrchove-upravy', '{2561}'),
  ('strojirenstvi-prumysl/praskove-lakovani', '{2561}'),
  ('strojirenstvi-prumysl/galvanizace', '{2561}'),
  ('zahrada-zemedelstvi', '{8130}'),
  ('zahrada-zemedelstvi/kaceni-stromu', '{0220,8130}'),
  ('zahrada-zemedelstvi/lesnictvi', '{0220}'),
  ('zahrada-zemedelstvi/zemedelske-sluzby', '{0161}'),
  ('zahrada-zemedelstvi/zemedelska-technika', '{0161,3312}'),
  ('zahrada-zemedelstvi/odvoz-bioodpadu', '{3811,8130}'),
  ('osobni-sluzby/opravy-spotrebicu', '{9522}'),
  ('osobni-sluzby/opravy-elektroniky', '{9521,9511,9512}')
on conflict (path) do update set prefixes = excluded.prefixes;

/**
 * Firmy z veřejného registru pro obor katalogu v okrese (nebo v kraji, když je známý jen kraj z PSČ).
 * Nejdřív firmy z hledané obce, pak přesnější obor (první předpona), pak právnické osoby, pak podle názvu. Výsledek: {total, items}.
 */
create or replace function public.search_registry(p_category uuid, p_obec text default null, p_okres text default null,
                                                  p_region text default null, p_limit int default 20)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with cat as (
    select c.path from public.categories c where c.id = p_category and c.is_active
  ), pre as (
    select n.prefixes from public.category_nace n, cat
    where cat.path = n.path or cat.path like n.path || '/%'
    order by length(n.path) desc limit 1
  ), pat as (
    select array_agg(p || '%' order by i) as likes from pre, unnest(pre.prefixes) with ordinality u(p, i)
  ), hits as (
    select f.ico, f.name, f.obec, f.okres, f.nace, f.person, 'adresar' as src,
      (select min(i) from unnest(pat.likes) with ordinality u(l, i) where f.nace like l) as rank
    from public.firm_directory f, pat
    where f.hidden_at is null and f.nace like any (pat.likes)
      and ((p_okres is not null and f.okres = p_okres)
        or (p_okres is null and p_region is not null and app.region_from_okres(f.okres) = p_region))
    union all
    select f.ico, f.name, f.obec, f.okres, f.nace, f.person, 'registr',
      (select min(i) from unnest(pat.likes) with ordinality u(l, i) where f.nace like l)
    from public.firm_registry f, pat
    where f.hidden_at is null and f.nace like any (pat.likes)
      and ((p_okres is not null and f.okres = p_okres)
        or (p_okres is null and p_region is not null and app.region_from_okres(f.okres) = p_region))
  )
  select jsonb_build_object(
    'total', (select count(*) from hits),
    'local', (select count(*) from hits where p_obec is not null and hits.obec = p_obec),
    'items', coalesce((
      select jsonb_agg(to_jsonb(h) - 'okres' - 'rank') from (
        select * from hits
        order by (p_obec is not null and hits.obec = p_obec) desc, rank, person, name
        limit least(greatest(coalesce(p_limit, 20), 1), 50)
      ) h), '[]'::jsonb))
$$;
revoke all on function public.search_registry(uuid, text, text, text, int) from public;
grant execute on function public.search_registry(uuid, text, text, text, int) to anon, authenticated;

-- Skrytí na žádost platí pro adresář i pro registr.
create or replace function public.hide_directory_firm(p_ico text)
returns boolean language sql volatile security definer set search_path = public, pg_temp as $$
  with h as (
    update public.firm_directory set hidden_at = now(), hidden_reason = 'namitka', updated_at = now()
    where ico = p_ico and hidden_at is null
    returning okres
  ), c as (
    update public.firm_directory_okres o set n = greatest(o.n - 1, 0) from h where o.okres = h.okres returning true
  ), r as (
    update public.firm_registry set hidden_at = now(), hidden_reason = 'namitka', updated_at = now()
    where ico = p_ico and hidden_at is null
    returning true
  )
  select exists (select 1 from h) or exists (select 1 from r);
$$;
