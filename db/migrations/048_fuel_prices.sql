-- iŘemeslo – aktuální ceny pohonných hmot pro auta (cena za km).
--
-- Zdroj: ČSÚ, datová sada CENPHMT „Průměrné spotřebitelské ceny pohonných hmot – týdenní“ (otevřená data,
-- aktualizace jednou týdně). Databáze si CSV stáhne sama (pg_net), vezme poslední týden pro naftu,
-- Natural 95 a LPG a přepočítá cenu paliva na 1 km u všech aut, která mají zvolené „automaticky“.
-- Ceny v už spočítaných zakázkách se nemění – sazba stroje se do zakázky kopíruje při přidání.

create table if not exists public.fuel_prices (
  fuel text primary key check (fuel in ('diesel', 'petrol', 'lpg')),
  price numeric(8,2) not null check (price between 10 and 150),
  week text not null check (week ~ '^\d{4}-W\d{2}$'),
  source text not null default 'ČSÚ',
  updated_at timestamptz not null default now()
);
alter table public.fuel_prices enable row level security;
grant select on public.fuel_prices to authenticated;
drop policy if exists fuel_prices_read on public.fuel_prices;
create policy fuel_prices_read on public.fuel_prices for select to authenticated using (true);
comment on table public.fuel_prices is 'Průměrné ceny paliv v ČR (ČSÚ, týdenní). Zapisuje jen app.process_fuel_prices.';

-- Poslední známé ceny (ČSÚ, 48. týden 2026), aby výpočet fungoval hned; cron je pak drží aktuální.
insert into public.fuel_prices (fuel, price, week) values
  ('diesel', 43.41, '2026-W48'), ('petrol', 38.35, '2026-W48'), ('lpg', 26.32, '2026-W48')
on conflict (fuel) do nothing;

-- Auto: druh paliva s automatickou cenou; null = cenu za litr zadává uživatel.
alter table public.assets
  add column if not exists fuel_type text check (fuel_type is null or fuel_type in ('diesel', 'petrol', 'lpg'));
comment on column public.assets.fuel_type is 'Palivo s automatickou cenou (fuel_prices); null = vlastní cena v fuel_price.';

/**
 * Před uložením auta: u automatického paliva doplní aktuální cenu za litr a z ní (a ze spotřeby)
 * spočítá cenu paliva na 1 km do running_cost. Zaokrouhlení na haléře „půl nahoru“ jako v aplikaci.
 */
create or replace function app.asset_fuel_cost() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.unit <> 'km' then
    new.fuel_type := null; new.fuel_price := null; new.fuel_consumption := null;
    return new;
  end if;
  if new.fuel_type is not null then
    select price into new.fuel_price from public.fuel_prices where fuel = new.fuel_type;
  end if;
  if new.fuel_price is not null and new.fuel_consumption is not null then
    new.running_cost := round(new.fuel_price * new.fuel_consumption / 100, 2);
  end if;
  return new;
end $$;
drop trigger if exists assets_fuel_cost on public.assets;
create trigger assets_fuel_cost before insert or update on public.assets
  for each row execute function app.asset_fuel_cost();

/** Nová cena paliva → přepočítat všechna auta s tímto palivem (trigger výše dopočítá cenu za km). */
create or replace function app.fuel_price_changed() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.assets set fuel_price = new.price, updated_at = now()
  where fuel_type = new.fuel and unit = 'km' and fuel_price is distinct from new.price;
  return null;
end $$;
drop trigger if exists fuel_prices_changed on public.fuel_prices;
create trigger fuel_prices_changed after insert or update of price on public.fuel_prices
  for each row execute function app.fuel_price_changed();

-- ---------------------------------------------------------------------------
-- Stahování z ČSÚ: dotaz (pg_net, asynchronně) a o pár minut později zpracování odpovědi.
-- ---------------------------------------------------------------------------
create table if not exists app.fuel_price_requests (
  id bigint generated always as identity primary key,
  request_id bigint not null,
  requested_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'done', 'error')),
  detail text
);
alter table app.fuel_price_requests enable row level security;

create or replace function app.request_fuel_prices() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare req bigint;
begin
  req := net.http_get(
    url := 'https://data.csu.gov.cz/opendata/sady/CENPHMT/distribuce/csv',
    headers := '{"Accept": "text/csv"}'::jsonb,
    timeout_milliseconds := 30000);
  insert into app.fuel_price_requests (request_id) values (req);
  delete from app.fuel_price_requests where requested_at < now() - interval '60 days';
end $$;

/**
 * Zpracuje stažené CSV: řádky „6621T“ (cena Kč/litr) pro naftu (0722101), Natural 95 (0722201) a LPG (0722301),
 * u každého paliva poslední týden. Cenu přijme jen v rozumném rozsahu a jen novější nebo stejný týden.
 */
create or replace function app.process_fuel_prices() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  resp record;
  n int;
begin
  for r in select * from app.fuel_price_requests where status = 'pending' and requested_at < now() - interval '20 seconds' order by id loop
    select status_code, content into resp from net._http_response where id = r.request_id;
    if not found then
      if r.requested_at < now() - interval '1 hour' then
        update app.fuel_price_requests set status = 'error', detail = 'bez odpovědi' where id = r.id;
      end if;
      continue;
    end if;
    if resp.status_code is distinct from 200 or resp.content is null then
      update app.fuel_price_requests set status = 'error', detail = 'HTTP ' || coalesce(resp.status_code::text, '?') where id = r.id;
      continue;
    end if;
    with lines as (
      select regexp_match(l, '^"[^"]*","6621T","[^"]*","(0722101|0722201|0722301)","[^"]*","CZ","[^"]*","(\d{4}-W\d{2})","(\d{1,3}(?:\.\d{1,2})?)"') m
      from regexp_split_to_table(resp.content, E'\n') l
    ), p as (
      select case m[1] when '0722101' then 'diesel' when '0722201' then 'petrol' else 'lpg' end as fuel, m[2] as week, m[3]::numeric as price
      from lines where m is not null
    ), latest as (
      select distinct on (fuel) fuel, week, price from p where price between 10 and 150 order by fuel, week desc
    ), up as (
      insert into public.fuel_prices as f (fuel, price, week, updated_at)
      select fuel, price, week, now() from latest
      on conflict (fuel) do update set price = excluded.price, week = excluded.week, updated_at = now()
        where excluded.week >= f.week and (excluded.price <> f.price or excluded.week <> f.week)
      returning 1
    )
    select count(*) into n from up;
    update app.fuel_price_requests set status = 'done',
      detail = case when exists (select 1 from regexp_split_to_table(resp.content, E'\n') l where l like '%"6621T"%') then n || ' změn' else 'CSV bez cen' end
    where id = r.id;
  end loop;
end $$;

revoke all on function app.asset_fuel_cost(), app.fuel_price_changed(), app.request_fuel_prices(), app.process_fuel_prices() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('iremeslo-fuel-request', '41 4 * * *', 'select app.request_fuel_prices()');
    perform cron.schedule('iremeslo-fuel-process', '46 4 * * *', 'select app.process_fuel_prices()');
  end if;
end $$;
