-- iŘemeslo – druh termínu v kalendáři (schůzka, prohlídka, realizace, jiné) a vícedenní termín („do dne“).
-- Název je nově nepovinný – stačí druh (v kalendáři se pak ukáže „Prohlídka“ apod.).
-- Zpětně kompatibilní: nové sloupce s výchozí hodnotou, stávající termíny = „jiné“, jednodenní.

alter table public.calendar_events add column if not exists kind text not null default 'jine';
alter table public.calendar_events drop constraint if exists calendar_events_kind_check;
alter table public.calendar_events add constraint calendar_events_kind_check check (kind in ('schuzka', 'prohlidka', 'realizace', 'jine'));

alter table public.calendar_events add column if not exists day_to date;
alter table public.calendar_events drop constraint if exists calendar_events_day_to_check;
alter table public.calendar_events add constraint calendar_events_day_to_check check (day_to is null or (day_to >= day and day_to <= day + 366));

alter table public.calendar_events alter column title drop not null;

create or replace function app.calendar_events_check() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' and new.company_id <> old.company_id then
    raise exception 'termín nelze přesunout do jiné firmy' using errcode = '42501';
  end if;
  if new.job_id is not null and not exists (select 1 from public.jobs j where j.id = new.job_id and j.company_id = new.company_id) then
    raise exception 'zakázka nepatří firmě' using errcode = '42501';
  end if;
  new.title := nullif(btrim(new.title), '');
  new.note := nullif(btrim(new.note), '');
  -- jednodenní termín nemá „do“
  if new.day_to = new.day then new.day_to := null; end if;
  new.updated_at := now();
  return new;
end $$;
revoke all on function app.calendar_events_check() from public;

-- Výběr termínů v období (od–do se překrývá s obdobím)
create index if not exists calendar_events_company_day_to_idx on public.calendar_events (company_id, day_to) where day_to is not null;
