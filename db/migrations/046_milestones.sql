-- iŘemeslo – měření aktivace firem a předplatného (etapa 8).
--
-- app.company_milestones: kdy firma poprvé udělala důležitý krok (založení, první kalkulace/zakázka,
-- první nabídka, první odeslaná nabídka, první přijatá nabídka, první faktura, první platba).
-- Zapisují triggery, takže čísla platí i bez souhlasu s cookies a nezmizí, když firma doklad
-- nebo zakázku později smaže. Bez osobních údajů: jen firma, událost, čas.
--
-- app.subscription_log: každá změna tarifu nebo stavu předplatného (aktivace, změna tarifu, zrušení).
-- Obě tabulky jsou pod RLS bez pravidel – čtou je jen funkce provozovatele.

create table if not exists app.company_milestones (
  company_id uuid not null,
  event text not null check (event in ('company_created', 'first_job', 'first_quote', 'first_quote_sent',
    'first_quote_accepted', 'first_invoice', 'first_payment')),
  at timestamptz not null default now(),
  primary key (company_id, event)
);
create index if not exists company_milestones_event_at on app.company_milestones (event, at);
alter table app.company_milestones enable row level security;
comment on table app.company_milestones is 'První důležité kroky firmy (aktivace). Bez cizího klíče: historie zůstane i po smazání firmy.';

create or replace function app.milestone(p_company uuid, p_event text, p_at timestamptz default now()) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into app.company_milestones (company_id, event, at) values (p_company, p_event, coalesce(p_at, now()))
  on conflict (company_id, event) do update set at = least(app.company_milestones.at, excluded.at)
$$;

create or replace function app.milestone_trigger() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_table_name = 'companies' then
    perform app.milestone(new.id, 'company_created', new.created_at);
  elsif tg_table_name = 'jobs' then
    perform app.milestone(new.company_id, 'first_job', new.created_at);
  elsif tg_table_name = 'documents' then
    if new.number is not null and (tg_op = 'INSERT' or old.number is null) then
      if new.type = 'quote' then
        perform app.milestone(new.company_id, 'first_quote', now());
      elsif new.type in ('invoice', 'invoice_non_payer') then
        perform app.milestone(new.company_id, 'first_invoice', now());
      end if;
    end if;
  elsif tg_table_name = 'quote_links' then
    perform app.milestone(new.company_id, 'first_quote_sent', new.created_at);
  elsif tg_table_name = 'quote_decisions' then
    if new.decision = 'accepted' then
      perform app.milestone(new.company_id, 'first_quote_accepted', new.decided_at);
    end if;
  elsif tg_table_name = 'billing_payments' then
    perform app.milestone(new.company_id, 'first_payment', new.created_at);
  end if;
  return null;
end $$;

drop trigger if exists companies_milestone on public.companies;
create trigger companies_milestone after insert on public.companies for each row execute function app.milestone_trigger();
drop trigger if exists jobs_milestone on public.jobs;
create trigger jobs_milestone after insert on public.jobs for each row execute function app.milestone_trigger();
drop trigger if exists documents_milestone on public.documents;
create trigger documents_milestone after insert or update of number on public.documents for each row execute function app.milestone_trigger();
drop trigger if exists quote_links_milestone on app.quote_links;
create trigger quote_links_milestone after insert on app.quote_links for each row execute function app.milestone_trigger();
drop trigger if exists quote_decisions_milestone on app.quote_decisions;
create trigger quote_decisions_milestone after insert on app.quote_decisions for each row execute function app.milestone_trigger();
drop trigger if exists billing_payments_milestone on app.billing_payments;
create trigger billing_payments_milestone after insert on app.billing_payments for each row execute function app.milestone_trigger();

-- Doplnění z dat, která už existují (opakované spuštění nic nezdvojí).
insert into app.company_milestones (company_id, event, at)
select company_id, event, min(at) from (
  select id as company_id, 'company_created' as event, created_at as at from public.companies
  union all select company_id, 'first_job', created_at from public.jobs
  union all select company_id, 'first_quote', coalesce(issued_at, created_at) from public.documents where number is not null and type = 'quote'
  union all select company_id, 'first_invoice', coalesce(issued_at, created_at) from public.documents where number is not null and type in ('invoice', 'invoice_non_payer')
  union all select company_id, 'first_quote_sent', created_at from app.quote_links
  union all select company_id, 'first_quote_accepted', decided_at from app.quote_decisions where decision = 'accepted'
  union all select company_id, 'first_payment', created_at from app.billing_payments
) x group by company_id, event
on conflict (company_id, event) do nothing;

-- ---------------------------------------------------------------------------
-- Historie předplatného
-- ---------------------------------------------------------------------------
create table if not exists app.subscription_log (
  id bigint generated always as identity primary key,
  company_id uuid not null,
  at timestamptz not null default now(),
  plan_from text,
  plan_to text not null,
  status_from text,
  status_to text not null,
  kind text not null check (kind in ('start', 'activation', 'upgrade', 'downgrade', 'cancel', 'other'))
);
create index if not exists subscription_log_at on app.subscription_log (at);
alter table app.subscription_log enable row level security;
comment on table app.subscription_log is 'Změny tarifu a stavu předplatného. Aktivace = přechod na placený aktivní tarif; zrušení = konec placeného tarifu.';

create or replace function app.log_subscription() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  price_from numeric; price_to numeric; paid_from boolean; paid_to boolean; k text;
begin
  if tg_op = 'UPDATE' and new.plan_id is not distinct from old.plan_id and new.status is not distinct from old.status then
    return null;
  end if;
  select price_month into price_to from public.plans where id = new.plan_id;
  paid_to := coalesce(price_to, 0) > 0 and new.status = 'active';
  if tg_op = 'INSERT' then
    k := case when paid_to then 'activation' else 'start' end;
  else
    select price_month into price_from from public.plans where id = old.plan_id;
    paid_from := coalesce(price_from, 0) > 0 and old.status = 'active';
    k := case
      when paid_to and not paid_from then 'activation'
      when paid_from and not paid_to then 'cancel'
      when paid_from and paid_to and price_to > price_from then 'upgrade'
      when paid_from and paid_to and price_to < price_from then 'downgrade'
      else 'other' end;
  end if;
  insert into app.subscription_log (company_id, plan_from, plan_to, status_from, status_to, kind)
  values (new.company_id, case when tg_op = 'UPDATE' then old.plan_id end, new.plan_id,
          case when tg_op = 'UPDATE' then old.status end, new.status, k);
  return null;
end $$;

drop trigger if exists subscriptions_log on public.subscriptions;
create trigger subscriptions_log after insert or update of plan_id, status on public.subscriptions
  for each row execute function app.log_subscription();

revoke all on function app.milestone(uuid, text, timestamptz), app.milestone_trigger(), app.log_subscription() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Přehled pro provozovatele
-- ---------------------------------------------------------------------------
/**
 * Aktivace firem po kohortách (týden založení firmy, posledních 12 týdnů): kolik firem došlo ke kterému kroku
 * (celkem a do 7 dnů od založení), medián doby do prvního kroku, události po týdnech a změny předplatného.
 */
create or replace function public.admin_activation() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  perform app.require_admin();
  with weeks as (
    select w from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') w
  ), created as (
    select company_id, at from app.company_milestones where event = 'company_created'
  ), m as (
    select c.company_id, c.at as created_at, x.event, x.at, x.at - c.at as took
    from created c join app.company_milestones x on x.company_id = c.company_id and x.event <> 'company_created'
  ), cohorts as (
    select w,
      (select count(*) from created where at >= w and at < w + interval '7 days') as companies,
      (select jsonb_object_agg(event, jsonb_build_object('all', n_all, 'd7', n_7)) from (
         select event, count(*) as n_all, count(*) filter (where took <= interval '7 days') as n_7
         from m where created_at >= w and created_at < w + interval '7 days' group by event) e) as reached
    from weeks
  ), weekly as (
    select w,
      (select jsonb_object_agg(event, n) from (
         select event, count(*) as n from app.company_milestones where at >= w and at < w + interval '7 days' group by event) e) as events,
      (select jsonb_object_agg(kind, n) from (
         select kind, count(*) as n from app.subscription_log where at >= w and at < w + interval '7 days' and kind <> 'other' group by kind) s) as subs
    from weeks
  )
  select jsonb_build_object(
    'cohorts', (select jsonb_agg(jsonb_build_object('week', w::date, 'companies', companies, 'reached', coalesce(reached, '{}'::jsonb)) order by w) from cohorts),
    'weekly', (select jsonb_agg(jsonb_build_object('week', w::date, 'events', coalesce(events, '{}'::jsonb), 'subs', coalesce(subs, '{}'::jsonb)) order by w) from weekly),
    'median_hours', (select jsonb_object_agg(event, h) from (
       select event, round((extract(epoch from percentile_cont(0.5) within group (order by took)) / 3600)::numeric, 1) as h
       from m where took >= interval '0' group by event) t),
    'totals', (select jsonb_object_agg(event, n) from (select event, count(*) as n from app.company_milestones group by event) t),
    'subscriptions', jsonb_build_object(
      'by_plan', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (
         select s.plan_id || ':' || case when s.status = 'trialing' and s.period_end < current_date then 'trial_expired' else s.status end as k, count(*) as n
         from public.subscriptions s group by 1) t),
      'activations', (select count(*) from app.subscription_log where kind = 'activation'),
      'cancels', (select count(*) from app.subscription_log where kind = 'cancel'),
      'upgrades', (select count(*) from app.subscription_log where kind = 'upgrade'),
      'downgrades', (select count(*) from app.subscription_log where kind = 'downgrade'),
      'trial_ended', (select count(*) from public.subscriptions s join public.plans p on p.id = s.plan_id
                       where s.status = 'trialing' and coalesce(p.price_month, 0) = 0 and s.period_end < current_date),
      'trial_paid', (select count(distinct x.company_id) from app.company_milestones x where x.event = 'first_payment')
    ),
    'tracking_since', (select min(at) from app.subscription_log)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_activation() from public, anon;
grant execute on function public.admin_activation() to authenticated;
