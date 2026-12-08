-- iŘemeslo – automatická připomínka cenové nabídky zákazníkovi.
-- Nabídka poslaná e-mailem, o které zákazník nerozhodl: 3. den a 7. den po odeslání mu přijde připomínka
-- (nejvýš dvě, jen 8–18 h pražského času, ne když odkaz do 12 hodin vyprší). Řemeslník ji může u nabídky vypnout.
--  * původní odkaz se v databázi drží jen jako otisk, proto připomínka nese NOVÝ odkaz (řádek s reminder_of);
--    starý odkaz z prvního e-mailu dál platí, rozhodnutí přes kterýkoli z nich zruší ostatní (decide_quote)
--  * nové odeslání, zrušení odkazu, novější verze i rozhodnutí zastaví další připomínky (odkazy se zruší)
--  * stav pro řemeslníka (quote_status) bere původní odkaz; „otevřel“ = první otevření kteréhokoli odkazu

alter table app.quote_links add column if not exists reminder_of text references app.quote_links(token_hash) on delete cascade;
alter table app.quote_links add column if not exists reminders_off boolean not null default false;
alter table app.quote_links add column if not exists reminders_sent int not null default 0;
alter table app.quote_links add column if not exists last_reminded_at timestamptz;
create index if not exists quote_links_reminder_of on app.quote_links (reminder_of);
create index if not exists quote_links_reminders_due on app.quote_links (created_at)
  where reminder_of is null and sent_to is not null and canceled_at is null and reminders_sent < 2;

/** Kdy má jít další připomínka (null = už žádná). */
create or replace function app.quote_next_reminder(l app.quote_links) returns timestamptz
language sql immutable as $$
  select case when l.reminder_of is null and l.sent_to is not null and not l.reminders_off and l.reminders_sent < 2
              then l.created_at + case l.reminders_sent when 0 then interval '3 days' else interval '7 days' end end
$$;

/** Řemeslník: zapne nebo vypne připomínky u nabídky (platný odkaz poslaný e-mailem). */
create or replace function public.set_quote_reminders(p_document uuid, p_on boolean) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  n int;
begin
  if not exists (select 1 from public.documents d where d.id = p_document and app.can_write(d.company_id)) then
    raise exception 'nemáte oprávnění' using errcode = '42501';
  end if;
  update app.quote_links set reminders_off = not coalesce(p_on, true)
  where document_id = p_document and reminder_of is null and canceled_at is null and sent_to is not null;
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.set_quote_reminders(uuid, boolean) from public, anon;
grant execute on function public.set_quote_reminders(uuid, boolean) to authenticated;

/** Plánovač: pošle splatné připomínky. p_force = bez kontroly denní doby (testy). Vrací počet odeslaných. */
create or replace function app.process_quote_reminders(p_force boolean default false) returns int
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  l app.quote_links%rowtype;
  d public.documents%rowtype;
  token text;
  link text;
  firm text;
  reply text;
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
  h int := extract(hour from now() at time zone 'Europe/Prague');
  n int := 0;
  opened boolean;
begin
  if not p_force and (h < 8 or h >= 18) then return 0; end if;
  for l in
    select q.* from app.quote_links q
    join public.documents doc on doc.id = q.document_id
    where q.reminder_of is null and q.sent_to is not null and q.canceled_at is null and q.superseded_by is null
      and not q.reminders_off and q.reminders_sent < 2
      and q.expires_at > now() + interval '12 hours'
      and app.quote_next_reminder(q) <= now()
      and doc.status not in ('canceled', 'draft')
      and not exists (select 1 from app.quote_decisions qd where qd.document_id = q.document_id)
    order by q.created_at
    limit 200
    for update of q skip locked
  loop
    select * into d from public.documents where id = l.document_id;
    token := encode(gen_random_bytes(32), 'hex');
    insert into app.quote_links (token_hash, company_id, document_id, job_id, version, sent_to, created_by, expires_at, reminder_of)
    values (encode(digest(token, 'sha256'), 'hex'), l.company_id, l.document_id, l.job_id, l.version, l.sent_to, l.created_by, l.expires_at, l.token_hash);
    update app.quote_links set reminders_sent = reminders_sent + 1, last_reminded_at = now() where token_hash = l.token_hash;

    opened := exists (select 1 from app.quote_links o where (o.token_hash = l.token_hash or o.reminder_of = l.token_hash) and o.opened_at is not null);
    link := site || '/nabidka/' || token;
    firm := coalesce(d.snapshot #>> '{supplier,name}', (select name from public.companies where id = d.company_id));
    reply := coalesce(nullif(d.snapshot #>> '{supplier,email}', ''), (select email from public.companies where id = d.company_id),
                      app.company_notify_email(d.company_id, l.created_by));
    perform app.send_email_reply(l.sent_to, 'Připomínka: cenová nabídka ' || d.number || ' – ' || firm,
      app.email_layout('Čeká na vás cenová nabídka',
        '<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#556273">Dobrý den, <strong style="color:#05264c">' || app.html_escape(firm)
        || '</strong> vám ' || to_char(l.created_at at time zone 'Europe/Prague', 'FMDD. FMMM.') || ' poslala cenovou nabídku <strong style="color:#05264c">'
        || app.html_escape(d.number) || '</strong>'
        || case when opened then ' a zatím od vás nemá odpověď.' else ', kterou jste zatím neotevřeli.' end || '</p>'
        || '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px;font-size:16px;color:#05264c">'
        || '<tr><td style="padding:2px 16px 2px 0;color:#556273">Cena celkem</td><td style="font-weight:700">' || app.kc(d.total_due) || '</td></tr>'
        || '<tr><td style="padding:2px 16px 2px 0;color:#556273">Platí do</td><td>'
        || to_char((l.expires_at - interval '1 second') at time zone 'Europe/Prague', 'FMDD. FMMM. YYYY') || '</td></tr>'
        || '</table>'
        || '<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#556273">Nabídku jedním kliknutím přijmete, nebo odmítnete – firma tak bude vědět, jak plánovat. Pokud máte dotaz, odpovězte na tento e-mail.</p>'
        || '<p style="margin:0 0 24px"><a href="' || link || '" style="display:inline-block;background:#fe820d;color:#05264c;'
        || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Zobrazit nabídku</a></p>'
        || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">'
        || case when l.reminders_sent = 0 then 'Pokud nabídku nechcete, stačí ji v odkazu odmítnout a další připomínka už nepřijde. '
                else 'Tohle je poslední připomínka, další už nepošleme. ' end
        || 'Tlačítko nefunguje? Zkopírujte odkaz do prohlížeče:<br>'
        || '<a href="' || link || '" style="color:#b4540a;word-break:break-all">' || link || '</a></p>'),
      'quote_reminder', reply);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function app.process_quote_reminders(boolean) from public, anon, authenticated;

/** Řemeslník: stav nabídky (poslední odeslání, připomínky a rozhodnutí zákazníka). */
create or replace function public.quote_status(p_document uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when app.is_staff(d.company_id) then jsonb_build_object(
    'version', app.quote_version(d.id),
    'link', (select jsonb_build_object('created_at', l.created_at, 'expires_at', l.expires_at, 'sent_to', l.sent_to,
               'opened_at', (select min(o.opened_at) from app.quote_links o where o.token_hash = l.token_hash or o.reminder_of = l.token_hash),
               'state', case when l.superseded_by is not null then 'superseded' when l.canceled_at is not null then 'canceled'
                             when l.expires_at < now() then 'expired' else 'active' end,
               'newer', (select number from public.documents where id = l.superseded_by),
               'reminders', jsonb_build_object('sent', l.reminders_sent, 'last', l.last_reminded_at, 'off', l.reminders_off,
                               'next', case when l.canceled_at is null and l.superseded_by is null then app.quote_next_reminder(l) end))
             from app.quote_links l where l.document_id = d.id and l.reminder_of is null order by l.created_at desc limit 1),
    'decision', (select jsonb_build_object('decision', q.decision, 'name', q.name, 'note', q.note, 'email', q.email, 'decided_at', q.decided_at)
                 from app.quote_decisions q where q.document_id = d.id)) end
  from public.documents d where d.id = p_document
$$;
revoke all on function public.quote_status(uuid) from public, anon;
grant execute on function public.quote_status(uuid) to authenticated;

/** Řemeslník: historie zakázky – změny zakázky a jejích dokladů, odeslání, připomínky a rozhodnutí o nabídkách. */
create or replace function public.job_history(p_company uuid, p_job uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.is_staff(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  if not exists (select 1 from public.jobs where id = p_job and company_id = p_company) then raise exception 'zakázka nenalezena' using errcode = 'P0002'; end if;
  return coalesce((select jsonb_agg(e order by (e ->> 'at') desc) from (
    select jsonb_build_object('at', a.at, 'kind', 'job_' || a.action, 'who', u.email,
             'changes', case when a.action = 'update' then (select jsonb_object_agg(k, a.diff -> k) from jsonb_object_keys(a.diff) k
                                                            where k in ('status', 'title', 'date_from', 'date_to', 'client_id', 'site_address')) end) as e
    from public.audit_log a left join auth.users u on u.id = a.actor
    where a.company_id = p_company and a.table_name = 'jobs' and a.row_id = p_job
    union all
    select jsonb_build_object('at', a.at, 'kind', 'doc_' || a.action, 'who', u.email, 'doc_type', d.type, 'number', coalesce(d.number, a.diff ->> 'number'),
             'changes', case when a.action = 'update' then (select jsonb_object_agg(k, a.diff -> k) from jsonb_object_keys(a.diff) k where k in ('status', 'number')) end)
    from public.audit_log a join public.documents d on d.id = a.row_id and d.company_id = p_company
    left join auth.users u on u.id = a.actor
    where a.company_id = p_company and a.table_name = 'documents' and d.job_id = p_job
      and (a.action <> 'update' or a.diff ?| array['status', 'number'])
    union all
    select jsonb_build_object('at', l.created_at, 'kind', case when l.reminder_of is null then 'quote_sent' else 'quote_reminded' end,
             'who', case when l.reminder_of is null then u.email end, 'number', d.number, 'version', l.version, 'to', l.sent_to)
    from app.quote_links l join public.documents d on d.id = l.document_id left join auth.users u on u.id = l.created_by
    where l.company_id = p_company and l.job_id = p_job
    union all
    select jsonb_build_object('at', l.opened_at, 'kind', 'quote_opened', 'number', d.number)
    from app.quote_links l join public.documents d on d.id = l.document_id
    where l.company_id = p_company and l.job_id = p_job and l.opened_at is not null
    union all
    select jsonb_build_object('at', q.decided_at, 'kind', 'quote_' || q.decision, 'who', q.name, 'number', d.number, 'note', q.note)
    from app.quote_decisions q join public.documents d on d.id = q.document_id
    where q.company_id = p_company and q.job_id = p_job
  ) x(e)), '[]'::jsonb);
end $$;
revoke all on function public.job_history(uuid, uuid) from public, anon;
grant execute on function public.job_history(uuid, uuid) to authenticated;

-- Každou hodinu (v 35. minutě); odesílá se jen 8–18 h pražského času.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'iremeslo-quote-reminders';
    perform cron.schedule('iremeslo-quote-reminders', '35 * * * *', 'select app.process_quote_reminders()');
  end if;
end $$;
