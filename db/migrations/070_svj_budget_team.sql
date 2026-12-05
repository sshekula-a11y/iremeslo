-- iŘemeslo SVJ – 2. fáze: více členů výboru (pozvánky e-mailem), náklady a příjmy domu, roční rozpočet.
--
-- * Pozvánky: zve kterýkoli člen (výbor pracuje společně); pozvat jako správce smí jen ten, kdo spravuje členy.
--   Spravovat členy (role, odebrání) smí správce; SVJ bez správce spravuje kterýkoli člen výboru.
--   Odkaz z e-mailu platí 7 dní a jen pro e-mail, na který byl poslán (jako pozvánky do firmy, migrace 036).
-- * Náklady a příjmy (svj_entries): ručně zapsané + zaplacené opravy se zapíší samy (kategorie Opravy a údržba);
--   položky z oprav se mění jen u opravy (pravidla přístupu je nedovolí upravit ani smazat přímo).
-- * Rozpočet (svj_budget): plán na rok podle kategorií nákladů a příjmů; skutečnost se počítá z položek.

-- ── Pozvánky do výboru ──────────────────────────────────────────────────────
create table if not exists public.svj_invitations (
  id uuid primary key default gen_random_uuid(),
  svj_id uuid not null references public.svj(id) on delete cascade,
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  role text not null default 'vybor' check (role in ('spravce', 'vybor')),
  token_hash text not null unique,
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz
);
create index if not exists svj_invitations_svj on public.svj_invitations (svj_id, created_at desc);
alter table public.svj_invitations enable row level security;
revoke all on public.svj_invitations from anon, authenticated;  -- jen přes funkce níže

/** Smí uživatel spravovat členy SVJ? Správce ano; SVJ bez správce spravuje kterýkoli člen. */
create or replace function app.svj_can_manage(p_svj uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.svj_members where svj_id = p_svj and user_id = auth.uid()
                 and (role = 'spravce' or not exists (select 1 from public.svj_members where svj_id = p_svj and role = 'spravce')))
$$;
revoke all on function app.svj_can_manage(uuid) from public, anon;
grant execute on function app.svj_can_manage(uuid) to authenticated;

/** Pozvat dalšího člena výboru nebo správce e-mailem. Nejvýš 15 členů a 20 pozvánek denně. */
create or replace function public.svj_invite(p_svj uuid, p_email text, p_role text default 'vybor') returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  token text := encode(gen_random_bytes(32), 'hex');
  v_name text;
  inviter text;
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
  sent boolean;
begin
  if not app.is_svj_member(p_svj) then raise exception 'přístup odepřen' using errcode = '42501'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then raise exception 'neplatný e-mail' using errcode = '22023'; end if;
  if p_role not in ('spravce', 'vybor') then raise exception 'neznámá role' using errcode = '22023'; end if;
  if p_role = 'spravce' and not app.svj_can_manage(p_svj) then raise exception 'pozvat správce může jen správce' using errcode = '42501'; end if;
  if exists (select 1 from public.svj_members m join auth.users u on u.id = m.user_id where m.svj_id = p_svj and lower(u.email) = v_email) then
    raise exception 'tento e-mail už do společenství patří' using errcode = '23505';
  end if;
  if (select count(*) from public.svj_invitations where svj_id = p_svj and created_at > now() - interval '1 day') >= 20 then
    raise exception 'dnes už bylo odesláno příliš mnoho pozvánek' using errcode = '53400';
  end if;
  if (select count(*) from public.svj_members where svj_id = p_svj)
     + (select count(*) from public.svj_invitations where svj_id = p_svj and accepted_at is null and expires_at > now() and email <> v_email) >= 15 then
    raise exception 'společenství může mít nejvýš 15 členů výboru a správců' using errcode = '53400';
  end if;
  delete from public.svj_invitations where svj_id = p_svj and email = v_email and accepted_at is null;
  insert into public.svj_invitations (svj_id, email, role, token_hash, invited_by)
  values (p_svj, v_email, p_role, encode(digest(token, 'sha256'), 'hex'), auth.uid());

  select name into v_name from public.svj where id = p_svj;
  select email into inviter from auth.users where id = auth.uid();
  sent := app.send_email(v_email, v_name || ' – pozvánka do iRemeslo SVJ', app.email_layout('Pozvánka do společenství ' || app.html_escape(v_name),
    '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#556273">Dobrý den,<br>'
    || app.html_escape(coalesce(inviter, 'člen výboru')) || ' vás zve do společenství <strong style="color:#05264c">' || app.html_escape(v_name)
    || '</strong> v aplikaci iRemeslo SVJ jako ' || case p_role when 'spravce' then 'správce' else 'člena výboru' end || '.</p>'
    || '<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#556273">Uvidíte závady, opravy, revize, jednotky a vlastníky, náklady a rozpočet domu. '
    || 'Aplikace je v betaverzi zdarma.</p>'
    || '<p style="margin:0 0 24px"><a href="' || site || '/pozvanka-svj?t=' || token || '" style="display:inline-block;background:#fe820d;color:#05264c;'
    || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Přijmout pozvánku</a></p>'
    || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Pozvánka platí 7 dní. Přihlaste se, nebo si zdarma vytvořte účet '
    || 's tímto e-mailem (' || app.html_escape(v_email) || '). Pokud pozvánku nečekáte, e-mail ignorujte.</p>'), 'svj_invitation');
  return jsonb_build_object('ok', true, 'email_sent', sent);
end $$;
revoke all on function public.svj_invite(uuid, text, text) from public, anon;
grant execute on function public.svj_invite(uuid, text, text) to authenticated;

/** Členové a čekající pozvánky (e-maily členů vidí jen ostatní členové). */
create or replace function public.svj_team(p_svj uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.is_svj_member(p_svj) then raise exception 'přístup odepřen' using errcode = '42501'; end if;
  return jsonb_build_object(
    'can_manage', app.svj_can_manage(p_svj),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email, 'role', m.role, 'created_at', m.created_at,
                 'me', m.user_id = auth.uid()) order by m.created_at)
               from public.svj_members m join auth.users u on u.id = m.user_id where m.svj_id = p_svj), '[]'::jsonb),
    'invitations', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'email', i.email, 'role', i.role, 'created_at', i.created_at,
                 'expires_at', i.expires_at, 'expired', i.expires_at < now()) order by i.created_at desc)
               from public.svj_invitations i where i.svj_id = p_svj and i.accepted_at is null), '[]'::jsonb));
end $$;
revoke all on function public.svj_team(uuid) from public, anon;
grant execute on function public.svj_team(uuid) to authenticated;

create or replace function public.svj_cancel_invitation(p_svj uuid, p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.is_svj_member(p_svj) then raise exception 'přístup odepřen' using errcode = '42501'; end if;
  delete from public.svj_invitations where id = p_id and svj_id = p_svj and accepted_at is null;
end $$;
revoke all on function public.svj_cancel_invitation(uuid, uuid) from public, anon;
grant execute on function public.svj_cancel_invitation(uuid, uuid) to authenticated;

/** Stránka pozvánky (odkaz z e-mailu). */
create or replace function public.svj_invitation_info(p_token text) returns jsonb
language sql stable security definer set search_path = public, extensions, pg_temp as $$
  select coalesce((
    select jsonb_build_object('ok', i.accepted_at is null and i.expires_at > now(), 'svj', s.name, 'email', i.email, 'role', i.role,
      'reason', case when i.accepted_at is not null then 'accepted' when i.expires_at <= now() then 'expired' end)
    from public.svj_invitations i join public.svj s on s.id = i.svj_id
    where coalesce(p_token, '') ~ '^[0-9a-f]{64}$' and i.token_hash = encode(digest(p_token, 'sha256'), 'hex')
  ), jsonb_build_object('ok', false, 'reason', 'invalid'))
$$;
revoke all on function public.svj_invitation_info(text) from public;
grant execute on function public.svj_invitation_info(text) to anon, authenticated;

/** Přijetí pozvánky: členství v SVJ a potvrzení e-mailu účtu (odkaz přišel e-mailem). Vrací id SVJ. */
create or replace function public.svj_accept_invitation(p_token text) returns uuid
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  inv public.svj_invitations%rowtype;
  my_email text;
begin
  if auth.uid() is null then raise exception 'přihlaste se' using errcode = '42501'; end if;
  select * into inv from public.svj_invitations
   where coalesce(p_token, '') ~ '^[0-9a-f]{64}$' and token_hash = encode(digest(p_token, 'sha256'), 'hex') for update;
  if not found or inv.accepted_at is not null or inv.expires_at < now() then raise exception 'pozvánka je neplatná nebo vypršela' using errcode = '22023'; end if;
  select lower(email) into my_email from auth.users where id = auth.uid();
  if my_email is distinct from inv.email then raise exception 'pozvánka je pro jiný e-mail' using errcode = '42501'; end if;
  if not exists (select 1 from public.svj_members where svj_id = inv.svj_id and user_id = auth.uid())
     and (select count(*) from public.svj_members where user_id = auth.uid()) >= 20 then
    raise exception 'dosažen limit počtu společenství' using errcode = '53400';
  end if;
  insert into public.svj_members (svj_id, user_id, role) values (inv.svj_id, auth.uid(), inv.role) on conflict (svj_id, user_id) do nothing;
  update public.svj_invitations set accepted_at = now() where id = inv.id;
  delete from app.unverified_users where user_id = auth.uid();
  return inv.svj_id;
end $$;
revoke all on function public.svj_accept_invitation(text) from public, anon;
grant execute on function public.svj_accept_invitation(text) to authenticated;

/** Změna role člena (jen kdo spravuje členy). Společenství nesmí přijít o posledního správce, pokud nějakého má. */
create or replace function public.svj_set_member_role(p_svj uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.svj_can_manage(p_svj) then raise exception 'role mění jen správce' using errcode = '42501'; end if;
  if p_role not in ('spravce', 'vybor') then raise exception 'neznámá role' using errcode = '22023'; end if;
  if p_role = 'vybor' and exists (select 1 from public.svj_members where svj_id = p_svj and user_id = p_user and role = 'spravce')
     and (select count(*) from public.svj_members where svj_id = p_svj and role = 'spravce') = 1
     and (select count(*) from public.svj_members where svj_id = p_svj) > 1 then
    raise exception 'nejdřív určete jiného správce' using errcode = '22023';
  end if;
  update public.svj_members set role = p_role where svj_id = p_svj and user_id = p_user;
  if not found then raise exception 'člen nenalezen' using errcode = '22023'; end if;
end $$;
revoke all on function public.svj_set_member_role(uuid, uuid, text) from public, anon;
grant execute on function public.svj_set_member_role(uuid, uuid, text) to authenticated;

/** Odebrání člena (správce) nebo odchod ze společenství (kdokoli sám za sebe). Poslední člen odejít nemůže. */
create or replace function public.svj_remove_member(p_svj uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_role text;
begin
  if not app.is_svj_member(p_svj) then raise exception 'přístup odepřen' using errcode = '42501'; end if;
  if p_user is distinct from auth.uid() and not app.svj_can_manage(p_svj) then raise exception 'odebrat člena může jen správce' using errcode = '42501'; end if;
  select role into v_role from public.svj_members where svj_id = p_svj and user_id = p_user;
  if not found then raise exception 'člen nenalezen' using errcode = '22023'; end if;
  if (select count(*) from public.svj_members where svj_id = p_svj) = 1 then
    raise exception 'jste poslední člen – společenství by zůstalo bez správy; napište nám na info@iremeslo.cz, pokud ho chcete zrušit' using errcode = '22023';
  end if;
  if v_role = 'spravce' and (select count(*) from public.svj_members where svj_id = p_svj and role = 'spravce') = 1 then
    raise exception 'nejdřív určete jiného správce' using errcode = '22023';
  end if;
  delete from public.svj_members where svj_id = p_svj and user_id = p_user;
end $$;
revoke all on function public.svj_remove_member(uuid, uuid) from public, anon;
grant execute on function public.svj_remove_member(uuid, uuid) to authenticated;

-- ── Náklady a příjmy ────────────────────────────────────────────────────────
create or replace function app.svj_category_ok(p_kind text, p_category text) returns boolean language sql immutable as $$
  select case p_kind
    when 'naklad' then p_category in ('opravy', 'revize', 'energie', 'sluzby', 'uklid', 'pojisteni', 'sprava', 'banka', 'jine')
    when 'prijem' then p_category in ('fond_oprav', 'sprava', 'najem', 'pojistne_plneni', 'uroky', 'jine')
    else false end
$$;

create table if not exists public.svj_entries (
  id uuid primary key default gen_random_uuid(),
  svj_id uuid not null references public.svj(id) on delete cascade,
  building_id uuid,
  kind text not null check (kind in ('naklad', 'prijem')),
  category text not null,
  entry_date date not null,
  amount numeric(12, 2) not null check (amount > 0),
  counterparty text check (length(counterparty) <= 200),
  description text check (length(description) <= 500),
  document_number text check (length(document_number) <= 40),
  repair_id uuid unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, svj_id),
  check (app.svj_category_ok(kind, category)),
  foreign key (building_id, svj_id) references public.svj_buildings(id, svj_id) on delete set null (building_id),
  foreign key (repair_id, svj_id) references public.svj_repairs(id, svj_id) on delete cascade
);
create index if not exists svj_entries_svj on public.svj_entries (svj_id, entry_date desc);

create table if not exists public.svj_budget (
  id uuid primary key default gen_random_uuid(),
  svj_id uuid not null references public.svj(id) on delete cascade,
  year int not null check (year between 2000 and 2100),
  kind text not null check (kind in ('naklad', 'prijem')),
  category text not null,
  planned numeric(12, 2) not null check (planned >= 0),
  note text check (length(note) <= 500),
  updated_at timestamptz not null default now(),
  unique (svj_id, year, kind, category),
  check (app.svj_category_ok(kind, category))
);

alter table public.svj_entries enable row level security;
alter table public.svj_budget enable row level security;
-- Položky ze zaplacených oprav zapisuje databáze; uživatel je nemění ani nemaže (mění se u opravy).
drop policy if exists svj_entries_select on public.svj_entries;
create policy svj_entries_select on public.svj_entries for select to authenticated using (app.is_svj_member(svj_id));
drop policy if exists svj_entries_insert on public.svj_entries;
create policy svj_entries_insert on public.svj_entries for insert to authenticated with check (app.is_svj_member(svj_id) and repair_id is null);
drop policy if exists svj_entries_update on public.svj_entries;
create policy svj_entries_update on public.svj_entries for update to authenticated
  using (app.is_svj_member(svj_id) and repair_id is null) with check (app.is_svj_member(svj_id) and repair_id is null);
drop policy if exists svj_entries_delete on public.svj_entries;
create policy svj_entries_delete on public.svj_entries for delete to authenticated using (app.is_svj_member(svj_id) and repair_id is null);
drop policy if exists svj_budget_all on public.svj_budget;
create policy svj_budget_all on public.svj_budget for all to authenticated using (app.is_svj_member(svj_id)) with check (app.is_svj_member(svj_id));
grant select, insert, update, delete on public.svj_entries, public.svj_budget to authenticated;
revoke all on public.svj_entries, public.svj_budget from anon;

create or replace function app.svj_entry_before() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then new.created_by := coalesce(new.created_by, auth.uid()); new.created_at := now();
  else new.created_by := old.created_by; new.created_at := old.created_at; new.svj_id := old.svj_id; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists svj_entry_before on public.svj_entries;
create trigger svj_entry_before before insert or update on public.svj_entries for each row execute function app.svj_entry_before();

create or replace function app.svj_budget_touch() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists svj_budget_touch on public.svj_budget;
create trigger svj_budget_touch before insert or update on public.svj_budget for each row execute function app.svj_budget_touch();

/** Zaplacená oprava = náklad (Opravy a údržba) k datu zaplacení; po zrušení zaplacení náklad zmizí. */
create or replace function app.svj_repair_entry() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_amount numeric := coalesce(new.price_final, new.price_estimate);
begin
  if new.status = 'zaplaceno' and new.paid_on is not null and coalesce(v_amount, 0) > 0 then
    insert into public.svj_entries (svj_id, building_id, kind, category, entry_date, amount, counterparty, description, document_number, repair_id, created_by)
    values (new.svj_id, new.building_id, 'naklad', 'opravy', new.paid_on, v_amount, left(new.supplier_name, 200), left('Oprava: ' || new.title, 500),
            left(new.invoice_number, 40), new.id, new.created_by)
    on conflict (repair_id) do update set building_id = excluded.building_id, entry_date = excluded.entry_date, amount = excluded.amount,
      counterparty = excluded.counterparty, description = excluded.description, document_number = excluded.document_number;
  else
    delete from public.svj_entries where repair_id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists svj_repair_entry on public.svj_repairs;
create trigger svj_repair_entry after insert or update on public.svj_repairs for each row execute function app.svj_repair_entry();

-- opravy zaplacené už před touto migrací
insert into public.svj_entries (svj_id, building_id, kind, category, entry_date, amount, counterparty, description, document_number, repair_id, created_by)
select r.svj_id, r.building_id, 'naklad', 'opravy', r.paid_on, coalesce(r.price_final, r.price_estimate), left(r.supplier_name, 200),
       left('Oprava: ' || r.title, 500), left(r.invoice_number, 40), r.id, r.created_by
from public.svj_repairs r
where r.status = 'zaplaceno' and r.paid_on is not null and coalesce(r.price_final, r.price_estimate) > 0
on conflict (repair_id) do nothing;

-- Přílohy i k nákladům a příjmům (faktura, výpis).
alter table public.svj_files add column if not exists entry_id uuid;
do $$
declare c text;
begin
  for c in select conname from pg_constraint where conrelid = 'public.svj_files'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%num_nonnulls%' loop
    execute format('alter table public.svj_files drop constraint %I', c);
  end loop;
  if not exists (select 1 from pg_constraint where conrelid = 'public.svj_files'::regclass and conname = 'svj_files_one_parent') then
    alter table public.svj_files add constraint svj_files_one_parent check (num_nonnulls(repair_id, revision_id, entry_id) = 1);
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.svj_files'::regclass and conname = 'svj_files_entry_fk') then
    alter table public.svj_files add constraint svj_files_entry_fk foreign key (entry_id, svj_id) references public.svj_entries(id, svj_id) on delete cascade;
  end if;
end $$;

-- ── Rozpočet: plán a skutečnost po kategoriích ──────────────────────────────
create or replace function public.svj_budget_summary(p_svj uuid, p_year int) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.is_svj_member(p_svj) then raise exception 'přístup odepřen' using errcode = '42501'; end if;
  return jsonb_build_object(
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object('kind', k.kind, 'category', k.category, 'planned', coalesce(b.planned, 0), 'actual', coalesce(a.actual, 0),
                       'has_plan', b.planned is not null) order by k.kind, k.category)
      from (select kind, category from public.svj_budget where svj_id = p_svj and year = p_year
            union select kind, category from public.svj_entries where svj_id = p_svj and extract(year from entry_date) = p_year) k
      left join public.svj_budget b on b.svj_id = p_svj and b.year = p_year and b.kind = k.kind and b.category = k.category
      left join (select kind, category, sum(amount) actual from public.svj_entries
                 where svj_id = p_svj and entry_date between make_date(p_year, 1, 1) and make_date(p_year, 12, 31) group by 1, 2) a
        on a.kind = k.kind and a.category = k.category), '[]'::jsonb),
    'years', coalesce((select jsonb_agg(y order by y desc) from (
      select distinct extract(year from entry_date)::int y from public.svj_entries where svj_id = p_svj
      union select distinct year from public.svj_budget where svj_id = p_svj) x), '[]'::jsonb));
end $$;
revoke all on function public.svj_budget_summary(uuid, int) from public, anon;
grant execute on function public.svj_budget_summary(uuid, int) to authenticated;

-- Přehled: k dosavadním číslům náklady a příjmy letošního roku a plán nákladů.
create or replace function public.svj_overview(p_svj uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  today date := (now() at time zone 'Europe/Prague')::date;
  y int := extract(year from (now() at time zone 'Europe/Prague'))::int;
begin
  if not app.is_svj_member(p_svj) then raise exception 'přístup odepřen' using errcode = '42501'; end if;
  return jsonb_build_object(
    'units', (select count(*) from public.svj_units where svj_id = p_svj),
    'people', (select count(*) from public.svj_people where svj_id = p_svj),
    'defects_open', (select count(*) from public.svj_defects where svj_id = p_svj and status in ('nova', 'resi_se')),
    'defects_new', (select count(*) from public.svj_defects where svj_id = p_svj and status = 'nova'),
    'repairs_active', (select count(*) from public.svj_repairs where svj_id = p_svj and status in ('poptavka', 'objednano', 'probiha', 'predano')),
    'repairs_unpaid', (select coalesce(sum(coalesce(price_final, price_estimate)), 0) from public.svj_repairs where svj_id = p_svj and status = 'predano'),
    'revisions_overdue', (select count(*) from public.svj_revisions where svj_id = p_svj and next_on < today),
    'revisions_soon', (select count(*) from public.svj_revisions where svj_id = p_svj and next_on between today and today + 60),
    'year', y,
    'costs_year', (select coalesce(sum(amount), 0) from public.svj_entries where svj_id = p_svj and kind = 'naklad' and entry_date between make_date(y, 1, 1) and make_date(y, 12, 31)),
    'income_year', (select coalesce(sum(amount), 0) from public.svj_entries where svj_id = p_svj and kind = 'prijem' and entry_date between make_date(y, 1, 1) and make_date(y, 12, 31)),
    'plan_costs_year', (select coalesce(sum(planned), 0) from public.svj_budget where svj_id = p_svj and year = y and kind = 'naklad'));
end $$;
