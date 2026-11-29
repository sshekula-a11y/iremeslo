-- iŘemeslo – auto: místo ručně zadané ceny paliva na 1 km se zadá cena paliva za litr a spotřeba na 100 km.
-- running_cost (Kč/km) se z nich dopočítá při uložení; oba údaje se pamatují kvůli úpravám.
alter table public.assets
  add column if not exists fuel_price numeric(8,2) check (fuel_price is null or fuel_price >= 0),
  add column if not exists fuel_consumption numeric(6,2) check (fuel_consumption is null or (fuel_consumption > 0 and fuel_consumption <= 200));
comment on column public.assets.fuel_price is 'Cena paliva v Kč za litr (jen u aut počítaných za km).';
comment on column public.assets.fuel_consumption is 'Spotřeba v litrech na 100 km; running_cost = fuel_price × fuel_consumption / 100.';
