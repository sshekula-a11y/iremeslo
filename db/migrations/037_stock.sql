-- iŘemeslo – sklad: skladové zásoby firmy (materiál, spotřební zboží, nářadí na prodej).
-- Položku lze přidat, upravit a smazat; množství se mění jen pohybem (příjem, výdej – volitelně na zakázku –
-- a inventura), takže je vždy vidět, kdo co kdy přidal nebo vydal. Vidí a mění jen majitel a kancelář.

create table if not exists public.stock_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 160),
  unit text not null default 'ks' check (length(unit) between 1 and 12),
  qty numeric(12,2) not null default 0 check (qty >= 0),
  min_qty numeric(12,2) check (min_qty is null or min_qty >= 0),
  purchase_price numeric(14,2) not null default 0 check (purchase_price >= 0),
  location text check (location is null or length(location) <= 80),
  code text check (code is null or length(code) <= 40),
  note text check (note is null or length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id)
);
create index if not exists stock_items_company_idx on public.stock_items (company_id, name);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  item_id uuid not null,
  kind text not null check (kind in ('in', 'out', 'count')),
  delta numeric(12,2) not null,
  qty_after numeric(12,2) not null,
  job_id uuid,
  note text check (note is null or length(note) <= 300),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (company_id, item_id) references public.stock_items (company_id, id) on delete cascade,
  foreign key (company_id, job_id) references public.jobs (company_id, id) on delete set null (job_id)
);
create index if not exists stock_movements_item_idx on public.stock_movements (item_id, created_at desc);
create index if not exists stock_movements_job_idx on public.stock_movements (company_id, job_id) where job_id is not null;
create index if not exists stock_movements_created_by_idx on public.stock_movements (created_by);

alter table public.stock_items enable row level security;
alter table public.stock_movements enable row level security;
grant select, insert, update, delete on public.stock_items to authenticated;
grant select on public.stock_movements to authenticated;

create policy stock_items_staff_read on public.stock_items for select using (app.is_staff(company_id));
create policy stock_items_staff_insert on public.stock_items for insert with check (app.can_write(company_id) and qty = 0);
create policy stock_items_staff_update on public.stock_items for update using (app.can_write(company_id)) with check (app.can_write(company_id));
create policy stock_items_staff_delete on public.stock_items for delete using (app.can_write(company_id));
create policy stock_movements_staff_read on public.stock_movements for select using (app.is_staff(company_id));

-- Množství nejde změnit úpravou položky – jen pohybem přes stock_move (aby historie seděla).
create or replace function app.stock_qty_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.qty is distinct from old.qty and coalesce(current_setting('app.stock_move', true), '') <> 'on' then
    raise exception 'množství měňte příjmem, výdejem nebo inventurou' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists stock_items_qty_guard on public.stock_items;
create trigger stock_items_qty_guard before update on public.stock_items for each row execute function app.stock_qty_guard();

/**
 * Pohyb na skladě: 'in' příjem (+), 'out' výdej (−, volitelně na zakázku), 'count' inventura (nastaví skutečný stav).
 * Vrací nový stav. Výdej nad stav skladu neprojde.
 */
create or replace function public.stock_move(p_item uuid, p_kind text, p_qty numeric, p_job uuid default null, p_note text default null) returns numeric
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  it public.stock_items%rowtype;
  d numeric(12,2);
  after numeric(12,2);
begin
  select * into it from public.stock_items where id = p_item for update;
  if not found or not app.can_write(it.company_id) then raise exception 'položka nenalezena' using errcode = '42501'; end if;
  if p_kind not in ('in', 'out', 'count') then raise exception 'neznámý pohyb' using errcode = '22023'; end if;
  if p_qty is null or p_qty < 0 or (p_kind <> 'count' and p_qty = 0) then raise exception 'zadejte množství' using errcode = '22023'; end if;
  if p_qty > 9999999999 then raise exception 'příliš velké množství' using errcode = '22023'; end if;
  if p_job is not null and not exists (select 1 from public.jobs where id = p_job and company_id = it.company_id) then
    raise exception 'zakázka nepatří k firmě' using errcode = '22023';
  end if;
  d := case p_kind when 'in' then p_qty when 'out' then -p_qty else p_qty - it.qty end;
  after := it.qty + d;
  if after < 0 then raise exception 'na skladě je jen % %', replace(rtrim(to_char(it.qty, 'FM999999999990.99'), '.'), '.', ','), it.unit using errcode = '22023'; end if;
  perform set_config('app.stock_move', 'on', true);
  update public.stock_items set qty = after where id = it.id;
  perform set_config('app.stock_move', 'off', true);
  insert into public.stock_movements (company_id, item_id, kind, delta, qty_after, job_id, note, created_by)
  values (it.company_id, it.id, p_kind, d, after, case when p_kind = 'out' then p_job end, nullif(left(btrim(coalesce(p_note, '')), 300), ''), auth.uid());
  return after;
end $$;
revoke all on function public.stock_move(uuid, text, numeric, uuid, text) from public, anon;
grant execute on function public.stock_move(uuid, text, numeric, uuid, text) to authenticated;
revoke all on function app.stock_qty_guard() from public, anon, authenticated;
