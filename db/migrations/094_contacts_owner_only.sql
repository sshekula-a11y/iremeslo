-- Kontakt na zákazníka vidí jen majitel firmy (pravidlo majitele platformy):
-- pozvaní členové (Kancelář, Pracovník) neuvidí kontakt z poptávky, kontakt u vybrané nabídky ani telefon zákazníka u zakázky.

/** Uživatel je majitelem (ne pozvaným členem) firmy s IČO ověřeným v ARES. */
create or replace function app.owns_verified_company(p_user uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.memberships m join public.companies c on c.id = m.company_id
    where m.user_id = p_user and m.role = 'owner' and c.ico_verified_at is not null
  )
$$;
revoke all on function app.owns_verified_company(uuid) from public, anon, authenticated;

create or replace function public.inquiry_contact(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  i app.inquiries%rowtype;
  lim int;
begin
  if uid is null then raise exception 'kontakt vidí jen přihlášení řemeslníci' using errcode = '42501'; end if;
  if not app.email_verified(uid) then raise exception 'nejprve potvrďte svůj e-mail' using errcode = '42501'; end if;
  if not app.has_verified_company(uid) then raise exception 'kontakt vidí jen firmy s IČO ověřeným v ARES' using errcode = '42501'; end if;
  if not app.owns_verified_company(uid) then raise exception 'kontakt na zákazníka vidí jen majitel firmy' using errcode = '42501'; end if;
  select * into i from app.inquiries where id = p_id and status = 'open' and expires_at >= now();
  if not found then raise exception 'poptávka už není aktivní' using errcode = 'P0002'; end if;
  if not exists (select 1 from app.inquiry_contact_views where inquiry_id = p_id and user_id = uid) then
    if (select count(*) from app.inquiry_contact_views where user_id = uid and viewed_at > now() - interval '1 day') >= 50 then
      raise exception 'dnes jste zobrazili už 50 kontaktů, zkuste to zítra' using errcode = '53400';
    end if;
    lim := app.contact_limit(uid);
    if lim is not null and (select count(*) from app.inquiry_contact_views
                            where user_id = uid and viewed_at >= date_trunc('month', now() at time zone 'Europe/Prague') at time zone 'Europe/Prague') >= lim then
      raise exception 'tento měsíc jste zobrazili už % kontaktů – neomezeně v tarifu Profi', lim using errcode = '53400';
    end if;
    insert into app.inquiry_contact_views (inquiry_id, user_id) values (p_id, uid);
  end if;
  return jsonb_build_object('name', i.contact_name, 'phone', i.contact_phone, 'email', i.contact_email,
                            'street', i.street, 'city', i.city, 'zip', i.zip);
end $$;

revoke all on function public.inquiry_contact(uuid) from public, anon;
grant execute on function public.inquiry_contact(uuid) to authenticated;


/** Pro web: co přihlášenému chybí ke kontaktům (potvrzený e-mail, firma, ověření IČO, role majitele). */
create or replace function public.my_contact_access() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'email_verified', app.email_verified(auth.uid()),
    'has_company', exists (select 1 from public.memberships m where m.user_id = auth.uid() and m.role in ('owner', 'office')),
    'verified', app.has_verified_company(auth.uid()),
    'owner', app.owns_verified_company(auth.uid()),
    'pending', exists (select 1 from public.memberships m join app.ares_checks a on a.company_id = m.company_id
                       where m.user_id = auth.uid() and a.status = 'pending'),
    'not_found', exists (select 1 from public.memberships m join app.ares_checks a on a.company_id = m.company_id
                         where m.user_id = auth.uid() and a.status in ('not_found', 'error'))
  )
  where auth.uid() is not null
$$;

create or replace function public.my_offers(p_company uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.is_staff(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', o.id, 'inquiry_id', i.id, 'title', i.title, 'city', i.city, 'category', i.category,
      'quantity', i.quantity, 'unit', i.unit, 'description', i.description, 'term', i.term,
      'inquiry_status', case when i.status = 'open' and i.expires_at < now() then 'expired' else i.status end,
      'price', o.price, 'vat_note', o.vat_note, 'start_date', o.start_date, 'duration', o.duration, 'status', o.status,
      'created_at', o.created_at, 'decided_at', o.decided_at, 'valid_until', o.valid_until,
      'contact', case when o.status = 'accepted' and app.is_owner(p_company) then jsonb_build_object('name', i.contact_name, 'phone', i.contact_phone,
                       'email', i.contact_email, 'street', i.street, 'city', i.city, 'zip', i.zip) end)
      order by o.created_at desc)
    from app.inquiry_offers o join app.inquiries i on i.id = o.inquiry_id
    where o.company_id = p_company and o.status <> 'withdrawn'), '[]'::jsonb);
end $$;
revoke all on function public.my_offers(uuid) from public, anon;
grant execute on function public.my_offers(uuid) to authenticated;

-- Pracovník u svých zakázek: adresa a termín ano, jméno a telefon zákazníka ne (sloupce zůstávají kvůli kompatibilitě, vždy prázdné).
create or replace function public.worker_jobs()
returns table (
  id uuid, company_id uuid, number text, title text, status text, site_address text, map_url text,
  date_from date, date_to date, time_from time, time_to time, note text, client_name text, client_phone text
)
language sql stable security definer set search_path = public, pg_temp as $$
  select j.id, j.company_id, j.number, j.title, j.status, j.site_address, j.map_url,
         j.date_from, j.date_to, j.time_from, j.time_to, j.note, null::text, null::text
  from public.jobs j
  where auth.uid() is not null and app.is_assigned(j.company_id, j.id)
  order by j.date_from nulls last
$$;
revoke all on function public.worker_jobs() from public, anon;
grant execute on function public.worker_jobs() to authenticated;
