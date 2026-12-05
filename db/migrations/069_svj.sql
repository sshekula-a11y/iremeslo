-- iŘemeslo SVJ – 1. fáze (zdarma v betaverzi): dům a jednotky, vlastníci, hlášení závad s fotkou
-- (i odkazem bez registrace), opravy od závady po fakturu, poptávka dodavatelům přes iRemeslo, revize s upozorněním.
--
-- * Společenství (public.svj) spravují jeho členové (public.svj_members: správce nebo člen výboru). Kdo SVJ založí, je správce.
-- * Všechny tabulky nesou svj_id; složené cizí klíče (id, svj_id) brání propojení záznamů dvou různých SVJ.
-- * Hlášení závad bez registrace: každý dům má tajný odkaz (report_token). Limity proti spamu jako u poptávek.
-- * Fotky závad: soukromé úložiště svj-photos/<složka>/<soubor>; vidí je jen členové SVJ (podepsané odkazy).
-- * Přílohy (revizní zprávy, faktury): soukromé úložiště svj-files/<svj_id>/<soubor>.
-- * Revize: upozornění e-mailem členům 30 a 7 dní před termínem a v den, kdy termín propadne (cron každý den).
-- * Poptávka z opravy jde běžnou cestou poptávek (potvrzení e-mailem, nabídky); nabídky se ukážou i u opravy
--   a dodavatele lze vybrat přímo v aplikaci.

-- ── Společenství a členové ──────────────────────────────────────────────────
create table if not exists public.svj (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 200),
  ico text check (ico ~ '^\d{8}$'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.svj_members (
  svj_id uuid not null references public.svj(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'vybor' check (role in ('spravce', 'vybor')),
  created_at timestamptz not null default now(),
  primary key (svj_id, user_id)
);
create index if not exists svj_members_user on public.svj_members (user_id);

/** Je přihlášený uživatel členem (správce nebo výbor) daného SVJ? */
create or replace function app.is_svj_member(p_svj uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.svj_members where svj_id = p_svj and user_id = auth.uid())
$$;
revoke all on function app.is_svj_member(uuid) from public, anon;
grant execute on function app.is_svj_member(uuid) to authenticated;

-- ── Domy, jednotky, lidé ────────────────────────────────────────────────────
create table if not exists public.svj_buildings (
  id uuid primary key default gen_random_uuid(),
  svj_id uuid not null references public.svj(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  street text not null check (length(btrim(street)) between 2 and 200),
  city text not null check (length(btrim(city)) between 2 and 100),
  zip text check (zip ~ '^\d{3} ?\d{2}$'),
  report_token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  report_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, svj_id)
);

create table if not exists public.svj_units (
  id uuid primary key default gen_random_uuid(),
  svj_id uuid not null,
  building_id uuid not null,
  label text not null check (length(btrim(label)) between 1 and 40),
  kind text not null default 'byt' check (kind in ('byt', 'nebyt', 'garaz', 'sklep', 'jine')),
  floor text check (length(floor) <= 20),
  area_m2 numeric(8, 2) check (area_m2 is null or area_m2 > 0),
  share_num int check (share_num is null or share_num > 0),
  share_den int check (share_den is null or share_den > 0),
  note text check (length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (id, svj_id),
  unique (building_id, label),
  check ((share_num is null) = (share_den is null)),
  check (share_num is null or share_num <= share_den),
  foreign key (building_id, svj_id) references public.svj_buildings(id, svj_id) on delete cascade
);

create table if not exists public.svj_people (
  id uuid primary key default gen_random_uuid(),
  svj_id uuid not null,
  unit_id uuid not null,
  name text not null check (length(btrim(name)) between 2 and 120),
  role text not null default 'vlastnik' check (role in ('vlastnik', 'spoluvlastnik', 'najemnik')),
  email text check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  phone text check (length(phone) <= 30),
  note text check (length(note) <= 500),
  created_at timestamptz not null default now(),
  foreign key (unit_id, svj_id) references public.svj_units(id, svj_id) on delete cascade
);
create index if not exists svj_people_unit on public.svj_people (unit_id);

-- ── Závady ──────────────────────────────────────────────────────────────────
create table if not exists public.svj_defects (
  id uuid primary key default gen_random_uuid(),
  svj_id uuid not null,
  building_id uuid not null,
  unit_id uuid,
  number int not null,
  title text not null check (length(btrim(title)) between 3 and 120),
  description text not null default '' check (length(description) <= 4000),
  location text check (length(location) <= 120),
  status text not null default 'nova' check (status in ('nova', 'resi_se', 'vyreseno', 'zamitnuto')),
  priority text not null default 'bezna' check (priority in ('bezna', 'vysoka', 'havarie')),
  source text not null default 'aplikace' check (source in ('aplikace', 'odkaz')),
  reporter_name text check (length(reporter_name) <= 120),
  reporter_email text check (reporter_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(reporter_email) <= 254),
  reporter_phone text check (length(reporter_phone) <= 30),
  photos_folder uuid unique,
  src_hash text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (id, svj_id),
  unique (svj_id, number),
  foreign key (building_id, svj_id) references public.svj_buildings(id, svj_id) on delete cascade,
  foreign key (unit_id, svj_id) references public.svj_units(id, svj_id) on delete set null (unit_id)
);
create index if not exists svj_defects_svj on public.svj_defects (svj_id, status, created_at desc);

create table if not exists public.svj_defect_events (
  id bigint generated always as identity primary key,
  svj_id uuid not null,
  defect_id uuid not null,
  kind text not null check (kind in ('nahlaseno', 'stav', 'poznamka', 'oprava')),
  text text not null check (length(text) between 1 and 2000),
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (defect_id, svj_id) references public.svj_defects(id, svj_id) on delete cascade
);
create index if not exists svj_defect_events_defect on public.svj_defect_events (defect_id, created_at);

-- ── Opravy ──────────────────────────────────────────────────────────────────
create table if not exists public.svj_repairs (
  id uuid primary key default gen_random_uuid(),
  svj_id uuid not null,
  building_id uuid not null,
  defect_id uuid,
  title text not null check (length(btrim(title)) between 3 and 120),
  description text not null default '' check (length(description) <= 4000),
  status text not null default 'pripravuje_se'
    check (status in ('pripravuje_se', 'poptavka', 'objednano', 'probiha', 'predano', 'zaplaceno', 'zruseno')),
  supplier_name text check (length(supplier_name) <= 200),
  supplier_ico text check (supplier_ico ~ '^\d{8}$'),
  supplier_email text check (supplier_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(supplier_email) <= 254),
  supplier_phone text check (length(supplier_phone) <= 30),
  price_estimate numeric(12, 2) check (price_estimate is null or price_estimate >= 0),
  price_final numeric(12, 2) check (price_final is null or price_final >= 0),
  inquiry_id uuid references app.inquiries(id) on delete set null,
  ordered_on date,
  planned_on date,
  handed_over_on date,
  invoice_number text check (length(invoice_number) <= 40),
  invoice_date date,
  invoice_due date,
  paid_on date,
  note text check (length(note) <= 2000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, svj_id),
  foreign key (building_id, svj_id) references public.svj_buildings(id, svj_id) on delete cascade,
  foreign key (defect_id, svj_id) references public.svj_defects(id, svj_id) on delete set null (defect_id)
);
create index if not exists svj_repairs_svj on public.svj_repairs (svj_id, status, created_at desc);

-- ── Revize ──────────────────────────────────────────────────────────────────
create table if not exists public.svj_revisions (
  id uuid primary key default gen_random_uuid(),
  svj_id uuid not null,
  building_id uuid not null,
  kind text not null check (kind in ('elektro', 'hromosvod', 'plyn', 'komin', 'vytah', 'hasicaky', 'hydranty', 'kotelna', 'jine')),
  title text not null check (length(btrim(title)) between 2 and 120),
  last_on date,
  interval_months int not null check (interval_months between 1 and 240),
  next_on date not null,
  supplier_name text check (length(supplier_name) <= 200),
  supplier_email text check (supplier_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(supplier_email) <= 254),
  supplier_phone text check (length(supplier_phone) <= 30),
  note text check (length(note) <= 2000),
  reminded_for date,       -- termín, ke kterému šlo poslední upozornění
  reminded_stage text check (reminded_stage in ('30', '7', 'po')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, svj_id),
  foreign key (building_id, svj_id) references public.svj_buildings(id, svj_id) on delete cascade
);
create index if not exists svj_revisions_next on public.svj_revisions (next_on);

-- ── Přílohy ─────────────────────────────────────────────────────────────────
create table if not exists public.svj_files (
  id uuid primary key default gen_random_uuid(),
  svj_id uuid not null references public.svj(id) on delete cascade,
  repair_id uuid,
  revision_id uuid,
  path text not null unique,
  name text not null check (length(name) between 1 and 200),
  size int not null check (size > 0),
  created_at timestamptz not null default now(),
  check (num_nonnulls(repair_id, revision_id) = 1),
  check (split_part(path, '/', 1) = svj_id::text),
  foreign key (repair_id, svj_id) references public.svj_repairs(id, svj_id) on delete cascade,
  foreign key (revision_id, svj_id) references public.svj_revisions(id, svj_id) on delete cascade
);

-- ── Pravidla přístupu: jen členové SVJ ──────────────────────────────────────
alter table public.svj enable row level security;
alter table public.svj_members enable row level security;
alter table public.svj_buildings enable row level security;
alter table public.svj_units enable row level security;
alter table public.svj_people enable row level security;
alter table public.svj_defects enable row level security;
alter table public.svj_defect_events enable row level security;
alter table public.svj_repairs enable row level security;
alter table public.svj_revisions enable row level security;
alter table public.svj_files enable row level security;

drop policy if exists svj_select on public.svj;
create policy svj_select on public.svj for select to authenticated using (app.is_svj_member(id));
drop policy if exists svj_update on public.svj;
create policy svj_update on public.svj for update to authenticated using (app.is_svj_member(id)) with check (app.is_svj_member(id));

drop policy if exists svj_members_select on public.svj_members;
create policy svj_members_select on public.svj_members for select to authenticated using (app.is_svj_member(svj_id));

do $$
declare t text;
begin
  foreach t in array array['svj_buildings', 'svj_units', 'svj_people', 'svj_defects', 'svj_repairs', 'svj_revisions', 'svj_files'] loop
    execute format('drop policy if exists %1$s_all on public.%1$s', t);
    execute format('create policy %1$s_all on public.%1$s for all to authenticated using (app.is_svj_member(svj_id)) with check (app.is_svj_member(svj_id))', t);
  end loop;
end $$;
-- historie závady se jen přidává (záznam se nemění ani nemaže, zmizí se závadou)
drop policy if exists svj_defect_events_select on public.svj_defect_events;
create policy svj_defect_events_select on public.svj_defect_events for select to authenticated using (app.is_svj_member(svj_id));
drop policy if exists svj_defect_events_insert on public.svj_defect_events;
create policy svj_defect_events_insert on public.svj_defect_events for insert to authenticated
  with check (app.is_svj_member(svj_id) and user_id = auth.uid() and kind in ('poznamka', 'stav', 'oprava'));

grant select, update on public.svj to authenticated;
grant select on public.svj_members to authenticated;
grant select, insert, update, delete on public.svj_buildings, public.svj_units, public.svj_people, public.svj_defects,
  public.svj_repairs, public.svj_revisions, public.svj_files to authenticated;
grant select, insert on public.svj_defect_events to authenticated;
revoke all on public.svj, public.svj_members, public.svj_buildings, public.svj_units, public.svj_people, public.svj_defects,
  public.svj_defect_events, public.svj_repairs, public.svj_revisions, public.svj_files from anon;

-- Odkaz pro hlášení se nemění ručně (jen funkcí svj_new_report_link).
create or replace function app.svj_building_before() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if current_setting('app.svj_token', true) is distinct from 'on' then
    if tg_op = 'UPDATE' then new.report_token := old.report_token;
    else new.report_token := encode(extensions.gen_random_bytes(16), 'hex'); end if;
  end if;
  if tg_op = 'UPDATE' then new.created_at := old.created_at; new.svj_id := old.svj_id; end if;
  return new;
end $$;
drop trigger if exists svj_building_before on public.svj_buildings;
create trigger svj_building_before before insert or update on public.svj_buildings for each row execute function app.svj_building_before();

-- ── Spouštěče: číslování, časy, historie, termín revize ─────────────────────
create or replace function app.svj_defect_before() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext('svj_defect_no:' || new.svj_id::text));
    new.number := coalesce((select max(number) from public.svj_defects where svj_id = new.svj_id), 0) + 1;
    new.created_at := now();
    -- „odkaz“ (hlášení bez přihlášení) smí zapsat jen funkce svj_report_defect
    if current_setting('app.svj_report', true) is distinct from 'on' then
      new.source := 'aplikace'; new.src_hash := null; new.reporter_email := null; new.created_by := auth.uid();
    end if;
  else
    new.number := old.number; new.source := old.source; new.src_hash := old.src_hash;
    new.created_by := old.created_by; new.created_at := old.created_at; new.reporter_email := old.reporter_email;
    if new.photos_folder is distinct from old.photos_folder and old.photos_folder is not null then new.photos_folder := old.photos_folder; end if;
  end if;
  new.updated_at := now();
  new.resolved_at := case when new.status in ('vyreseno', 'zamitnuto') then coalesce(case when tg_op = 'UPDATE' then old.resolved_at end, now()) end;
  return new;
end $$;
drop trigger if exists svj_defect_before on public.svj_defects;
create trigger svj_defect_before before insert or update on public.svj_defects for each row execute function app.svj_defect_before();

/** Text stavu závady. */
create or replace function app.svj_defect_status_label(s text) returns text language sql immutable as $$
  select case s when 'nova' then 'Nová' when 'resi_se' then 'Řeší se' when 'vyreseno' then 'Vyřešeno' when 'zamitnuto' then 'Zamítnuto' else s end
$$;

create or replace function app.svj_defect_after() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    insert into public.svj_defect_events (svj_id, defect_id, kind, text, user_id)
    values (new.svj_id, new.id, 'nahlaseno', case new.source when 'odkaz' then 'Nahlášeno odkazem' || coalesce(' – ' || new.reporter_name, '') else 'Zapsáno v aplikaci' end, auth.uid());
  elsif new.status is distinct from old.status then
    insert into public.svj_defect_events (svj_id, defect_id, kind, text, user_id)
    values (new.svj_id, new.id, 'stav', 'Stav: ' || app.svj_defect_status_label(new.status), auth.uid());
  end if;
  return null;
end $$;
drop trigger if exists svj_defect_after on public.svj_defects;
create trigger svj_defect_after after insert or update of status on public.svj_defects for each row execute function app.svj_defect_after();

create or replace function app.svj_touch() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then new.created_at := old.created_at; end if;
  return new;
end $$;
drop trigger if exists svj_repairs_touch on public.svj_repairs;
create trigger svj_repairs_touch before insert or update on public.svj_repairs for each row execute function app.svj_touch();

create or replace function app.svj_repair_before() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then new.created_by := auth.uid(); else new.created_by := old.created_by; end if;
  -- propojení s poptávkou mění jen funkce svj_repair_inquiry (kvůli kontrole vlastníka poptávky)
  if tg_op = 'UPDATE' and new.inquiry_id is distinct from old.inquiry_id and current_setting('app.svj_inquiry', true) is distinct from 'on' then
    new.inquiry_id := old.inquiry_id;
  elsif tg_op = 'INSERT' and current_setting('app.svj_inquiry', true) is distinct from 'on' then
    new.inquiry_id := null;
  end if;
  return new;
end $$;
drop trigger if exists svj_repair_before on public.svj_repairs;
create trigger svj_repair_before before insert or update on public.svj_repairs for each row execute function app.svj_repair_before();

/** Revize: příští termín = poslední + interval (bez poslední revize zůstane zadaný termín). Změna termínu = nová upozornění. */
create or replace function app.svj_revision_before() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.last_on is not null then new.next_on := (new.last_on + make_interval(months => new.interval_months))::date; end if;
  if new.next_on is null then raise exception 'zadejte datum poslední revize nebo příští termín' using errcode = '22023'; end if;
  -- stav upozornění mění jen denní úloha (app.svj_remind); nový termín = upozornění znovu
  if tg_op = 'INSERT' then new.reminded_for := null; new.reminded_stage := null;
  elsif new.next_on is distinct from old.next_on then new.reminded_for := null; new.reminded_stage := null;
  elsif current_setting('app.svj_remind', true) is distinct from 'on' then
    new.reminded_for := old.reminded_for; new.reminded_stage := old.reminded_stage;
  end if;
  if tg_op = 'UPDATE' then new.created_at := old.created_at; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists svj_revision_before on public.svj_revisions;
create trigger svj_revision_before before insert or update on public.svj_revisions for each row execute function app.svj_revision_before();

-- ── Založení SVJ ────────────────────────────────────────────────────────────
/** Založí SVJ s prvním domem; zakladatel je správce. Nejvýš 20 SVJ na uživatele, 5 nových za den. */
create or replace function public.svj_create(p_name text, p_ico text, p_building text, p_street text, p_city text, p_zip text,
                                             p_role text default 'vybor') returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  sid uuid;
  v_ico text := nullif(regexp_replace(coalesce(p_ico, ''), '\s', '', 'g'), '');
  v_zip text := nullif(btrim(coalesce(p_zip, '')), '');
begin
  if uid is null then raise exception 'přihlaste se' using errcode = '42501'; end if;
  if length(btrim(coalesce(p_name, ''))) < 2 then raise exception 'vyplňte název společenství' using errcode = '22023'; end if;
  if v_ico is not null and v_ico !~ '^\d{8}$' then raise exception 'IČO má 8 číslic' using errcode = '22023'; end if;
  if v_zip is not null and v_zip !~ '^\d{3} ?\d{2}$' then raise exception 'PSČ zadejte jako 5 číslic' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_street, ''))) < 2 or length(btrim(coalesce(p_city, ''))) < 2 then
    raise exception 'vyplňte ulici s číslem domu a obec' using errcode = '22023';
  end if;
  if p_role not in ('spravce', 'vybor') then raise exception 'neznámá role' using errcode = '22023'; end if;
  if (select count(*) from public.svj_members where user_id = uid) >= 20
     or (select count(*) from public.svj where created_by = uid and created_at > now() - interval '1 day') >= 5 then
    raise exception 'dosažen limit počtu společenství – napište nám na info@iremeslo.cz' using errcode = '53400';
  end if;
  insert into public.svj (name, ico, created_by) values (left(btrim(p_name), 200), v_ico, uid) returning id into sid;
  insert into public.svj_members (svj_id, user_id, role) values (sid, uid, p_role);
  insert into public.svj_buildings (svj_id, name, street, city, zip)
  values (sid, left(coalesce(nullif(btrim(p_building), ''), btrim(p_street)), 120), left(btrim(p_street), 200), left(btrim(p_city), 100), v_zip);
  return sid;
end $$;
revoke all on function public.svj_create(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.svj_create(text, text, text, text, text, text, text) to authenticated;

/** Nový odkaz pro hlášení závad (starý přestane platit). */
create or replace function public.svj_new_report_link(p_building uuid) returns text
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v text := encode(gen_random_bytes(16), 'hex');
begin
  if not exists (select 1 from public.svj_buildings where id = p_building and app.is_svj_member(svj_id)) then
    raise exception 'dům nenalezen' using errcode = '42501';
  end if;
  perform set_config('app.svj_token', 'on', true);
  update public.svj_buildings set report_token = v where id = p_building;
  perform set_config('app.svj_token', 'off', true);
  return v;
end $$;
revoke all on function public.svj_new_report_link(uuid) from public, anon;
grant execute on function public.svj_new_report_link(uuid) to authenticated;

-- ── Hlášení závad bez registrace ────────────────────────────────────────────
/** Veřejné údaje domu k formuláři hlášení (null = odkaz neplatí). */
create or replace function public.svj_report_info(p_token text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('building', b.name, 'street', b.street, 'city', b.city, 'svj', s.name)
  from public.svj_buildings b join public.svj s on s.id = b.svj_id
  where coalesce(p_token, '') ~ '^[0-9a-f]{32}$' and b.report_token = p_token and b.report_enabled
$$;
revoke all on function public.svj_report_info(text) from public;
grant execute on function public.svj_report_info(text) to anon, authenticated;

/** Text e-mailu členům o nové závadě. */
create or replace function app.svj_defect_email(d public.svj_defects) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
  b public.svj_buildings%rowtype;
  r record;
begin
  select * into b from public.svj_buildings where id = d.building_id;
  for r in select u.email from public.svj_members m join auth.users u on u.id = m.user_id where m.svj_id = d.svj_id and u.email is not null loop
    perform app.send_email(r.email,
      case when d.priority = 'havarie' then 'HAVÁRIE: ' else 'Nová závada: ' end || d.title || ' (' || b.name || ')',
      app.email_layout('Nová závada č. ' || d.number,
        '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#05264c"><strong>' || app.html_escape(d.title) || '</strong>'
        || case when d.priority = 'havarie' then ' <span style="color:#b42318;font-weight:700">– havárie</span>' when d.priority = 'vysoka' then ' – spěchá' else '' end || '</p>'
        || '<p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#556273">' || app.html_escape(b.name || ', ' || b.street || ', ' || b.city)
        || coalesce(' · ' || app.html_escape(d.location), '') || '</p>'
        || case when d.description <> '' then '<p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#05264c;white-space:pre-line">' || app.html_escape(left(d.description, 1500)) || '</p>' else '' end
        || coalesce('<p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#556273">Nahlásil(a): ' || app.html_escape(d.reporter_name) || '</p>', '')
        || '<p style="margin:0 0 24px"><a href="' || site || '/dum/zavady/' || d.id || '" style="display:inline-block;background:#fe820d;color:#05264c;'
        || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Otevřít závadu</a></p>'),
      'svj_defect');
  end loop;
end $$;
revoke all on function app.svj_defect_email(public.svj_defects) from public, anon, authenticated;

/** Nahlášení závady odkazem (bez přihlášení). Vrací číslo závady. */
create or replace function public.svj_report_defect(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  b public.svj_buildings%rowtype;
  d public.svj_defects%rowtype;
  v_src text := app.caller_ip_hash();
  v_title text := btrim(coalesce(p ->> 'title', ''));
  v_desc text := btrim(coalesce(p ->> 'description', ''));
  v_email text := nullif(lower(btrim(coalesce(p ->> 'email', ''))), '');
  v_folder text := nullif(p ->> 'photos_folder', '');
  v_prio text := case when p ->> 'priority' = 'havarie' then 'havarie' else 'bezna' end;
begin
  if coalesce(p ->> 'website', '') <> '' then raise exception 'odesláno automaticky' using errcode = '22023'; end if; -- past na roboty
  select * into b from public.svj_buildings where coalesce(p_token, '') ~ '^[0-9a-f]{32}$' and report_token = p_token and report_enabled;
  if not found then raise exception 'odkaz pro hlášení neplatí – požádejte výbor o nový' using errcode = '22023'; end if;
  if length(v_title) < 3 then raise exception 'napište stručně, co se stalo (aspoň 3 znaky)' using errcode = '22023'; end if;
  if length(btrim(coalesce(p ->> 'name', ''))) < 2 then raise exception 'vyplňte své jméno' using errcode = '22023'; end if;
  if v_email is null and nullif(btrim(coalesce(p ->> 'phone', '')), '') is null then
    raise exception 'vyplňte e-mail nebo telefon, ať se vám výbor může ozvat' using errcode = '22023';
  end if;
  if v_email is not null and (v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254) then raise exception 'neplatný e-mail' using errcode = '22023'; end if;
  if v_folder is not null and v_folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'neplatné fotky' using errcode = '22023'; end if;
  if v_folder is not null and exists (select 1 from public.svj_defects where photos_folder = v_folder::uuid) then raise exception 'fotky už patří jiné závadě' using errcode = '22023'; end if;
  if (v_src is not null and ((select count(*) from public.svj_defects where src_hash = v_src and created_at > now() - interval '1 hour') >= 5
      or (select count(*) from public.svj_defects where src_hash = v_src and created_at > now() - interval '1 day') >= 15))
     or (select count(*) from public.svj_defects where building_id = b.id and source = 'odkaz' and created_at > now() - interval '1 day') >= 30 then
    raise exception 'příliš mnoho hlášení, zkuste to prosím později nebo volejte výbor' using errcode = '53400';
  end if;

  perform set_config('app.svj_report', 'on', true);
  insert into public.svj_defects (svj_id, building_id, title, description, location, priority, source, reporter_name, reporter_email,
                                  reporter_phone, photos_folder, src_hash)
  values (b.svj_id, b.id, left(v_title, 120), left(v_desc, 4000), nullif(left(btrim(coalesce(p ->> 'location', '')), 120), ''), v_prio, 'odkaz',
          left(btrim(p ->> 'name'), 120), v_email, nullif(left(regexp_replace(btrim(coalesce(p ->> 'phone', '')), '\s+', ' ', 'g'), 30), ''),
          v_folder::uuid, v_src)
  returning * into d;
  perform set_config('app.svj_report', 'off', true);
  perform app.svj_defect_email(d);
  return jsonb_build_object('number', d.number);
end $$;
revoke all on function public.svj_report_defect(text, jsonb) from public;
grant execute on function public.svj_report_defect(text, jsonb) to anon, authenticated;

/** Závada zapsaná v aplikaci: upozornění ostatním členům (volá web po uložení). */
create or replace function public.svj_notify_defect(p_defect uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare d public.svj_defects%rowtype;
begin
  select * into d from public.svj_defects where id = p_defect and app.is_svj_member(svj_id) and created_at > now() - interval '10 minutes';
  if not found then return false; end if;
  if (select count(*) from public.svj_members where svj_id = d.svj_id) < 2 then return false; end if;
  perform app.svj_defect_email(d);
  return true;
end $$;
revoke all on function public.svj_notify_defect(uuid) from public, anon;
grant execute on function public.svj_notify_defect(uuid) to authenticated;

/** Vyřízení závady: oznámení nahlašovateli e-mailem (jen u hlášení odkazem s e-mailem; jednou za změnu stavu). */
create or replace function public.svj_tell_reporter(p_defect uuid, p_message text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d public.svj_defects%rowtype;
  b public.svj_buildings%rowtype;
begin
  select * into d from public.svj_defects where id = p_defect and app.is_svj_member(svj_id);
  if not found or d.reporter_email is null or d.source <> 'odkaz' then return false; end if;
  if (select count(*) from app.email_log where kind = 'svj_reporter' and to_email = d.reporter_email and created_at > now() - interval '1 day') >= 5 then
    raise exception 'tomuto člověku už dnes odešlo dost e-mailů' using errcode = '53400';
  end if;
  select * into b from public.svj_buildings where id = d.building_id;
  perform app.send_email(d.reporter_email, 'Vaše hlášení: ' || d.title, app.email_layout('Závada č. ' || d.number || ': ' || app.svj_defect_status_label(d.status),
    '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#556273">Děkujeme za nahlášení závady <strong style="color:#05264c">„'
    || app.html_escape(d.title) || '“</strong> v domě ' || app.html_escape(b.street || ', ' || b.city) || '.</p>'
    || '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#05264c">Stav: <strong>' || app.svj_defect_status_label(d.status) || '</strong></p>'
    || coalesce('<p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#05264c;white-space:pre-line">' || app.html_escape(nullif(left(btrim(p_message), 1500), '')) || '</p>', '')
    || '<p style="margin:0;font-size:13px;line-height:1.5;color:#556273">Zprávu poslal výbor společenství přes iRemeslo SVJ. Neodpovídejte na ni, kontakt na výbor najdete ve vchodu.</p>'),
    'svj_reporter');
  insert into public.svj_defect_events (svj_id, defect_id, kind, text, user_id)
  values (d.svj_id, d.id, 'poznamka', 'Oznámeno nahlašovateli e-mailem' || coalesce(': ' || nullif(left(btrim(p_message), 500), ''), ''), auth.uid());
  return true;
end $$;
revoke all on function public.svj_tell_reporter(uuid, text) from public, anon;
grant execute on function public.svj_tell_reporter(uuid, text) to authenticated;

-- ── Fotky závad (soukromé úložiště) ─────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('svj-photos', 'svj-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

/** Smí se nahrát fotka? Do nové složky kdokoli (hlášení odkazem), k uložené závadě jen člen SVJ. Nejvýš 6 fotek. */
create or replace function public.svj_photo_upload_ok(p_name text) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_folder text := split_part(p_name, '/', 1);
  d public.svj_defects%rowtype;
begin
  if p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8,32}\.(jpg|png|webp)$' then return false; end if;
  if (select count(*) from storage.objects where bucket_id = 'svj-photos' and name like v_folder || '/%') >= 6 then return false; end if;
  select * into d from public.svj_defects where photos_folder = v_folder::uuid;
  if found and not app.is_svj_member(d.svj_id) and d.created_at < now() - interval '1 hour' then return false; end if;
  if (select count(*) from storage.objects where bucket_id = 'svj-photos' and created_at > now() - interval '1 hour') >= 600 then return false; end if;
  return true;
end $$;

/** Vidět fotku smí jen člen SVJ, jehož závadě patří. */
create or replace function public.svj_photo_visible(p_name text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.svj_defects d where d.photos_folder::text = split_part(p_name, '/', 1) and app.is_svj_member(d.svj_id))
$$;

/** Smazat fotku: člen SVJ u své závady, nebo kdokoli ve složce, která ještě nepatří žádné závadě (rozpracované hlášení). */
create or replace function public.svj_photo_deletable(p_name text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and (public.svj_photo_visible(p_name)
          or not exists (select 1 from public.svj_defects d where d.photos_folder::text = split_part(p_name, '/', 1)))
$$;
revoke all on function public.svj_photo_upload_ok(text), public.svj_photo_visible(text), public.svj_photo_deletable(text) from public;
grant execute on function public.svj_photo_upload_ok(text), public.svj_photo_visible(text), public.svj_photo_deletable(text) to anon, authenticated;

drop policy if exists svj_photos_insert on storage.objects;
create policy svj_photos_insert on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'svj-photos' and public.svj_photo_upload_ok(name));
drop policy if exists svj_photos_select on storage.objects;
create policy svj_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'svj-photos' and public.svj_photo_visible(name));
drop policy if exists svj_photos_delete on storage.objects;
create policy svj_photos_delete on storage.objects for delete to anon, authenticated
  using (bucket_id = 'svj-photos' and public.svj_photo_deletable(name));

-- ── Přílohy (revizní zprávy, faktury) ───────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('svj-files', 'svj-files', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.svj_file_ok(p_name text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8,32}\.(pdf|jpg|png|webp)$'
     and app.is_svj_member(split_part(p_name, '/', 1)::uuid)
$$;
revoke all on function public.svj_file_ok(text) from public, anon;
grant execute on function public.svj_file_ok(text) to authenticated;

drop policy if exists svj_files_insert on storage.objects;
create policy svj_files_insert on storage.objects for insert to authenticated with check (bucket_id = 'svj-files' and public.svj_file_ok(name));
drop policy if exists svj_files_select on storage.objects;
create policy svj_files_select on storage.objects for select to authenticated using (bucket_id = 'svj-files' and public.svj_file_ok(name));
drop policy if exists svj_files_delete on storage.objects;
create policy svj_files_delete on storage.objects for delete to authenticated using (bucket_id = 'svj-files' and public.svj_file_ok(name));

-- ── Poptávka dodavatelům z opravy ───────────────────────────────────────────
/** Nabídky k poptávce (stejný tvar jako na stránce správy poptávky). */
create or replace function app.inquiry_offers_json(iid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', o.id, 'firm', c.name, 'ares_name', c.ares_name, 'ico', c.ico, 'city', c.city, 'web', c.web,
      'professions', (select jsonb_agg(p.name order by p.name) from public.company_professions cp join public.professions p on p.slug = cp.profession_slug where cp.company_id = c.id),
      'price', o.price, 'vat_note', o.vat_note, 'start_date', o.start_date, 'duration', o.duration, 'message', o.message,
      'valid_until', o.valid_until, 'status', o.status, 'created_at', o.created_at,
      'rating', app.company_rating(c.id),
      'reviews', (select coalesce(jsonb_agg(jsonb_build_object('rating', rv.rating, 'text', rv.text, 'author', rv.author, 'city', rv.city,
                    'created_at', rv.created_at, 'reply', rv.reply) order by rv.created_at desc), '[]'::jsonb)
                  from (select * from app.reviews where company_id = c.id and status = 'published' order by created_at desc limit 3) rv),
      'phone', case when o.status = 'accepted' then c.phone end,
      'email', case when o.status = 'accepted' then coalesce(c.email, (select u.email from public.memberships m join auth.users u on u.id = m.user_id
                                                                     where m.company_id = c.id and m.role = 'owner' order by m.created_at limit 1)) end)
      order by case o.status when 'accepted' then 0 when 'sent' then 1 else 2 end, o.price)
    from app.inquiry_offers o join public.companies c on c.id = o.company_id
    where o.inquiry_id = iid and o.status <> 'withdrawn'), '[]'::jsonb)
$$;
revoke all on function app.inquiry_offers_json(uuid) from public, anon, authenticated;

create or replace function public.inquiry_offers(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare iid uuid := app.inquiry_id_by_token(p_token);
begin
  if iid is null then return null; end if;
  return app.inquiry_offers_json(iid);
end $$;

/**
 * Poptávka z opravy: založí běžnou poptávku (submit_inquiry – potvrzení e-mailem, limity, upozornění firmám)
 * a propojí ji s opravou. Volá se z prohlížeče, aby limity platily pro adresu člena výboru.
 */
create or replace function public.svj_repair_inquiry(p_repair uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  r public.svj_repairs%rowtype;
  res jsonb;
begin
  select * into r from public.svj_repairs where id = p_repair and app.is_svj_member(svj_id) for update;
  if not found then raise exception 'oprava nenalezena' using errcode = '42501'; end if;
  if r.inquiry_id is not null and exists (select 1 from app.inquiries i where i.id = r.inquiry_id
       and (i.status = 'pending' and i.created_at > now() - interval '3 days' or i.status = 'open' and i.expires_at >= now())) then
    raise exception 'k opravě už běží poptávka' using errcode = '22023';
  end if;
  res := public.submit_inquiry(p);
  perform set_config('app.svj_inquiry', 'on', true);
  update public.svj_repairs set inquiry_id = (res ->> 'id')::uuid,
    status = case when status in ('pripravuje_se', 'zruseno') then 'poptavka' else status end
  where id = r.id;
  perform set_config('app.svj_inquiry', 'off', true);
  return res;
end $$;
revoke all on function public.svj_repair_inquiry(uuid, jsonb) from public, anon;
grant execute on function public.svj_repair_inquiry(uuid, jsonb) to authenticated;

/** Poptávka u opravy: stav a nabídky firem. */
create or replace function public.svj_repair_offers(p_repair uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  r public.svj_repairs%rowtype;
  i app.inquiries%rowtype;
begin
  select * into r from public.svj_repairs where id = p_repair and app.is_svj_member(svj_id);
  if not found or r.inquiry_id is null then return null; end if;
  select * into i from app.inquiries where id = r.inquiry_id;
  if not found then return null; end if;
  return jsonb_build_object('inquiry', jsonb_build_object('id', i.id, 'title', i.title, 'contact_email', i.contact_email,
      'status', case when i.status = 'pending' and i.created_at < now() - interval '3 days' then 'expired'
                     when i.status = 'open' and i.expires_at < now() then 'expired' else i.status end,
      'created_at', i.created_at, 'confirmed_at', i.confirmed_at, 'expires_at', i.expires_at, 'slug', i.slug),
    'offers', app.inquiry_offers_json(i.id));
end $$;
revoke all on function public.svj_repair_offers(uuid) from public, anon;
grant execute on function public.svj_repair_offers(uuid) to authenticated;

/** Výběr dodavatele z nabídek: přijme nabídku (stejně jako v e-mailu – ostatní firmy dostanou zprávu) a doplní opravu. */
create or replace function public.svj_repair_accept_offer(p_repair uuid, p_offer uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  r public.svj_repairs%rowtype;
  o app.inquiry_offers%rowtype;
  c public.companies%rowtype;
  token text := encode(gen_random_bytes(32), 'hex');
begin
  select * into r from public.svj_repairs where id = p_repair and app.is_svj_member(svj_id) for update;
  if not found or r.inquiry_id is null then raise exception 'oprava nenalezena' using errcode = '42501'; end if;
  select * into o from app.inquiry_offers where id = p_offer and inquiry_id = r.inquiry_id;
  if not found then raise exception 'nabídka nenalezena' using errcode = '22023'; end if;
  insert into app.inquiry_tokens (token_hash, inquiry_id) values (encode(digest(token, 'sha256'), 'hex'), r.inquiry_id);
  perform public.decide_offer(token, p_offer, 'accept');
  delete from app.inquiry_tokens where token_hash = encode(digest(token, 'sha256'), 'hex');
  select * into c from public.companies where id = o.company_id;
  update public.svj_repairs set
    supplier_name = left(c.name, 200), supplier_ico = case when c.ico ~ '^\d{8}$' then c.ico end,
    supplier_phone = left(c.phone, 30),
    supplier_email = coalesce(c.email, (select u.email from public.memberships m join auth.users u on u.id = m.user_id
                                        where m.company_id = c.id and m.role = 'owner' order by m.created_at limit 1)),
    price_estimate = o.price, status = case when status in ('pripravuje_se', 'poptavka') then 'objednano' else status end,
    ordered_on = coalesce(ordered_on, (now() at time zone 'Europe/Prague')::date)
  where id = r.id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.svj_repair_accept_offer(uuid, uuid) from public, anon;
grant execute on function public.svj_repair_accept_offer(uuid, uuid) to authenticated;

-- ── Přehled pro úvodní stránku ──────────────────────────────────────────────
create or replace function public.svj_overview(p_svj uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare today date := (now() at time zone 'Europe/Prague')::date;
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
    'revisions_soon', (select count(*) from public.svj_revisions where svj_id = p_svj and next_on between today and today + 60));
end $$;
revoke all on function public.svj_overview(uuid) from public, anon;
grant execute on function public.svj_overview(uuid) to authenticated;

-- ── Upozornění na revize ────────────────────────────────────────────────────
create or replace function app.svj_revision_kind_label(k text) returns text language sql immutable as $$
  select case k when 'elektro' then 'Revize elektroinstalace' when 'hromosvod' then 'Revize hromosvodu' when 'plyn' then 'Revize plynu'
    when 'komin' then 'Kontrola komínů' when 'vytah' then 'Prohlídka výtahu' when 'hasicaky' then 'Kontrola hasicích přístrojů'
    when 'hydranty' then 'Kontrola hydrantů' when 'kotelna' then 'Revize kotelny' else 'Revize' end
$$;

/** Denně: upozornění členům SVJ 30 a 7 dní před termínem revize a den po propadnutí. Vrací počet revizí. */
create or replace function app.process_svj_revision_reminders() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  today date := (now() at time zone 'Europe/Prague')::date;
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
  r record;
  m record;
  stage text;
  n int := 0;
begin
  for r in
    select v.*, b.name as bname, b.street, b.city
    from public.svj_revisions v join public.svj_buildings b on b.id = v.building_id
    where v.next_on <= today + 30 and v.next_on >= today - 30
    order by v.next_on limit 500
  loop
    stage := case when r.next_on < today then 'po' when r.next_on <= today + 7 then '7' else '30' end;
    -- každý stupeň (30 dní, 7 dní, po termínu) jen jednou; vyšší stupeň už nižší neposílá
    if r.reminded_for = r.next_on and array_position(array['30', '7', 'po'], r.reminded_stage) >= array_position(array['30', '7', 'po'], stage) then continue; end if;
    for m in select u.email from public.svj_members sm join auth.users u on u.id = sm.user_id where sm.svj_id = r.svj_id and u.email is not null loop
      perform app.send_email(m.email,
        case stage when 'po' then 'Propadlá revize: ' else 'Blíží se revize: ' end || r.title || ' (' || r.bname || ')',
        app.email_layout(case stage when 'po' then 'Termín revize propadl' else 'Blíží se termín revize' end,
          '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#05264c"><strong>' || app.html_escape(r.title) || '</strong> – '
          || app.html_escape(r.bname || ', ' || r.street || ', ' || r.city) || '</p>'
          || '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#556273">Termín: <strong style="color:#05264c">'
          || to_char(r.next_on, 'FMDD. FMMM. YYYY') || '</strong>'
          || case stage when 'po' then ' (propadl)' else ' (za ' || (r.next_on - today) || ' ' || case when r.next_on - today = 1 then 'den' when r.next_on - today between 2 and 4 then 'dny' else 'dní' end || ')' end || '</p>'
          || coalesce('<p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#556273">Dodavatel: ' || app.html_escape(r.supplier_name)
                      || coalesce(', ' || app.html_escape(r.supplier_phone), '') || '</p>', '')
          || '<p style="margin:0 0 24px"><a href="' || site || '/dum/revize" style="display:inline-block;background:#fe820d;color:#05264c;'
          || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Otevřít revize</a></p>'
          || '<p style="margin:0;font-size:13px;line-height:1.5;color:#556273">Po provedení revize zadejte v iRemeslo SVJ datum – příští termín se spočítá sám.</p>'),
        'svj_revision');
    end loop;
    perform set_config('app.svj_remind', 'on', true);
    update public.svj_revisions set reminded_for = r.next_on, reminded_stage = stage where id = r.id;
    perform set_config('app.svj_remind', 'off', true);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function app.process_svj_revision_reminders() from public, anon, authenticated;

/** Úklid opuštěných fotek z hlášení (složka bez závady starší než den). */
create or replace function app.cleanup_svj_photos() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_names text[];
begin
  with f as (
    select split_part(o.name, '/', 1) as folder, min(o.created_at) as first_at, array_agg(o.name) as names
    from storage.objects o where o.bucket_id = 'svj-photos' group by 1
  )
  select array_agg(n) into v_names from (
    select unnest(f.names) n from f
    where f.first_at < now() - interval '1 day' and not exists (select 1 from public.svj_defects d where d.photos_folder::text = f.folder)
    limit 1000) x;
  if v_names is null then return 0; end if;
  perform net.http_delete(
    url := rtrim(app.setting('supabase_url'), '/') || '/storage/v1/object/svj-photos',
    headers := jsonb_build_object('apikey', app.setting('supabase_publishable_key'), 'Content-Type', 'application/json'),
    timeout_milliseconds := 20000,
    body := jsonb_build_object('prefixes', to_jsonb(v_names)));
  return cardinality(v_names);
end $$;
revoke all on function app.cleanup_svj_photos() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('iremeslo-svj-revisions', '23 6 * * *', 'select app.process_svj_revision_reminders()');
    perform cron.schedule('iremeslo-cleanup-svj-photos', '41 3 * * *', 'select app.cleanup_svj_photos()');
  end if;
end $$;
