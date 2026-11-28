-- iŘemeslo – stroje, auta a nářadí: amortizace a provozní náklady → náklad na 1 km / hodinu / den.
-- Sazbu počítá společné jádro (packages/core, asset.ts); v kalkulaci zakázky se stroj vybere mezi výdaji.
-- Vidí a mění jen majitel a kancelář.

create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  kind text not null default 'machine' check (kind in ('vehicle', 'machine', 'tool')),
  unit text not null check (unit in ('km', 'hod', 'den')),
  purchase_price numeric(14,2) not null check (purchase_price >= 0),
  residual_value numeric(14,2) not null default 0 check (residual_value >= 0),
  lifetime_units integer not null check (lifetime_units > 0),
  running_cost numeric(12,2) not null default 0 check (running_cost >= 0),
  annual_costs numeric(14,2) not null default 0 check (annual_costs >= 0),
  units_per_year integer check (units_per_year is null or units_per_year > 0),
  purchased_on date,
  note text check (note is null or length(note) <= 500),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id),
  check (residual_value <= purchase_price)
);
create index if not exists assets_company_idx on public.assets (company_id, name);
alter table public.assets enable row level security;
grant select, insert, update, delete on public.assets to authenticated;
create policy assets_staff_read on public.assets for select using (app.is_staff(company_id));
create policy assets_staff_insert on public.assets for insert with check (app.can_write(company_id));
create policy assets_staff_update on public.assets for update using (app.can_write(company_id)) with check (app.can_write(company_id));
create policy assets_staff_delete on public.assets for delete using (app.can_write(company_id));
