-- iŘemeslo – vlastní termíny v kalendáři (schůzka, obhlídka, předání, dovoz materiálu…).
-- Termín je na jeden den, volitelně s časem od–do, poznámkou a vazbou na zakázku.
-- Vidí ho majitel a kancelář; zapisovat smí jen firma, která není v režimu „jen pro čtení“.
-- Zpětně kompatibilní: jen nová tabulka.

create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  day date not null,
  time_from time,
  time_to time,
  title text not null check (length(btrim(title)) between 1 and 200),
  note text check (note is null or length(note) <= 2000),
  job_id uuid references public.jobs(id) on delete set null,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (time_to is null or time_from is not null),
  check (time_to is null or time_to >= time_from)
);
create index if not exists calendar_events_company_day_idx on public.calendar_events (company_id, day);
create index if not exists calendar_events_job_idx on public.calendar_events (job_id) where job_id is not null;

alter table public.calendar_events enable row level security;
drop policy if exists calendar_events_read on public.calendar_events;
create policy calendar_events_read on public.calendar_events for select using (app.is_staff(company_id));
drop policy if exists calendar_events_insert on public.calendar_events;
create policy calendar_events_insert on public.calendar_events for insert with check (app.can_write(company_id));
drop policy if exists calendar_events_update on public.calendar_events;
create policy calendar_events_update on public.calendar_events for update using (app.can_write(company_id)) with check (app.can_write(company_id));
drop policy if exists calendar_events_delete on public.calendar_events;
create policy calendar_events_delete on public.calendar_events for delete using (app.can_write(company_id));
revoke all on public.calendar_events from anon;
grant select, insert, update, delete on public.calendar_events to authenticated;

-- Zakázka termínu musí patřit stejné firmě; firma termínu se nemění.
create or replace function app.calendar_events_check() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' and new.company_id <> old.company_id then
    raise exception 'termín nelze přesunout do jiné firmy' using errcode = '42501';
  end if;
  if new.job_id is not null and not exists (select 1 from public.jobs j where j.id = new.job_id and j.company_id = new.company_id) then
    raise exception 'zakázka nepatří firmě' using errcode = '42501';
  end if;
  new.title := btrim(new.title);
  new.note := nullif(btrim(new.note), '');
  new.updated_at := now();
  return new;
end $$;
revoke all on function app.calendar_events_check() from public;
drop trigger if exists calendar_events_check on public.calendar_events;
create trigger calendar_events_check before insert or update on public.calendar_events for each row execute function app.calendar_events_check();
