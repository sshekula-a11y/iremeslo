-- iŘemeslo – předplatné samoobsluhou, placené převodem s QR platbou (etapa 6).
--
-- Postup: majitel firmy v aplikaci vybere tarif a období → vznikne objednávka s variabilním symbolem
-- a výzva k platbě (e-mail + stránka s QR platbou) → provozovatel v /ssh potvrdí přijetí platby →
-- zapne se tarif, vznikne daňový doklad (řada PR) a firmě přijde e-mail.
-- Vyšší tarif platí hned po zaplacení a nevyčerpané dny dosavadního tarifu se odečtou z ceny;
-- nižší tarif, jiné období a prodloužení platí od konce zaplaceného období.
-- Upomínky (konec zkušební doby, prodloužení, lhůta po splatnosti) posílá denně cron.

insert into app.settings (key, value) values
  ('billing_account', '2225294002/5500'),
  ('billing_iban', 'CZ7555000000002225294002'),
  ('billing_operator', '{"name":"ESTI INTERNATIONAL s.r.o.","ico":"25020137","dic":"CZ25020137","address":"Hybernská 1007/20, 110 00 Praha"}')
on conflict (key) do nothing;

/** Sazba DPH, kterou provozovatel připočítává k cenám tarifů (ceny v plans jsou bez DPH). */
create or replace function app.billing_vat_pct() returns numeric language sql immutable as $$ select 21::numeric $$;

alter table public.subscriptions
  add column if not exists cancel_at_period_end boolean not null default false,
  add column if not exists pending_plan_id text references public.plans(id),
  add column if not exists pending_interval text check (pending_interval is null or pending_interval in ('month', 'year')),
  add column if not exists pending_from date;
comment on column public.subscriptions.pending_plan_id is 'Zaplacený tarif, který začne platit od pending_from (po zkušební době nebo na konci období).';
comment on column public.subscriptions.cancel_at_period_end is 'Majitel nechce předplatné prodloužit – neposílat výzvy k prodloužení.';

create sequence if not exists app.billing_vs_seq;

create table if not exists app.billing_orders (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  plan_id text not null references public.plans(id),
  billing_interval text not null check (billing_interval in ('month', 'year')),
  kind text not null check (kind in ('order', 'renewal', 'upgrade')),
  starts text not null check (starts in ('payment', 'period_end')),
  price numeric(10,2) not null check (price > 0),
  credit numeric(10,2) not null default 0 check (credit >= 0),
  base numeric(10,2) not null check (base > 0),
  vat numeric(10,2) not null check (vat >= 0),
  total numeric(10,2) not null check (total > 0),
  vs text not null unique check (vs ~ '^\d{10}$'),
  due_date date not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'canceled')),
  created_by uuid,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  payment_id bigint
);
create unique index if not exists billing_orders_one_pending on app.billing_orders (company_id) where status = 'pending';
alter table app.billing_orders enable row level security;
comment on table app.billing_orders is 'Objednávky předplatného (výzvy k platbě převodem). Čtou a píší jen funkce security definer.';

alter table app.billing_payments
  add column if not exists order_id bigint references app.billing_orders(id) on delete set null,
  add column if not exists doc_number text unique,
  add column if not exists base numeric(10,2),
  add column if not exists vat numeric(10,2);

create table if not exists app.billing_reminders (
  company_id uuid not null references public.companies(id) on delete cascade,
  kind text not null,
  period_end date not null,
  sent_at timestamptz not null default now(),
  primary key (company_id, kind, period_end)
);
alter table app.billing_reminders enable row level security;

alter table app.subscription_log drop constraint if exists subscription_log_kind_check;
alter table app.subscription_log add constraint subscription_log_kind_check
  check (kind in ('start', 'activation', 'upgrade', 'downgrade', 'cancel', 'resume', 'other'));

/** E-mail majitele firmy (na něj chodí výzvy k platbě a doklady). */
create or replace function app.billing_email(p_company uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select u.email::text from public.memberships m join auth.users u on u.id = m.user_id
  where m.company_id = p_company and m.role = 'owner' order by m.created_at limit 1
$$;

/**
 * Co by objednávka tarifu stála a od kdy by platila (bez zápisu). Vrací kind, starts, price, credit, base, vat, total.
 * Zápočet: u přechodu na vyšší tarif během zaplaceného období = nevyčerpaná část poslední platby (bez DPH).
 */
create or replace function app.billing_calc(p_company uuid, p_plan text, p_interval text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  s public.subscriptions%rowtype;
  np public.plans%rowtype;
  cp public.plans%rowtype;
  price numeric;
  paid boolean;
  k text; st text;
  credit numeric := 0;
  last_base numeric; ps date; pe date;
  base numeric; vat numeric;
begin
  if p_interval not in ('month', 'year') then raise exception 'vyberte měsíční nebo roční platbu' using errcode = '22023'; end if;
  select * into np from public.plans where id = p_plan and is_public and coalesce(price_month, 0) > 0;
  if not found then raise exception 'vyberte tarif Start, Profi nebo Firma' using errcode = '22023'; end if;
  price := case p_interval when 'year' then np.price_year else np.price_month end;
  select * into s from public.subscriptions where company_id = p_company;
  select * into cp from public.plans where id = s.plan_id;
  -- běžící zaplacené období
  paid := s.status = 'active' and coalesce(cp.price_month, 0) > 0 and s.period_end is not null and s.period_end >= current_date;
  if not paid and s.status = 'trialing' and s.period_end >= current_date then
    k := 'order'; st := 'period_end';   -- zbytek zkušební doby nepropadne, placené období začne po ní
  elsif not paid then
    k := 'order'; st := 'payment';
  elsif s.plan_id = p_plan and coalesce(s.billing_interval, 'month') = p_interval then
    k := 'renewal'; st := 'period_end';
  elsif np.price_month > cp.price_month then
    k := 'upgrade'; st := 'payment';
    select coalesce(b.base, round(b.amount * 100 / (100 + app.billing_vat_pct()), 2)), b.period_start, b.period_end
      into last_base, ps, pe
    from app.billing_payments b where b.company_id = p_company and b.period_end >= current_date order by b.period_end desc, b.id desc limit 1;
    if last_base is not null and pe > ps then
      credit := round(last_base * greatest(pe - current_date, 0) / (pe - ps), 2);
    end if;
    credit := least(credit, price - 1);  -- vždy se platí aspoň 1 Kč, aby vznikla platba a doklad
  else
    k := 'order'; st := 'period_end';
  end if;
  base := price - credit;
  vat := round(base * app.billing_vat_pct() / 100, 2);
  return jsonb_build_object('plan_id', p_plan, 'billing_interval', p_interval, 'kind', k, 'starts', st,
    'price', price, 'credit', credit, 'base', base, 'vat', vat, 'total', base + vat,
    'start_date', case when st = 'payment' then current_date when s.status = 'trialing' then s.period_end + 1 else s.period_end end);
end $$;

/** Text výzvy k platbě (e-mail): částka, účet, VS, splatnost a odkaz na QR platbu v aplikaci. */
create or replace function app.billing_order_email(o app.billing_orders) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  mail text := app.billing_email(o.company_id);
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
  pname text := (select name from public.plans where id = o.plan_id);
  per text := case o.billing_interval when 'year' then 'rok' else 'měsíc' end;
  row_style text := '<tr><td style="padding:3px 16px 3px 0;color:#556273">';
begin
  if mail is null then return false; end if;
  return app.send_email(mail, 'Výzva k platbě předplatného iRemeslo.cz – ' || pname, app.email_layout('Platba předplatného ' || app.html_escape(pname),
    '<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#556273">Děkujeme za objednávku tarifu <strong style="color:#05264c">'
    || app.html_escape(pname) || '</strong> na ' || per || '. Zaplaťte prosím převodem – nejrychleji QR platbou v aplikaci.</p>'
    || '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px;font-size:16px;color:#05264c">'
    || row_style || 'Částka</td><td style="font-weight:700">' || app.kc(o.total) || '</td></tr>'
    || row_style || 'Účet</td><td style="font-weight:700">' || app.html_escape(app.setting('billing_account')) || '</td></tr>'
    || row_style || 'Variabilní symbol</td><td style="font-weight:700">' || o.vs || '</td></tr>'
    || row_style || 'Splatnost</td><td>' || to_char(o.due_date, 'FMDD. FMMM. YYYY') || '</td></tr>'
    || '</table>'
    || case when o.credit > 0 then '<p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#556273">Z ceny jsme odečetli '
         || app.kc(round(o.credit * (100 + app.billing_vat_pct()) / 100, 2)) || ' za nevyčerpané dny dosavadního tarifu.</p>' else '' end
    || '<p style="margin:0 0 24px"><a href="' || site || '/app/predplatne" style="display:inline-block;background:#fe820d;color:#05264c;'
    || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Zaplatit QR platbou</a></p>'
    || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Toto je výzva k platbě, ne daňový doklad. Daňový doklad vám pošleme hned po připsání platby'
    || case when o.starts = 'payment' then ' a tarif se zapne.' else '; tarif bude platit od konce současného období.' end
    || ' Částka je včetně ' || app.billing_vat_pct() || ' % DPH.</p>'), 'billing_order');
end $$;

/** Majitel objedná tarif: zruší případnou starou výzvu, založí novou a pošle e-mail. */
create or replace function public.billing_order(p_company uuid, p_plan text, p_interval text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  c jsonb;
  o app.billing_orders%rowtype;
  vs text;
  sub public.subscriptions%rowtype;
begin
  if not app.is_owner(p_company) then raise exception 'předplatné objednává majitel firmy' using errcode = '42501'; end if;
  if coalesce(app.setting('billing_iban'), '') = '' then
    raise exception 'platby převodem zatím nejsou nastavené – napište nám prosím na info@iremeslo.cz' using errcode = 'P0001';
  end if;
  if (select count(*) from app.billing_orders where company_id = p_company and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'příliš mnoho objednávek za hodinu – zkuste to prosím později' using errcode = 'P0001';
  end if;
  c := app.billing_calc(p_company, p_plan, p_interval);
  select * into sub from public.subscriptions where company_id = p_company;
  update app.billing_orders set status = 'canceled' where company_id = p_company and status = 'pending';
  vs := to_char(current_date, 'YYYY') || lpad((nextval('app.billing_vs_seq') % 1000000)::text, 6, '0');
  insert into app.billing_orders (company_id, plan_id, billing_interval, kind, starts, price, credit, base, vat, total, vs, due_date, created_by)
  values (p_company, p_plan, p_interval, c ->> 'kind', c ->> 'starts', (c ->> 'price')::numeric, (c ->> 'credit')::numeric,
          (c ->> 'base')::numeric, (c ->> 'vat')::numeric, (c ->> 'total')::numeric, vs,
          case when c ->> 'starts' = 'period_end' and sub.period_end is not null then greatest(sub.period_end, current_date + 7) else current_date + 14 end,
          auth.uid())
  returning * into o;
  -- kdo objednává, ten chce pokračovat
  update public.subscriptions set cancel_at_period_end = false where company_id = p_company and cancel_at_period_end;
  perform app.billing_order_email(o);
  return to_jsonb(o) - 'created_by' - 'payment_id';
end $$;

create or replace function public.billing_cancel_order(p_company uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.is_owner(p_company) then raise exception 'jen majitel firmy' using errcode = '42501'; end if;
  update app.billing_orders set status = 'canceled' where company_id = p_company and status = 'pending';
end $$;

/** Majitel nechce prodlužovat (nebo si to rozmyslel). Zaplacené období doběhne. */
create or replace function public.billing_set_cancel(p_company uuid, p_cancel boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.subscriptions%rowtype;
begin
  if not app.is_owner(p_company) then raise exception 'jen majitel firmy' using errcode = '42501'; end if;
  select * into s from public.subscriptions where company_id = p_company;
  if not found or s.cancel_at_period_end = p_cancel then return; end if;
  update public.subscriptions set cancel_at_period_end = p_cancel where company_id = p_company;
  if p_cancel then
    update app.billing_orders set status = 'canceled' where company_id = p_company and status = 'pending' and kind = 'renewal';
  end if;
  insert into app.subscription_log (company_id, plan_from, plan_to, status_from, status_to, kind)
  values (p_company, s.plan_id, s.plan_id, s.status, s.status, case when p_cancel then 'cancel' else 'resume' end);
end $$;

/** Vše pro stránku Předplatné a platby: stav, ceny tarifů (i se zápočtem), čekající výzva, účet, platby. */
create or replace function public.billing_info(p_company uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if not app.is_staff(p_company) then raise exception 'nemáte přístup' using errcode = '42501'; end if;
  select jsonb_build_object(
    'is_owner', app.is_owner(p_company),
    'subscription', (select jsonb_build_object('plan_id', s.plan_id, 'plan_name', p.name, 'status', s.status, 'period_start', s.period_start,
        'period_end', s.period_end, 'billing_interval', s.billing_interval, 'cancel_at_period_end', s.cancel_at_period_end,
        'pending_plan_name', (select name from public.plans where id = s.pending_plan_id), 'pending_from', s.pending_from,
        'paid', s.status = 'active' and coalesce(p.price_month, 0) > 0, 'ok', app.subscription_ok(p_company), 'grace_days', app.grace_days())
      from public.subscriptions s left join public.plans p on p.id = s.plan_id where s.company_id = p_company),
    'options', (select jsonb_agg(jsonb_build_object('plan_id', p.id, 'name', p.name,
        'month', app.billing_calc(p_company, p.id, 'month'), 'year', app.billing_calc(p_company, p.id, 'year')) order by p.sort)
      from public.plans p where p.is_public and coalesce(p.price_month, 0) > 0),
    'pending', (select to_jsonb(o) - 'created_by' - 'payment_id' || jsonb_build_object('plan_name', p.name)
      from app.billing_orders o join public.plans p on p.id = o.plan_id where o.company_id = p_company and o.status = 'pending'),
    'account', coalesce(app.setting('billing_account'), ''),
    'iban', coalesce(app.setting('billing_iban'), ''),
    'vat_pct', app.billing_vat_pct(),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'paid_on', b.paid_on, 'amount', b.amount, 'doc_number', b.doc_number,
        'plan_name', p.name, 'period_start', b.period_start, 'period_end', b.period_end) order by b.paid_on desc, b.id desc)
      from app.billing_payments b join public.plans p on p.id = b.plan_id where b.company_id = p_company), '[]'::jsonb)
  ) into r;
  return r;
end $$;

/** Daňový doklad k platbě předplatného (pro stránku k tisku). */
create or replace function public.billing_document(p_company uuid, p_payment bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if not app.is_staff(p_company) then raise exception 'nemáte přístup' using errcode = '42501'; end if;
  select jsonb_build_object('doc_number', b.doc_number, 'paid_on', b.paid_on, 'issued_on', b.created_at::date, 'amount', b.amount,
      'base', coalesce(b.base, round(b.amount * 100 / (100 + app.billing_vat_pct()), 2)),
      'vat', coalesce(b.vat, b.amount - round(b.amount * 100 / (100 + app.billing_vat_pct()), 2)), 'vat_pct', app.billing_vat_pct(),
      'plan_name', p.name, 'billing_interval', b.billing_interval, 'period_start', b.period_start, 'period_end', b.period_end,
      'vs', o.vs, 'credit', o.credit, 'operator', app.setting('billing_operator')::jsonb, 'account', app.setting('billing_account'),
      'customer', jsonb_build_object('name', c.name, 'ico', c.ico, 'dic', c.dic, 'street', c.street, 'city', c.city, 'zip', c.zip))
    into r
  from app.billing_payments b join public.plans p on p.id = b.plan_id join public.companies c on c.id = b.company_id
  left join app.billing_orders o on o.id = b.order_id
  where b.id = p_payment and b.company_id = p_company and b.doc_number is not null;
  return r;
end $$;

-- ---------------------------------------------------------------------------
-- Provozovatel: účet, čekající objednávky, potvrzení platby
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_billing_account(p_account text, p_iban text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform app.require_admin();
  if coalesce(trim(p_iban), '') !~ '^CZ\d{22}$' or coalesce(trim(p_account), '') !~ '^(\d{1,6}-)?\d{2,10}/\d{4}$' then
    raise exception 'zadejte číslo účtu ve tvaru 123456789/0800' using errcode = '22023';
  end if;
  insert into app.settings (key, value) values ('billing_account', trim(p_account)), ('billing_iban', trim(p_iban))
  on conflict (key) do update set value = excluded.value, updated_at = now();
  perform app.log_admin('billing_account', null, null, jsonb_build_object('account', trim(p_account)));
end $$;

create or replace function public.admin_billing_orders() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.require_admin();
  return jsonb_build_object(
    'account', coalesce(app.setting('billing_account'), ''),
    'pending', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'company_id', o.company_id, 'company', c.name, 'plan', p.name,
        'billing_interval', o.billing_interval, 'kind', o.kind, 'total', o.total, 'vs', o.vs, 'due_date', o.due_date, 'created_at', o.created_at)
        order by o.created_at)
      from app.billing_orders o join public.companies c on c.id = o.company_id join public.plans p on p.id = o.plan_id
      where o.status = 'pending'), '[]'::jsonb));
end $$;

/** Další číslo daňového dokladu za předplatné: PR + rok + pořadí (PR20260001). */
create or replace function app.billing_doc_number(p_date date) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare y text := to_char(p_date, 'YYYY'); n int;
begin
  perform pg_advisory_xact_lock(hashtext('billing_doc_number'), y::int);
  select coalesce(max(substring(doc_number from 7)::int), 0) + 1 into n from app.billing_payments where doc_number like 'PR' || y || '%';
  return 'PR' || y || lpad(n::text, 4, '0');
end $$;

/** Provozovatel potvrdí přijetí platby k objednávce: zapne tarif, vystaví daňový doklad a pošle e-mail. */
create or replace function public.admin_confirm_order(p_order bigint, p_paid_on date, p_amount numeric) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  o app.billing_orders%rowtype;
  s public.subscriptions%rowtype;
  start_d date; end_d date;
  pay_id bigint; doc text;
  mail text; site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
  pname text;
begin
  perform app.require_admin();
  select * into o from app.billing_orders where id = p_order for update;
  if not found or o.status <> 'pending' then raise exception 'objednávka už není otevřená' using errcode = 'P0002'; end if;
  if p_paid_on is null or p_paid_on > current_date then raise exception 'neplatné datum platby' using errcode = '22023'; end if;
  if p_amount is distinct from o.total then
    raise exception 'přijatá částka % nesouhlasí s výzvou (%); jinou částku zapište ručně v detailu firmy', app.kc(p_amount), app.kc(o.total) using errcode = '22023';
  end if;
  select * into s from public.subscriptions where company_id = o.company_id;
  start_d := case when o.starts = 'payment' then p_paid_on
                  when s.status = 'trialing' and s.period_end is not null then greatest(s.period_end + 1, p_paid_on)
                  else greatest(coalesce(case when s.status = 'active' then s.period_end end, p_paid_on), p_paid_on) end;
  end_d := (start_d + case o.billing_interval when 'year' then interval '1 year' else interval '1 month' end)::date;
  doc := app.billing_doc_number(p_paid_on);

  insert into app.billing_payments (company_id, paid_on, amount, plan_id, billing_interval, period_start, period_end, note, admin_user_id,
                                    order_id, doc_number, base, vat)
  values (o.company_id, p_paid_on, o.total, o.plan_id, o.billing_interval, start_d, end_d, 'VS ' || o.vs, auth.uid(), o.id, doc, o.base, o.vat)
  returning id into pay_id;

  if start_d > current_date and s.company_id is not null and s.status in ('active', 'trialing') then
    -- Navazující období (prodloužení, nižší tarif, placení během zkušební doby): současný tarif doběhne,
    -- placené období se připojí; jiný tarif se přepne až od začátku nového období (app.apply_pending_plans).
    update public.subscriptions set period_end = end_d, failed_payments = 0, cancel_at_period_end = false,
      pending_plan_id = case when s.status = 'trialing' or o.plan_id <> s.plan_id or o.billing_interval <> coalesce(s.billing_interval, 'month') then o.plan_id end,
      pending_interval = case when s.status = 'trialing' or o.plan_id <> s.plan_id or o.billing_interval <> coalesce(s.billing_interval, 'month') then o.billing_interval end,
      pending_from = case when s.status = 'trialing' or o.plan_id <> s.plan_id or o.billing_interval <> coalesce(s.billing_interval, 'month') then start_d end
    where company_id = o.company_id;
  else
    insert into public.subscriptions (company_id, plan_id, status, period_start, period_end, billing_interval, failed_payments, cancel_at_period_end)
    values (o.company_id, o.plan_id, 'active', start_d, end_d, o.billing_interval, 0, false)
    on conflict (company_id) do update set plan_id = excluded.plan_id, status = 'active', period_start = excluded.period_start,
      period_end = excluded.period_end, billing_interval = excluded.billing_interval, failed_payments = 0, cancel_at_period_end = false,
      pending_plan_id = null, pending_interval = null, pending_from = null;
  end if;

  perform set_config('app.admin', 'on', true);
  update public.companies set read_only = false where id = o.company_id and read_only;
  perform set_config('app.admin', 'off', true);

  update app.billing_orders set status = 'paid', paid_at = now(), payment_id = pay_id where id = o.id;
  perform app.log_admin('payment', o.company_id, null, jsonb_build_object('amount', o.total, 'paid_on', p_paid_on, 'plan', o.plan_id,
    'interval', o.billing_interval, 'period_end', end_d, 'order', o.id, 'doc', doc));

  mail := app.billing_email(o.company_id);
  pname := (select name from public.plans where id = o.plan_id);
  if mail is not null then
    perform app.send_email(mail, 'Platba přijata – předplatné iRemeslo.cz do ' || to_char(end_d, 'FMDD. FMMM. YYYY'),
      app.email_layout('Děkujeme, platba je připsaná',
        '<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#556273">Tarif <strong style="color:#05264c">' || app.html_escape(pname)
        || '</strong> platí od ' || to_char(start_d, 'FMDD. FMMM. YYYY') || ' do <strong style="color:#05264c">' || to_char(end_d, 'FMDD. FMMM. YYYY') || '</strong>.</p>'
        || '<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#556273">Daňový doklad ' || doc || ' na ' || app.kc(o.total)
        || ' najdete v aplikaci v části Předplatné a platby – můžete ho vytisknout nebo uložit do PDF pro účetní.</p>'
        || '<p style="margin:0 0 24px"><a href="' || site || '/app/predplatne/doklad/' || pay_id || '" style="display:inline-block;background:#fe820d;color:#05264c;'
        || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Zobrazit daňový doklad</a></p>'),
      'billing_paid');
  end if;
  return jsonb_build_object('payment_id', pay_id, 'doc_number', doc, 'period_start', start_d, 'period_end', end_d);
end $$;

create or replace function public.admin_cancel_order(p_order bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform app.require_admin();
  update app.billing_orders set status = 'canceled' where id = p_order and status = 'pending';
  perform app.log_admin('order_canceled', (select company_id from app.billing_orders where id = p_order), null, jsonb_build_object('order', p_order));
end $$;

-- ---------------------------------------------------------------------------
-- Upomínky (cron jednou denně)
-- ---------------------------------------------------------------------------
create or replace function app.billing_remind(p_company uuid, p_kind text, p_end date, p_subject text, p_title text, p_text text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  mail text := app.billing_email(p_company);
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
begin
  if mail is null then return; end if;
  insert into app.billing_reminders (company_id, kind, period_end) values (p_company, p_kind, p_end) on conflict do nothing;
  if not found then return; end if;  -- už odesláno
  perform app.send_email(mail, p_subject, app.email_layout(p_title,
    '<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#556273">' || p_text || '</p>'
    || '<p style="margin:0 0 24px"><a href="' || site || '/app/predplatne" style="display:inline-block;background:#fe820d;color:#05264c;'
    || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Vybrat tarif a zaplatit</a></p>'
    || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Ceny: Start 249 Kč, Profi 499 Kč, Firma 990 Kč měsíčně bez DPH (ročně 2 měsíce zdarma). '
    || 'Platí se převodem nebo QR platbou, bez karty. Dotazy: info@iremeslo.cz</p>'), 'billing_' || p_kind);
end $$;

/** Odložený tarif začíná: přepnout (po zkušební době, nižší tarif od nového období). */
create or replace function app.apply_pending_plans() returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.subscriptions set plan_id = pending_plan_id, billing_interval = pending_interval, status = 'active',
    period_start = pending_from, pending_plan_id = null, pending_interval = null, pending_from = null
  where pending_plan_id is not null and pending_from <= current_date
$$;

create or replace function app.process_billing_reminders() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  d text;
  o app.billing_orders%rowtype;
begin
  perform app.apply_pending_plans();
  for r in
    select s.*, p.price_month, c.name as company_name from public.subscriptions s
    join public.companies c on c.id = s.company_id left join public.plans p on p.id = s.plan_id
    where s.period_end is not null and s.period_end between current_date - app.grace_days() and current_date + 10
  loop
    d := to_char(r.period_end, 'FMDD. FMMM. YYYY');
    if r.status = 'trialing' then
      if r.pending_plan_id is not null or exists (select 1 from app.billing_orders where company_id = r.company_id and status = 'pending') then continue; end if;
      if r.period_end = current_date + 7 then
        perform app.billing_remind(r.company_id, 'trial_7', r.period_end, 'Zkušební období iRemeslo.cz končí za týden',
          'Zkušební období končí ' || d, 'Zkušební období vaší firmy v iRemeslo.cz končí <strong style="color:#05264c">' || d
          || '</strong>. Aby vaše zakázky, nabídky a faktury běžely dál bez přerušení, vyberte si tarif – zabere to minutu.');
      elsif r.period_end = current_date + 1 then
        perform app.billing_remind(r.company_id, 'trial_1', r.period_end, 'Zkušební období iRemeslo.cz končí zítra',
          'Zkušební období končí zítra', 'Zítra (' || d || ') končí zkušební období. Potom uvidíte všechna svá data, ale nové zakázky a doklady '
          || 'vytvoříte až s předplatným.');
      elsif r.period_end = current_date - 1 then
        perform app.billing_remind(r.company_id, 'trial_end', r.period_end, 'Zkušební období iRemeslo.cz skončilo',
          'Zkušební období skončilo', 'Zkušební období skončilo ' || d || '. Vaše data zůstávají uložená a můžete si je prohlížet. '
          || 'Po zaplacení předplatného budete hned pokračovat tam, kde jste skončili.');
      end if;
    elsif r.status = 'active' and coalesce(r.price_month, 0) > 0 and not r.cancel_at_period_end then
      if r.period_end = current_date + 10
         and not exists (select 1 from app.billing_orders where company_id = r.company_id and status = 'pending')
         and not exists (select 1 from app.billing_payments where company_id = r.company_id and period_start >= r.period_end)
         and coalesce(app.setting('billing_iban'), '') <> '' then
        -- Výzva k prodloužení stejného tarifu (jednou za období)
        insert into app.billing_reminders (company_id, kind, period_end) values (r.company_id, 'renew', r.period_end) on conflict do nothing;
        if found then
          insert into app.billing_orders (company_id, plan_id, billing_interval, kind, starts, price, credit, base, vat, total, vs, due_date)
          select r.company_id, r.plan_id, coalesce(r.billing_interval, 'month'), 'renewal', 'period_end', x.price, 0, x.price,
                 round(x.price * app.billing_vat_pct() / 100, 2), x.price + round(x.price * app.billing_vat_pct() / 100, 2),
                 to_char(current_date, 'YYYY') || lpad((nextval('app.billing_vs_seq') % 1000000)::text, 6, '0'), r.period_end
          from (select case coalesce(r.billing_interval, 'month') when 'year' then price_year else price_month end as price
                from public.plans where id = r.plan_id) x
          returning * into o;
          perform app.billing_order_email(o);
        end if;
      elsif r.period_end = current_date - 1
         and not exists (select 1 from app.billing_payments where company_id = r.company_id and period_start >= r.period_end) then
        perform app.billing_remind(r.company_id, 'grace_1', r.period_end, 'Předplatné iRemeslo.cz skončilo – zbývá ' || app.grace_days() || ' dní',
          'Předplatné skončilo ' || d, 'Předplatné vaší firmy skončilo ' || d || '. Aplikace funguje ještě ' || app.grace_days()
          || ' dní, potom se přepne jen na čtení. Pokud už jste platili, platba se brzy připíše – tento e-mail pak ignorujte.');
      end if;
    end if;
  end loop;
end $$;

revoke all on function app.billing_email(uuid), app.billing_calc(uuid, text, text), app.billing_order_email(app.billing_orders),
  app.billing_doc_number(date), app.billing_remind(uuid, text, date, text, text, text), app.process_billing_reminders(),
  app.apply_pending_plans() from public, anon, authenticated;
revoke all on function public.billing_order(uuid, text, text), public.billing_cancel_order(uuid), public.billing_set_cancel(uuid, boolean),
  public.billing_info(uuid), public.billing_document(uuid, bigint), public.admin_set_billing_account(text, text), public.admin_billing_orders(),
  public.admin_confirm_order(bigint, date, numeric), public.admin_cancel_order(bigint) from public, anon;
grant execute on function public.billing_order(uuid, text, text), public.billing_cancel_order(uuid), public.billing_set_cancel(uuid, boolean),
  public.billing_info(uuid), public.billing_document(uuid, bigint), public.admin_set_billing_account(text, text), public.admin_billing_orders(),
  public.admin_confirm_order(bigint, date, numeric), public.admin_cancel_order(bigint) to authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('iremeslo-billing-reminders', '13 7 * * *', 'select app.process_billing_reminders()');
    perform cron.schedule('iremeslo-billing-apply', '7 0 * * *', 'select app.apply_pending_plans()');
  end if;
end $$;

/** Stav předplatného pro aplikaci (pruh nahoře) – navíc odložený zaplacený tarif a nezaplacená výzva. */
create or replace function public.my_subscription(p_company uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when app.is_member(p_company) then (
    select jsonb_build_object('plan_id', s.plan_id, 'plan_name', p.name, 'status', s.status, 'period_end', s.period_end,
      'ok', app.subscription_ok(p_company), 'grace_days', app.grace_days(),
      'features', to_jsonb(p.features), 'max_users', p.max_users, 'contacts_month', p.contacts_month,
      'pending_plan_name', (select name from public.plans where id = s.pending_plan_id), 'pending_from', s.pending_from,
      'cancel_at_period_end', s.cancel_at_period_end,
      'order_pending', exists (select 1 from app.billing_orders o where o.company_id = p_company and o.status = 'pending'))
    from public.subscriptions s left join public.plans p on p.id = s.plan_id where s.company_id = p_company) end
$$;
revoke all on function public.my_subscription(uuid) from public, anon;
grant execute on function public.my_subscription(uuid) to authenticated;
