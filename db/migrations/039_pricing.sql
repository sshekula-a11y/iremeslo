-- iŘemeslo – nový ceník: Start 249 Kč, Profi 499 Kč, Firma 990 Kč měsíčně bez DPH (ročně 10× měsíční cena).
-- Start: 1 uživatel, 15 kontaktů z poptávek měsíčně, upozornění denním souhrnem, 20 čtení účtenek AI měsíčně.
-- Profi: do 5 uživatelů, neomezené kontakty, okamžitá upozornění, sklad, stroje a auta, ziskovost, pracovníci
--        v aplikaci, 100 čtení účtenek. Firma: navíc bez limitu uživatelů, 300 čtení účtenek, přednostní podpora.
-- Zkušební období (30 dní) a dřívější tarify (beta, základní, bez limitu) mají vše – nikomu se nic nebere.
-- Limity hlídá databáze (nejde je obejít z prohlížeče).

alter table public.plans
  add column if not exists features text[] not null default array['stock','assets','profit','workers','instant_alerts','priority'],
  add column if not exists contacts_month int,
  add column if not exists ai_receipts_month int;

insert into public.plans (id, name, max_users, max_active_jobs_per_month, price_month, price_year, is_public, sort, features, contacts_month, ai_receipts_month) values
  ('start', 'Start', 1, null, 249, 2490, true, 10, array[]::text[], 15, 20),
  ('profi', 'Profi', 5, null, 499, 4990, true, 11, array['stock','assets','profit','workers','instant_alerts'], null, 100),
  ('firma', 'Firma', null, null, 990, 9900, true, 12, array['stock','assets','profit','workers','instant_alerts','priority'], null, 300)
on conflict (id) do update set name = excluded.name, max_users = excluded.max_users, price_month = excluded.price_month,
  price_year = excluded.price_year, is_public = excluded.is_public, sort = excluded.sort, features = excluded.features,
  contacts_month = excluded.contacts_month, ai_receipts_month = excluded.ai_receipts_month;
update public.plans set is_public = false where id in ('zakladni', 'bez_limitu', 'beta');

/** Má firma ve svém tarifu danou funkci? Bez předplatného, ve zkušebním období a u starých tarifů vše. */
create or replace function app.plan_has(p_company uuid, p_feature text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select p_feature = any (p.features) from public.subscriptions s join public.plans p on p.id = s.plan_id
                   where s.company_id = p_company), true)
$$;

/** Měsíční limit kontaktů z poptávek pro uživatele: null = bez limitu (stačí jedna firma s neomezeným tarifem). */
create or replace function app.contact_limit(p_user uuid) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select case when bool_or(p.contacts_month is null or s.company_id is null) then null else max(p.contacts_month) end
  from public.memberships m
  left join public.subscriptions s on s.company_id = m.company_id
  left join public.plans p on p.id = s.plan_id
  where m.user_id = p_user
$$;

/** Limit AI čtení účtenek: z tarifu, jinak z nastavení administrace. */
create or replace function app.ai_limit(p_company uuid, p_kind text) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select case when p_kind = 'receipt' then coalesce(
           (select p.ai_receipts_month from public.subscriptions s join public.plans p on p.id = s.plan_id where s.company_id = p_company),
           app.setting('ai_receipts_month')::int, 0)
         else coalesce(app.setting('ai_chat_month')::int, 0) end
$$;
revoke all on function app.plan_has(uuid, text), app.contact_limit(uuid), app.ai_limit(uuid, text) from public, anon, authenticated;
grant execute on function app.plan_has(uuid, text) to authenticated; -- volá se z pravidel přístupu (RLS)

create or replace function public.ai_quota(p_company uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.is_staff(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  return jsonb_build_object(
    'receipts_used', app.ai_used(p_company, 'receipt'), 'receipts_limit', app.ai_limit(p_company, 'receipt'),
    'chat_used', app.ai_used(p_company, 'chat'), 'chat_limit', app.ai_limit(p_company, 'chat'));
end $$;
revoke all on function public.ai_quota(uuid) from public, anon;
grant execute on function public.ai_quota(uuid) to authenticated;

create or replace function public.ai_reserve(p_company uuid, p_kind text) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  lim int := app.ai_limit(p_company, p_kind);
  rid bigint;
begin
  if p_kind not in ('receipt', 'chat') then raise exception 'neznámý druh' using errcode = '22023'; end if;
  if not app.can_write(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('ai:' || p_company::text || p_kind));
  if app.ai_used(p_company, p_kind) >= lim then raise exception 'vyčerpaný měsíční limit AI' using errcode = 'P0001'; end if;
  insert into app.ai_usage (company_id, user_id, kind) values (p_company, auth.uid(), p_kind) returning id into rid;
  return rid;
end $$;
revoke all on function public.ai_reserve(uuid, text) from public, anon;
grant execute on function public.ai_reserve(uuid, text) to authenticated;

/** Stav předplatného pro aplikaci – navíc tarif, jeho funkce a limity. */
create or replace function public.my_subscription(p_company uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when app.is_member(p_company) then (
    select jsonb_build_object('plan_id', s.plan_id, 'plan_name', p.name, 'status', s.status, 'period_end', s.period_end,
      'ok', app.subscription_ok(p_company), 'grace_days', app.grace_days(),
      'features', to_jsonb(p.features), 'max_users', p.max_users, 'contacts_month', p.contacts_month)
    from public.subscriptions s left join public.plans p on p.id = s.plan_id where s.company_id = p_company) end
$$;
revoke all on function public.my_subscription(uuid) from public, anon;
grant execute on function public.my_subscription(uuid) to authenticated;

-- Sklad a stroje: nové položky jen v tarifu, který je obsahuje (stávající data zůstávají vidět i upravitelná).
drop policy if exists stock_items_staff_insert on public.stock_items;
create policy stock_items_staff_insert on public.stock_items for insert
  with check (app.can_write(company_id) and qty = 0 and app.plan_has(company_id, 'stock'));
drop policy if exists assets_staff_insert on public.assets;
create policy assets_staff_insert on public.assets for insert
  with check (app.can_write(company_id) and app.plan_has(company_id, 'assets'));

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

create or replace function public.invite_member(p_company uuid, p_email text, p_role text, p_employee uuid default null) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  token text := encode(gen_random_bytes(32), 'hex');
  firm text;
  emp text;
  inviter text;
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
  sent boolean;
begin
  if not app.is_owner(p_company) then raise exception 'zvát může jen majitel firmy' using errcode = '42501'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then raise exception 'neplatný e-mail' using errcode = '22023'; end if;
  if p_role not in ('office', 'worker') then raise exception 'neznámá role' using errcode = '22023'; end if;
  if p_employee is not null and not exists (select 1 from public.employees where id = p_employee and company_id = p_company) then
    raise exception 'zaměstnanec nepatří k firmě' using errcode = '22023';
  end if;
  if exists (select 1 from public.memberships m join auth.users u on u.id = m.user_id where m.company_id = p_company and lower(u.email) = v_email) then
    raise exception 'tento e-mail už do firmy patří' using errcode = '23505';
  end if;
  if (select count(*) from public.invitations where company_id = p_company and created_at > now() - interval '1 day') >= 30 then
    raise exception 'dnes už bylo odesláno příliš mnoho pozvánek' using errcode = '53400';
  end if;
  if p_role = 'worker' and not app.plan_has(p_company, 'workers') then
    raise exception 'pracovníky v aplikaci má tarif Profi a Firma' using errcode = '42501';
  end if;
  perform app.check_user_limit(p_company);
  delete from public.invitations where company_id = p_company and email = v_email and accepted_at is null;
  insert into public.invitations (company_id, email, role, token_hash, invited_by, employee_id)
  values (p_company, v_email, p_role, encode(digest(token, 'sha256'), 'hex'), auth.uid(), p_employee);

  select name into firm from public.companies where id = p_company;
  select name into emp from public.employees where id = p_employee;
  select email into inviter from auth.users where id = auth.uid();
  sent := app.send_email(v_email, firm || ' vás zve do aplikace iRemeslo.cz', app.email_layout('Pozvánka do firmy ' || app.html_escape(firm),
    '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#556273">'
    || 'Dobrý den,<br>' -- bez jména: v 1. pádě („Dobrý den, Tomáš“) by oslovení znělo nečesky
    || app.html_escape(coalesce(inviter, 'majitel firmy')) || ' vás zve do firmy <strong style="color:#05264c">' || app.html_escape(firm) || '</strong> v aplikaci iRemeslo.cz.</p>'
    || '<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#556273">'
    || case p_role when 'worker' then 'Uvidíte své zakázky, termíny a adresy prací – na telefonu i počítači. Ceny ani zisk neuvidíte.'
                   else 'Budete moct spravovat zakázky, zákazníky a doklady firmy.' end || '</p>'
    || '<p style="margin:0 0 24px"><a href="' || site || '/pozvanka?t=' || token || '" style="display:inline-block;background:#fe820d;color:#05264c;'
    || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Přijmout pozvánku</a></p>'
    || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Pozvánka platí 7 dní. Přihlaste se, nebo si zdarma vytvořte účet '
    || 's tímto e-mailem (' || app.html_escape(v_email) || '). Pokud pozvánku nečekáte, e-mail ignorujte.</p>'), 'invitation');
  return jsonb_build_object('ok', true, 'email_sent', sent);
end $$;
revoke all on function public.invite_member(uuid, text, text, uuid) from public, anon;
grant execute on function public.invite_member(uuid, text, text, uuid) to authenticated;

create or replace function app.process_inquiry_alerts(p_frequency text) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
  r record;
  sent int := 0;
  items text;
  n int;
  token text;
begin
  for r in
    with cand as (
      select i.id, i.category, i.region, i.title, i.city, i.term, i.term_date, coalesce(i.confirmed_at, i.created_at) as at
      from app.inquiries i
      where i.status = 'open' and not i.is_demo and i.expires_at >= now()
        and coalesce(i.confirmed_at, i.created_at) >= now() - case when p_frequency = 'daily' then interval '2 days' else interval '3 days' end
    ), firms as (
      select c.id as company_id, c.name, coalesce(s.regions, '{}') as regions,
             (select u.email from public.memberships m join auth.users u on u.id = m.user_id
              where m.company_id = c.id and m.role = 'owner' and app.email_verified(u.id) order by m.created_at limit 1) as email
      from public.companies c
      left join public.inquiry_alert_settings s on s.company_id = c.id
      where c.ico_verified_at is not null and not c.read_only and app.subscription_ok(c.id)
        and coalesce(s.enabled, true)
        -- tarif Start: upozornění jen denním souhrnem (okamžitá od tarifu Profi)
        and (case when app.plan_has(c.id, 'instant_alerts') then coalesce(s.frequency, 'instant') else 'daily' end) = p_frequency
    ), matches as (
      select f.company_id, f.name, f.email, x.*
      from firms f
      join cand x on exists (select 1 from public.company_professions cp join public.professions p on p.slug = cp.profession_slug
                              where cp.company_id = f.company_id and p.category = x.category)
                 and (cardinality(f.regions) = 0 or x.region is null or x.region = any (f.regions))
      where f.email is not null
        and not exists (select 1 from app.inquiry_alerts_sent a where a.company_id = f.company_id and a.inquiry_id = x.id)
    )
    select company_id, name, email, array_agg(id order by at desc) as ids, count(*)::int as cnt
    from matches group by company_id, name, email
  loop
    n := least(r.cnt, 15);
    select string_agg(
             '<tr><td style="padding:12px 0;border-top:1px solid #dfe4eb">'
             || '<a href="' || site || '/poptavky/' || i.id || '" style="color:#05264c;font-size:16px;font-weight:700;text-decoration:none">' || app.html_escape(i.title) || '</a>'
             || '<div style="margin-top:4px;font-size:14px;color:#556273">' || app.html_escape(app.inquiry_category_label(i.category)) || ' · ' || app.html_escape(i.city)
             || coalesce(' · ' || app.region_label(i.region), '')
             || case i.term when 'asap' then ' · ihned' when 'month' then ' · do měsíce' when 'quarter' then ' · do 3 měsíců'
                             when 'date' then coalesce(' · od ' || to_char(i.term_date, 'FMDD. FMMM. YYYY'), '') else ' · termín dohodou' end
             || '</div></td></tr>', '' order by coalesce(i.confirmed_at, i.created_at) desc)
      into items
      from app.inquiries i where i.id = any (r.ids[1:n]);

    insert into public.inquiry_alert_settings (company_id) values (r.company_id) on conflict (company_id) do nothing;
    select s.unsubscribe_token into token from public.inquiry_alert_settings s where s.company_id = r.company_id;

    perform app.send_email(r.email,
      case when r.cnt = 1 then 'Nová poptávka ve vašem oboru' else r.cnt || ' nové poptávky ve vašem oboru' end,
      app.email_layout(case when r.cnt = 1 then 'Nová poptávka pro vás' else 'Nové poptávky pro vás' end,
        '<p style="margin:0 0 8px;font-size:16px;line-height:1.5;color:#556273">Zákazníci hledají řemeslníka ve vašem oboru. Ozvěte se jako první – kontakt zobrazíte v detailu poptávky.</p>'
        || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px">' || items || '</table>'
        || case when r.cnt > n then '<p style="margin:0 0 16px;font-size:14px;color:#556273">… a ' || (r.cnt - n) || ' dalších.</p>' else '' end
        || '<p style="margin:0 0 24px"><a href="' || site || '/poptavky?moje=1" style="display:inline-block;background:#fe820d;color:#05264c;'
        || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Zobrazit poptávky</a></p>'
        || '<p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#556273">Upozornění dostáváte jako ' || app.html_escape(r.name)
        || ' podle profesí firmy. <a href="' || site || '/app/nastaveni#upozorneni" style="color:#b4540a">Změnit obory, kraje nebo frekvenci</a> · '
        || '<a href="' || site || '/upozorneni/odhlasit?t=' || token || '" style="color:#b4540a">Odhlásit upozornění</a></p>'),
      'inquiry_alert');

    insert into app.inquiry_alerts_sent (company_id, inquiry_id)
    select r.company_id, unnest(r.ids) on conflict do nothing;
    sent := sent + 1;
  end loop;
  return sent;
end $$;
revoke all on function app.process_inquiry_alerts(text) from public, anon, authenticated;
