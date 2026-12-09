-- Veřejný adresář řemeslníků (pilot: Jihomoravský kraj, stavební obory CZ-NACE 41 a 43).
-- Zdroj: otevřená data ČSÚ – Registr ekonomických subjektů (res_data.csv), jen aktivní subjekty.
-- U fyzických osob ukládáme jen jméno a obec, ne adresu. Kdo nechce být vidět, stránku si skryje (hidden_at).
create table if not exists public.firm_directory (
  ico text primary key check (ico ~ '^[0-9]{8}$'),
  name text not null,
  obec text not null default '',
  okres text not null,
  nace text not null default '',
  person boolean not null default false,
  founded date,
  hidden_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists firm_directory_okres_name on public.firm_directory (okres, name) where hidden_at is null;
create index if not exists firm_directory_obec on public.firm_directory (obec) where hidden_at is null;

alter table public.firm_directory enable row level security;
drop policy if exists firm_directory_public on public.firm_directory;
create policy firm_directory_public on public.firm_directory for select to anon, authenticated using (hidden_at is null);
revoke insert, update, delete on public.firm_directory from anon, authenticated;
grant select on public.firm_directory to anon, authenticated;

-- Skrytí stránky na žádost (GDPR námitka). Kdokoli může stránku skrýt; vrátit ji umí jen správce v databázi.
create or replace function public.hide_directory_firm(p_ico text)
returns boolean language sql volatile security definer set search_path = public, pg_temp as $$
  update public.firm_directory set hidden_at = now(), updated_at = now()
  where ico = p_ico and hidden_at is null
  returning true;
$$;
revoke all on function public.hide_directory_firm(text) from public;
grant execute on function public.hide_directory_firm(text) to anon, authenticated;

-- Počty podle okresů (stránka /remeslnici).
create or replace function public.directory_counts()
returns table (okres text, n bigint) language sql stable security definer set search_path = public, pg_temp as $$
  select okres, count(*) from public.firm_directory where hidden_at is null group by okres;
$$;
revoke all on function public.directory_counts() from public;
grant execute on function public.directory_counts() to anon, authenticated;
