-- iŘemeslo – EET 2.0 (zákon č. 180/2026 Sb., rozhraní EET v4.1, ostrý provoz od 1. 1. 2027).
--
-- Firma si v Nastavení nahraje pokladní certifikát z DIS+ (soubor .p12 + heslo). Server z něj vezme
-- soukromý klíč a uloží ho ZAŠIFROVANÝ klíčem z proměnné prostředí na Vercelu (EET_CERT_KEY) –
-- databáze sama klíč k dešifrování nemá. Certifikát (veřejná část) se ukládá v čitelné podobě.
--
-- Evidují se kontaktní platby (hotově, kartou, QR při osobním kontaktu): zaplacení faktury
-- a příjmový pokladní doklad. Každá tržba má vlastní řádek v eet_records s pořadovým číslem
-- (číselná řada na pokladní zařízení), POK nebo chybou. Neodeslané tržby se posílají znovu
-- (prvni_zaslani = false) – zákon dává 48 hodin od uskutečnění tržby (§ 20).

create table if not exists public.eet_settings (
  company_id uuid primary key references public.companies(id) on delete cascade,
  enabled boolean not null default false,
  environment text not null default 'production' check (environment in ('production', 'playground')),
  eic text check (eic ~ '^CZ[0-9]{8,10}$'),
  unit_id int check (unit_id between 1 and 999999999),
  register_id text not null default 'iRemeslo' check (register_id ~ '^[0-9a-zA-Z.,:;/#_ -]{1,20}$'),
  timeout_ms int not null default 5000 check (timeout_ms between 2000 and 20000),
  cert_der text check (length(cert_der) < 8000),
  cert_subject text check (length(cert_subject) < 300),
  cert_not_after timestamptz,
  key_enc text check (length(key_enc) < 8000),
  next_seq bigint not null default 1 check (next_seq > 0),
  updated_at timestamptz not null default now()
);
alter table public.eet_settings enable row level security;
drop policy if exists eet_settings_read on public.eet_settings;
create policy eet_settings_read on public.eet_settings for select using (app.is_staff(company_id));
-- Nastavení a certifikát mění jen majitel firmy.
drop policy if exists eet_settings_insert on public.eet_settings;
create policy eet_settings_insert on public.eet_settings for insert with check (app.is_owner(company_id));
drop policy if exists eet_settings_update on public.eet_settings;
create policy eet_settings_update on public.eet_settings for update using (app.is_owner(company_id)) with check (app.is_owner(company_id));
revoke all on public.eet_settings from anon, authenticated;
grant select, insert on public.eet_settings to authenticated;
-- Číselnou řadu posouvá jen funkce eet_next_seq (sloupec next_seq nejde upravit ručně).
grant update (enabled, environment, eic, unit_id, register_id, timeout_ms, cert_der, cert_subject, cert_not_after, key_enc, updated_at)
  on public.eet_settings to authenticated;

create table if not exists public.eet_records (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  storno_of uuid references public.eet_records(id) on delete set null,
  environment text not null check (environment in ('production', 'playground')),
  verify_only boolean not null default false,
  eic text not null check (eic ~ '^CZ[0-9]{8,10}$'),
  unit_id int not null check (unit_id between 1 and 999999999),
  register_id text not null check (register_id ~ '^[0-9a-zA-Z.,:;/#_ -]{1,20}$'),
  seq text not null check (seq ~ '^[0-9a-zA-Z.,:;/#_ -]{1,25}$'),
  sale_at timestamptz not null,
  amount numeric(12,2) not null check (abs(amount) < 100000000),
  message_uuid uuid not null default gen_random_uuid(),
  status text not null default 'pending' check (status in ('pending', 'ok', 'error')),
  pok text check (length(pok) <= 64),
  test boolean,
  error_code int,
  error_text text check (length(error_text) <= 500),
  warnings jsonb not null default '[]'::jsonb,
  attempts int not null default 0,
  last_attempt_at timestamptz,
  received_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (company_id, register_id, seq)
);
create index if not exists eet_records_company_idx on public.eet_records (company_id, created_at desc);
create index if not exists eet_records_pending_idx on public.eet_records (company_id) where status = 'pending';
create index if not exists eet_records_document_idx on public.eet_records (document_id) where document_id is not null;
alter table public.eet_records enable row level security;
drop policy if exists eet_records_read on public.eet_records;
create policy eet_records_read on public.eet_records for select using (app.is_staff(company_id));
drop policy if exists eet_records_insert on public.eet_records;
create policy eet_records_insert on public.eet_records for insert with check (app.is_staff(company_id));
drop policy if exists eet_records_update on public.eet_records;
create policy eet_records_update on public.eet_records for update using (app.is_staff(company_id)) with check (app.is_staff(company_id));
revoke all on public.eet_records from anon, authenticated;
grant select, insert on public.eet_records to authenticated;
-- Po vytvoření se mění jen výsledek odeslání; údaje tržby (částka, čas, číslo) zůstávají.
grant update (status, pok, test, error_code, error_text, warnings, attempts, last_attempt_at, received_at) on public.eet_records to authenticated;

/** Přidělí další pořadové číslo tržby (atomicky). Vrací např. „2027-000001“. */
create or replace function public.eet_next_seq(p_company uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare n bigint;
begin
  if not app.is_staff(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  update public.eet_settings set next_seq = next_seq + 1 where company_id = p_company returning next_seq - 1 into n;
  if n is null then raise exception 'EET není nastavené' using errcode = '22023'; end if;
  return to_char(now() at time zone 'Europe/Prague', 'YYYY') || '-' || lpad(n::text, 6, '0');
end $$;
revoke all on function public.eet_next_seq(uuid) from public, anon;
grant execute on function public.eet_next_seq(uuid) to authenticated;
