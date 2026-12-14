-- Administrace → Uživatelé: u každého uživatele i stav potvrzení e-mailu (aktivace ručně přímo v seznamu)
-- a tarif jeho firem (odkaz na změnu tarifu v detailu firmy). Mění se návratový typ → drop + create.
drop function if exists public.admin_users(text);

create function public.admin_users(p_search text default '')
returns table (id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz, banned boolean, is_admin boolean,
               unverified boolean, companies jsonb)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.require_admin();
  return query
  select u.id, u.email::text, u.created_at, u.last_sign_in_at, coalesce(u.banned_until > now(), false),
    exists (select 1 from app.platform_admins a where a.user_id = u.id),
    exists (select 1 from app.unverified_users v where v.user_id = u.id),
    (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'role', m.role,
              'plan', p.name, 'status', s.status, 'period_end', s.period_end, 'read_only', c.read_only)), '[]'::jsonb)
       from public.memberships m join public.companies c on c.id = m.company_id
       left join public.subscriptions s on s.company_id = c.id
       left join public.plans p on p.id = s.plan_id
       where m.user_id = u.id)
  from auth.users u
  where coalesce(p_search, '') = '' or u.email ilike '%' || p_search || '%'
  order by u.created_at desc nulls last
  limit 500;
end $$;

revoke all on function public.admin_users(text) from public, anon;
grant execute on function public.admin_users(text) to authenticated;
