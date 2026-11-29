-- iŘemeslo – ojeté auto nebo stroj: kolik už bylo najeto / odpracováno při koupi.
-- Odpis se pak rozpočítá jen na zbývající životnost (lifetime_units − used_at_purchase), takže vyjde vyšší na km.
alter table public.assets
  add column if not exists used_at_purchase integer check (used_at_purchase is null or used_at_purchase >= 0);
alter table public.assets drop constraint if exists assets_used_below_lifetime;
alter table public.assets add constraint assets_used_below_lifetime
  check (used_at_purchase is null or used_at_purchase < lifetime_units);
comment on column public.assets.used_at_purchase is 'Ojeté: najeto km / odpracováno hodin či dní při koupi; null = koupeno nové.';
