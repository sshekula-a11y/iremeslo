-- Mapa webu adresáře řemeslníků: IČO jednoho dílu (po 50 000) jedním dotazem (místo 50 stránek po 1 000 řádcích).
create or replace function public.directory_icos(p_chunk int, p_size int default 50000)
returns text[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(ico order by ico), '{}') from (
    select ico from public.firm_directory where hidden_at is null
    order by ico offset greatest(p_chunk, 0) * least(greatest(p_size, 1), 50000) limit least(greatest(p_size, 1), 50000)
  ) t;
$$;
revoke all on function public.directory_icos(int, int) from public;
grant execute on function public.directory_icos(int, int) to anon, authenticated;
