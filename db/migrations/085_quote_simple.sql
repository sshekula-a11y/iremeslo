-- 085: zjednodušení nabídky a oprava stavu zakázky.
-- 1) E-mail s nabídkou a připomínka bez ceny – zákazník ji uvidí až v odkazu.
-- 2) Odeslání (nové verze) nabídky vrátí zakázku na „Nabídka odeslána“ i ze stavu „Schváleno“,
--    pokud zákazník tuto ani novější nabídku nepřijal (oprava stavu nastaveného omylem tlačítkem Hotovo/Vrátit).
-- 3) set_job_done: „Hotovo“ a zpět. Vrácení obnoví stav před dokončením (dřív natvrdo „Schváleno“).

create or replace function public.send_quote(p_document uuid, p_email text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  d public.documents%rowtype;
  token text := encode(gen_random_bytes(32), 'hex');
  mail text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  link text;
  exp timestamptz;
  ver int;
  firm text;
  reply text;
  sent boolean := false;
begin
  select * into d from public.documents where id = p_document;
  if not found or not app.can_write(d.company_id) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  if d.type <> 'quote' then raise exception 'odeslat ke schválení jde jen cenovou nabídku' using errcode = '22023'; end if;
  if d.number is null or d.status in ('draft', 'canceled') then raise exception 'odeslat jde jen vystavenou nabídku' using errcode = '22023'; end if;
  if exists (select 1 from app.quote_decisions where document_id = d.id) then
    raise exception 'zákazník už o této nabídce rozhodl' using errcode = '23505';
  end if;
  if mail is not null and (length(mail) > 254 or mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'neplatný e-mail' using errcode = '22023';
  end if;
  if (select count(*) from app.quote_links where company_id = d.company_id and created_at > now() - interval '1 day') >= 100 then
    raise exception 'dnes už bylo odesláno příliš mnoho nabídek' using errcode = '53400';
  end if;

  -- platí do konce dne platnosti nabídky (Praha), nejméně 3 dny od odeslání
  exp := greatest(((coalesce(d.valid_until, current_date + 30) + 1)::timestamp at time zone 'Europe/Prague'), now() + interval '3 days');
  ver := app.quote_version(d.id);

  -- starší odkazy na tuto nabídku zrušit, odkazy na starší verze ke stejné zakázce označit jako nahrazené
  update app.quote_links set canceled_at = now() where document_id = d.id and canceled_at is null;
  if d.job_id is not null then
    update app.quote_links l set canceled_at = now(), superseded_by = d.id
    where l.job_id = d.job_id and l.company_id = d.company_id and l.document_id <> d.id and l.canceled_at is null
      and not exists (select 1 from app.quote_decisions q where q.document_id = l.document_id);
  end if;

  insert into app.quote_links (token_hash, company_id, document_id, job_id, version, sent_to, created_by, expires_at)
  values (encode(digest(token, 'sha256'), 'hex'), d.company_id, d.id, d.job_id, ver, mail, auth.uid(), exp);

  update public.documents set status = 'sent' where id = d.id and status = 'issued';
  if d.job_id is not null then
    update public.jobs set status = 'quote_sent' where id = d.job_id and company_id = d.company_id and status in ('inquiry', 'quote_sent', 'rejected', 'approved')
      and not exists (select 1 from app.quote_decisions q join public.documents qd on qd.id = q.document_id
                      where q.job_id = d.job_id and q.decision = 'accepted' and qd.status <> 'canceled' and qd.created_at > d.created_at);
  end if;
  insert into app.funnel_log (event) values ('quote_sent');

  link := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/') || '/nabidka/' || token;
  if mail is not null then
    firm := coalesce(d.snapshot #>> '{supplier,name}', (select name from public.companies where id = d.company_id));
    reply := coalesce(nullif(d.snapshot #>> '{supplier,email}', ''), (select email from public.companies where id = d.company_id),
                      app.company_notify_email(d.company_id, auth.uid()));
    sent := app.send_email_reply(mail, 'Cenová nabídka ' || d.number || ' – ' || firm, app.email_layout('Cenová nabídka ' || app.html_escape(d.number),
      '<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#556273"><strong style="color:#05264c">' || app.html_escape(firm)
      || '</strong> vám posílá cenovou nabídku' || case when ver > 1 then ' (' || ver || '. verze)' else '' end || '.</p>'
      || '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px;font-size:16px;color:#05264c">'
      || case when d.valid_until is not null then '<tr><td style="padding:2px 16px 2px 0;color:#556273">Platí do</td><td>'
              || to_char(d.valid_until, 'FMDD. FMMM. YYYY') || '</td></tr>' else '' end
      || '</table>'
      || '<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#556273">Nabídku si prohlédněte a jedním kliknutím ji přijměte, nebo odmítněte. Nic neinstalujete ani se nikde neregistrujete.</p>'
      || '<p style="margin:0 0 24px"><a href="' || link || '" style="display:inline-block;background:#fe820d;color:#05264c;'
      || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Zobrazit nabídku</a></p>'
      || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Odkaz platí do ' || to_char((exp - interval '1 second') at time zone 'Europe/Prague', 'FMDD. FMMM. YYYY')
      || '. Na tento e-mail můžete odpovědět – zpráva půjde přímo firmě. Tlačítko nefunguje? Zkopírujte odkaz do prohlížeče:<br>'
      || '<a href="' || link || '" style="color:#b4540a;word-break:break-all">' || link || '</a></p>'),
      'quote', reply);
  end if;
  return jsonb_build_object('link', link, 'expires_at', exp, 'emailed', sent, 'version', ver);
end $$;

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

/** Tlačítko Hotovo (p_done) a „Vrátit mezi rozpracované“. Vrací nový stav. */
create or replace function public.set_job_done(p_job uuid, p_done boolean) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  j public.jobs%rowtype;
  prev text;
begin
  select * into j from public.jobs where id = p_job;
  if not found or not app.can_write(j.company_id) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  if p_done then
    if j.status not in ('inquiry', 'quote_sent', 'approved', 'in_progress', 'rejected') then
      raise exception 'zakázka je už vyfakturovaná nebo zaplacená' using errcode = '22023';
    end if;
    update public.jobs set status = 'done' where id = j.id;
    return 'done';
  end if;
  if j.status <> 'done' then raise exception 'zakázka není dokončená' using errcode = '22023'; end if;
  select a.diff -> 'status' ->> 0 into prev from public.audit_log a
  where a.company_id = j.company_id and a.table_name = 'jobs' and a.row_id = j.id and a.diff -> 'status' ->> 1 = 'done'
  order by a.at desc limit 1;
  if prev is null or prev not in ('inquiry', 'quote_sent', 'approved', 'in_progress', 'rejected') then
    prev := case when exists (select 1 from app.quote_decisions q where q.job_id = j.id and q.decision = 'accepted') then 'approved'
                 when exists (select 1 from app.quote_links l where l.job_id = j.id) then 'quote_sent' else 'inquiry' end;
  end if;
  update public.jobs set status = prev where id = j.id;
  return prev;
end $$;
revoke all on function public.set_job_done(uuid, boolean) from public, anon;
grant execute on function public.set_job_done(uuid, boolean) to authenticated;
