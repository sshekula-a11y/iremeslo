-- iŘemeslo – analytika (audit, fáze 6): nabídky, první zakázka, aktivní uživatelé a konverzní poměry v /ssh.
-- Vše přímo z databáze a bez osobních údajů v přehledu (jen počty). Aktivita = den, kdy uživatel otevřel aplikaci.

-- Nabídky v trychtýři (poptávky se po čase mažou i s nabídkami, proto záznam v app.funnel_log).
alter table app.funnel_log drop constraint if exists funnel_log_event_check;
alter table app.funnel_log add constraint funnel_log_event_check
  check (event in ('inquiry_submitted', 'inquiry_confirmed', 'contact_view', 'offer_sent', 'offer_accepted'));

create or replace function app.log_offer_funnel() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    insert into app.funnel_log (at, event, category, region)
    select new.created_at, 'offer_sent', i.category, i.region from app.inquiries i where i.id = new.inquiry_id and not i.is_demo;
  end if;
  if new.status = 'accepted' and (tg_op = 'INSERT' or old.status is distinct from 'accepted') then
    insert into app.funnel_log (at, event, category, region)
    select coalesce(new.decided_at, now()), 'offer_accepted', i.category, i.region from app.inquiries i where i.id = new.inquiry_id and not i.is_demo;
  end if;
  return null;
end $$;
drop trigger if exists inquiry_offers_funnel on app.inquiry_offers;
create trigger inquiry_offers_funnel after insert or update of status on app.inquiry_offers
  for each row execute function app.log_offer_funnel();
revoke all on function app.log_offer_funnel() from public, anon, authenticated;

-- Doplnění nabídek, které už existují (jen jednou).
do $$ begin
  if not exists (select 1 from app.funnel_log where event in ('offer_sent', 'offer_accepted')) then
    insert into app.funnel_log (at, event, category, region)
      select o.created_at, 'offer_sent', i.category, i.region from app.inquiry_offers o join app.inquiries i on i.id = o.inquiry_id where not i.is_demo
      union all
      select coalesce(o.decided_at, o.updated_at), 'offer_accepted', i.category, i.region from app.inquiry_offers o join app.inquiries i on i.id = o.inquiry_id
      where not i.is_demo and o.status = 'accepted';
  end if;
end $$;

-- Aktivní uživatelé: jeden řádek na uživatele a den (web zapisuje po odeslání stránky aplikace).
create table if not exists app.user_activity (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  primary key (user_id, day)
);
create index if not exists user_activity_day_idx on app.user_activity (day);
alter table app.user_activity enable row level security;

create or replace function public.touch_activity() returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into app.user_activity (user_id, day)
  select auth.uid(), (now() at time zone 'Europe/Prague')::date where auth.uid() is not null
  on conflict do nothing
$$;
revoke all on function public.touch_activity() from public, anon;
grant execute on function public.touch_activity() to authenticated;

/**
 * Konverzní přehled po týdnech (posledních 12) a celkem.
 * Zákazníci: poptávky → potvrzené → zobrazené kontakty / nabídky → vybrané nabídky.
 * Řemeslníci: registrace → firmy → první zakázka → aktivované (první vystavená nabídka/faktura) → platící.
 * Aktivní uživatelé: kdo v daném týdnu otevřel aplikaci.
 */
create or replace function public.admin_funnel() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  perform app.require_admin();
  with weeks as (
    select w from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') w
  ), activated as (
    select company_id, min(coalesce(issued_at, created_at)) as at from public.documents
    where number is not null and type in ('quote', 'invoice', 'invoice_non_payer', 'advance') group by company_id
  ), first_job as (
    select company_id, min(created_at) as at from public.jobs group by company_id
  ), paying as (
    select company_id, min(created_at) as at from app.billing_payments group by company_id
  ), rows as (
    select w,
      (select count(*) from app.funnel_log where event = 'inquiry_submitted' and at >= w and at < w + interval '7 days') as inquiries,
      (select count(*) from app.funnel_log where event = 'inquiry_confirmed' and at >= w and at < w + interval '7 days') as confirmed,
      (select count(*) from app.funnel_log where event = 'contact_view' and at >= w and at < w + interval '7 days') as contacts,
      (select count(*) from app.funnel_log where event = 'offer_sent' and at >= w and at < w + interval '7 days') as offers,
      (select count(*) from app.funnel_log where event = 'offer_accepted' and at >= w and at < w + interval '7 days') as accepted,
      (select count(*) from auth.users where created_at >= w and created_at < w + interval '7 days') as signups,
      (select count(*) from public.companies where created_at >= w and created_at < w + interval '7 days') as companies,
      (select count(*) from first_job where at >= w and at < w + interval '7 days') as first_job,
      (select count(*) from activated where at >= w and at < w + interval '7 days') as activated,
      (select count(*) from paying where at >= w and at < w + interval '7 days') as paying,
      (select count(distinct user_id) from app.user_activity where day >= w::date and day < (w + interval '7 days')::date) as active
    from weeks
  )
  select jsonb_build_object(
    'weekly', coalesce((select jsonb_agg(jsonb_build_object('week', w::date, 'inquiries', inquiries, 'confirmed', confirmed,
                 'contacts', contacts, 'offers', offers, 'accepted', accepted, 'signups', signups, 'companies', companies,
                 'first_job', first_job, 'activated', activated, 'paying', paying, 'active', active) order by w) from rows), '[]'::jsonb),
    'total', jsonb_build_object(
      'inquiries', (select count(*) from app.funnel_log where event = 'inquiry_submitted'),
      'confirmed', (select count(*) from app.funnel_log where event = 'inquiry_confirmed'),
      'contacts', (select count(*) from app.funnel_log where event = 'contact_view'),
      'offers', (select count(*) from app.funnel_log where event = 'offer_sent'),
      'accepted', (select count(*) from app.funnel_log where event = 'offer_accepted'),
      'signups', (select count(*) from auth.users),
      'companies', (select count(*) from public.companies),
      'first_job', (select count(*) from first_job),
      'activated', (select count(*) from activated),
      'paying', (select count(*) from paying),
      'active', (select count(distinct user_id) from app.user_activity where day >= (now() at time zone 'Europe/Prague')::date - 29)
    ),
    'active_7d', (select count(distinct user_id) from app.user_activity where day >= (now() at time zone 'Europe/Prague')::date - 6),
    'active_30d', (select count(distinct user_id) from app.user_activity where day >= (now() at time zone 'Europe/Prague')::date - 29),
    'tracking_since', (select min(day) from app.user_activity)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_funnel() from public, anon;
grant execute on function public.admin_funnel() to authenticated;
