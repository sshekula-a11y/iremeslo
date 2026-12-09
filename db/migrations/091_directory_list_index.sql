-- Seznam okresu (/adresar/<okres>?strana=N) řadí podle názvu a IČO – index se stejným pořadím,
-- ať hluboké stránky (Praha má přes 600 stran) nenarazí na časový limit dotazu.
create index if not exists firm_directory_okres_name_ico on public.firm_directory (okres, name, ico) where hidden_at is null;
