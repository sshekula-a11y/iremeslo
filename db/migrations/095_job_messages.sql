-- Komunikátor u zakázky: zprávy mezi správcem firmy (majitel, kancelář) a přiřazenými pracovníky.
-- Zpráva (kdy, kde, co), popis odvedené práce a fotky (před, po, dokumentace). Nepřečtené zprávy a upozornění e-mailem.

-- 1) Fotky dokumentace (vedle „před“ a „po“)
alter table public.attachments drop constraint if exists attachments_kind_check;
alter table public.attachments add constraint attachments_kind_check
  check (kind in ('photo_before', 'photo_after', 'photo_doc', 'receipt', 'other'));
alter policy attachments_worker_read on public.attachments
  using (job_id is not null and app.is_assigned(company_id, job_id) and kind in ('photo_before', 'photo_after', 'photo_doc'));
alter policy attachments_worker_insert on public.attachments
  with check ((job_id is not null) and app.is_assigned(company_id, job_id) and kind in ('photo_before', 'photo_after', 'photo_doc')
    and (created_by = (select auth.uid())));

-- 2) Zprávy
create table if not exists public.job_messages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  job_id uuid not null,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null default 'text' check (kind in ('text', 'work', 'photo')),
  body text check (body is null or length(body) between 1 and 4000),
  attachment_id uuid,
  created_at timestamptz not null default now(),
  foreign key (company_id, job_id) references public.jobs (company_id, id) on delete cascade,
  foreign key (company_id, attachment_id) references public.attachments (company_id, id) on delete cascade,
  check (body is not null or attachment_id is not null),
  check ((kind = 'photo') = (attachment_id is not null))
);
create index if not exists job_messages_job on public.job_messages (job_id, created_at);
create index if not exists job_messages_company on public.job_messages (company_id, created_at desc);

/** Kdo smí do vlákna zakázky: správce firmy, nebo pracovník přiřazený k zakázce. */
create or replace function app.can_chat(p_company uuid, p_job uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select (app.is_staff(p_company) or app.is_assigned(p_company, p_job))
     and not coalesce((select c.read_only from public.companies c where c.id = p_company), true)
$$;
revoke all on function app.can_chat(uuid, uuid) from public, anon;
grant execute on function app.can_chat(uuid, uuid) to authenticated;

alter table public.job_messages enable row level security;
drop policy if exists job_messages_read on public.job_messages;
create policy job_messages_read on public.job_messages for select to authenticated
  using (app.is_staff(company_id) or app.is_assigned(company_id, job_id));
drop policy if exists job_messages_insert on public.job_messages;
create policy job_messages_insert on public.job_messages for insert to authenticated
  with check (
    author_id = (select auth.uid()) and app.can_chat(company_id, job_id)
    and (attachment_id is null or exists (select 1 from public.attachments a
         where a.company_id = job_messages.company_id and a.id = job_messages.attachment_id and a.job_id = job_messages.job_id
           and a.kind in ('photo_before', 'photo_after', 'photo_doc')))
  );
drop policy if exists job_messages_delete on public.job_messages;
create policy job_messages_delete on public.job_messages for delete to authenticated
  using (app.can_write(company_id));
grant select, insert, delete on public.job_messages to authenticated;
revoke all on public.job_messages from anon;

-- 3) Přečteno (kdo kdy naposledy otevřel vlákno)
create table if not exists public.job_message_reads (
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, job_id)
);
alter table public.job_message_reads enable row level security;
revoke all on public.job_message_reads from anon, authenticated;

-- Jméno autora pro vlákno: zaměstnanec podle účtu, jinak role (e-mail se neukazuje).
create or replace function app.chat_author_name(p_company uuid, p_user uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select e.name from public.employees e where e.company_id = p_company and e.user_id = p_user order by e.active desc limit 1),
    (select case m.role when 'owner' then 'Vedoucí' when 'office' then 'Kancelář' else 'Pracovník' end
       from public.memberships m where m.company_id = p_company and m.user_id = p_user),
    'Bývalý člen')
$$;
revoke all on function app.chat_author_name(uuid, uuid) from public, anon, authenticated;

/** Vlákno zakázky (nejstarší nahoře) a zároveň označí přečtené. */
create or replace function public.job_thread(p_job uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare cid uuid;
begin
  select company_id into cid from public.jobs where id = p_job;
  if cid is null or not (app.is_staff(cid) or app.is_assigned(cid, p_job)) then
    raise exception 'k této zakázce nemáte přístup' using errcode = '42501';
  end if;
  insert into public.job_message_reads (user_id, job_id, read_at) values (auth.uid(), p_job, now())
  on conflict (user_id, job_id) do update set read_at = now();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', m.id, 'kind', m.kind, 'body', m.body, 'created_at', m.created_at, 'mine', m.author_id = auth.uid(),
      'author', app.chat_author_name(cid, m.author_id),
      'photo', case when a.id is not null then jsonb_build_object('path', a.path, 'kind', a.kind) end)
      order by m.created_at)
    from (select * from public.job_messages where job_id = p_job order by created_at desc limit 300) m
    left join public.attachments a on a.company_id = m.company_id and a.id = m.attachment_id), '[]'::jsonb);
end $$;
revoke all on function public.job_thread(uuid) from public, anon;
grant execute on function public.job_thread(uuid) to authenticated;

/** Nepřečtené zprávy přihlášeného po zakázkách (jen zakázky, kam smí). */
create or replace function public.job_unread(p_company uuid) returns table (job_id uuid, unread int, last_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.job_id, count(*) filter (where m.author_id <> auth.uid() and m.created_at > coalesce(r.read_at, '-infinity'))::int, max(m.created_at)
  from public.job_messages m
  left join public.job_message_reads r on r.job_id = m.job_id and r.user_id = auth.uid()
  where m.company_id = p_company and (app.is_staff(p_company) or app.is_assigned(p_company, m.job_id))
  group by m.job_id
$$;
revoke all on function public.job_unread(uuid) from public, anon;
grant execute on function public.job_unread(uuid) to authenticated;

-- 4) Upozornění e-mailem: druhé straně, nejvýš jednou za 30 minut ke stejné zakázce, jen když zprávu ještě nečetla.
create table if not exists app.job_message_notified (
  user_id uuid not null,
  job_id uuid not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, job_id)
);

create or replace function app.job_message_notify() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  j record;
  r record;
  from_staff boolean := app.is_staff(new.company_id);
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
  who text := app.chat_author_name(new.company_id, new.author_id);
  what text;
begin
  select id, number, title into j from public.jobs where id = new.job_id;
  what := case new.kind when 'photo' then 'Poslal(a) fotku.' when 'work' then 'Popis práce: ' || left(new.body, 300)
               else left(new.body, 300) end;
  for r in
    select u.id, u.email, (m.role in ('owner', 'office')) as staff
    from auth.users u join public.memberships m on m.user_id = u.id and m.company_id = new.company_id
    where u.id <> new.author_id and app.email_verified(u.id) and u.email is not null
      and (case when from_staff
                then m.role = 'worker' and exists (select 1 from public.job_labor l join public.employees e
                       on e.company_id = l.company_id and e.id = l.employee_id
                       where l.company_id = new.company_id and l.job_id = new.job_id and e.user_id = u.id and e.active)
                else m.role in ('owner', 'office') end)
  loop
    continue when exists (select 1 from app.job_message_notified n where n.user_id = r.id and n.job_id = new.job_id and n.sent_at > now() - interval '30 minutes');
    perform app.send_email(r.email, 'Nová zpráva k zakázce ' || j.number || ': ' || j.title, app.email_layout('Nová zpráva k zakázce',
      '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#556273"><strong style="color:#05264c">' || app.html_escape(who)
      || '</strong> k zakázce <strong style="color:#05264c">' || app.html_escape(j.number || ' ' || j.title) || '</strong>:</p>'
      || '<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#05264c;white-space:pre-line">' || app.html_escape(what) || '</p>'
      || '<p style="margin:0 0 24px"><a href="' || site || case when r.staff then '/app/zakazky/' || j.id || '#zpravy' else '/app/moje-zakazky/' || j.id end
      || '" style="display:inline-block;background:#fe820d;color:#05264c;font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Otevřít zprávy</a></p>'
      || '<p style="margin:0;font-size:13px;line-height:1.5;color:#556273">Další zprávy k této zakázce v příští půlhodině už e-mailem neposíláme – uvidíte je v aplikaci.</p>'),
      'job_message');
    insert into app.job_message_notified (user_id, job_id, sent_at) values (r.id, new.job_id, now())
    on conflict (user_id, job_id) do update set sent_at = now();
  end loop;
  return null;
end $$;
revoke all on function app.job_message_notify() from public, anon, authenticated;
drop trigger if exists job_messages_notify on public.job_messages;
create trigger job_messages_notify after insert on public.job_messages for each row execute function app.job_message_notify();
