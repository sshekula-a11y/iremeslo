-- Stránkování seznamu okresu bez hlubokého OFFSETu (Praha: přes 600 stran, pomalý disk → časový limit dotazu).
-- Každá firma má pořadí v okrese (podle názvu a IČO); strana N = pořadí (N-1)*100+1 … N*100.
-- Po každém importu dat spustit: call app_directory_renumber_all();  (skryté firmy nechávají v pořadí mezeru)
alter table public.firm_directory add column if not exists pos int;
create index if not exists firm_directory_okres_pos on public.firm_directory (okres, pos);

create or replace function public.app_directory_renumber()
returns void language sql volatile security definer set search_path = public, pg_temp as $$
  update public.firm_directory f set pos = r.rn
  from (select ico, row_number() over (partition by okres order by name, ico)::int as rn from public.firm_directory) r
  where r.ico = f.ico and f.pos is distinct from r.rn;
$$;
revoke all on function public.app_directory_renumber() from public, anon, authenticated;

-- Počet stran okresu (podle nejvyššího pořadí; nové firmy bez pořadí se do seznamu dostanou po přečíslování).
create or replace function public.directory_okres_last(p_okres text)
returns int language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(max(pos), 0) from public.firm_directory where okres = p_okres;
$$;
revoke all on function public.directory_okres_last(text) from public;
grant execute on function public.directory_okres_last(text) to anon, authenticated;

-- Přečíslování po okresech s potvrzením po každém (velký UPDATE v jedné transakci nedoběhne). Spustit z psql
-- (ne přes SQL editor/MCP, ty běží v transakci a COMMIT v proceduře odmítnou – tam po dávkách okresů):
--   call app_directory_renumber_all();
create or replace procedure public.app_directory_renumber_all()
language plpgsql security definer set search_path = public, pg_temp as $$
declare o text;
begin
  for o in select distinct okres from public.firm_directory order by 1 loop
    update public.firm_directory f set pos = r.rn
    from (select ico, row_number() over (order by name, ico)::int as rn from public.firm_directory where okres = o) r
    where r.ico = f.ico and f.pos is distinct from r.rn;
    commit;
  end loop;
end $$;
revoke all on procedure public.app_directory_renumber_all() from public, anon, authenticated;
