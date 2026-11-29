-- iŘemeslo – rok výroby stroje / auta (informace a kontrola, kolik let bude mít na konci odpisu).
alter table public.assets
  add column if not exists year_made smallint check (year_made is null or year_made between 1950 and 2100);
comment on column public.assets.year_made is 'Rok výroby (r. v.); jen informace a kontrola stáří na konci odpisu.';
