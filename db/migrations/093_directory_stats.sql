-- Adresář celé ČR (341 tis. firem): počty po okresech předpočítané (agregace přes celou tabulku se na malém
-- stroji nevejde do limitu dotazu návštěvníka) a mapa webu po okresech podle pořadí (rychlý index, žádný hluboký OFFSET).
create table if not exists public.firm_directory_okres (
  okres text primary key,
  n int not null default 0,
  last int not null default 0
);
alter table public.firm_directory_okres enable row level security;
drop policy if exists firm_directory_okres_read on public.firm_directory_okres;
create policy firm_directory_okres_read on public.firm_directory_okres for select to anon, authenticated using (true);
grant select on public.firm_directory_okres to anon, authenticated;
revoke insert, update, delete on public.firm_directory_okres from anon, authenticated;

-- Po importu a přečíslování: select app_directory_recount();
create or replace function public.app_directory_recount() returns void
language sql volatile security definer set search_path = public, pg_temp as $$
  insert into public.firm_directory_okres (okres, n, last)
  select okres, count(*) filter (where hidden_at is null), coalesce(max(pos), 0) from public.firm_directory group by okres
  on conflict (okres) do update set n = excluded.n, last = excluded.last;
  delete from public.firm_directory_okres o where not exists (select 1 from public.firm_directory f where f.okres = o.okres);
$$;
revoke all on function public.app_directory_recount() from public, anon, authenticated;

create or replace function public.directory_counts()
returns table (okres text, n bigint) language sql stable security definer set search_path = public, pg_temp as $$
  select okres, n::bigint from public.firm_directory_okres;
$$;

create or replace function public.hide_directory_firm(p_ico text)
returns boolean language sql volatile security definer set search_path = public, pg_temp as $$
  with h as (
    update public.firm_directory set hidden_at = now(), updated_at = now()
    where ico = p_ico and hidden_at is null
    returning okres
  ), c as (
    update public.firm_directory_okres o set n = greatest(o.n - 1, 0) from h where o.okres = h.okres returning true
  )
  select exists (select 1 from h);
$$;

-- Mapa webu: jeden okres, část po p_size podle pořadí.
create or replace function public.directory_icos_okres(p_okres text, p_part int, p_size int default 45000)
returns text[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(ico order by pos), '{}') from public.firm_directory
  where okres = p_okres and hidden_at is null
    and pos > greatest(p_part, 0) * least(greatest(p_size, 1), 50000)
    and pos <= (greatest(p_part, 0) + 1) * least(greatest(p_size, 1), 50000);
$$;
revoke all on function public.directory_icos_okres(text, int, int) from public;
grant execute on function public.directory_icos_okres(text, int, int) to anon, authenticated;

-- Stará mapa s hlubokým OFFSETem už návštěvníkům nepatří.
revoke all on function public.directory_icos(int, int) from anon, authenticated;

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
  perform public.app_directory_recount();
end $$;
revoke all on procedure public.app_directory_renumber_all() from public, anon, authenticated;

-- Fyzicky seřadit podle okresu a pořadí (čtení jednoho okresu za studena = souvislé bloky). Po importu zopakovat:
cluster public.firm_directory using firm_directory_okres_pos;
analyze public.firm_directory;
