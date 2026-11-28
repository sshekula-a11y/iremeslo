-- iŘemeslo – schválení cenové nabídky zákazníkem (audit P0: obchodní proces zakázka → nabídka → schválení).
-- Řemeslník pošle vystavenou nabídku e-mailem nebo odkazem. Zákazník ji bez registrace přijme, nebo odmítne.
--  * odkaz: 256 bitů náhody, v databázi jen otisk SHA-256, platí do konce platnosti nabídky (min. 3 dny)
--  * rozhodnutí jen jednou (primární klíč podle dokladu + zámek řádku), uloží se jméno, čas, poznámka a otisk IP
--  * nová verze nabídky ke stejné zakázce zneplatní odkazy na starší (zákazník uvidí „nahrazena novější verzí“)
--  * stav zakázky: odeslání → „nabídka odeslána“, přijetí → „odsouhlaseno“, odmítnutí → „odmítnuto“
--  * e-mail řemeslníkovi i potvrzení zákazníkovi; přijetí nabídky NENÍ podpis smlouvy o dílo (smlouva je zvlášť)
--  * historie zakázky: změny zakázky a jejích dokladů (audit log) + odeslání, otevření a rozhodnutí o nabídce

create table if not exists app.quote_links (
  token_hash text primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  job_id uuid,
  version int not null default 1,
  sent_to text,
  created_by uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  opened_at timestamptz,
  canceled_at timestamptz,
  superseded_by uuid references public.documents(id) on delete set null
);
create index if not exists quote_links_document on app.quote_links (document_id);
create index if not exists quote_links_job on app.quote_links (job_id);
alter table app.quote_links enable row level security;

create table if not exists app.quote_decisions (
  document_id uuid primary key references public.documents(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  job_id uuid,
  decision text not null check (decision in ('accepted', 'rejected')),
  name text not null,
  note text,
  email text,
  user_agent text,
  ip_hash text,
  decided_at timestamptz not null default now()
);
create index if not exists quote_decisions_job on app.quote_decisions (job_id);
alter table app.quote_decisions enable row level security;

alter table app.funnel_log drop constraint if exists funnel_log_event_check;
alter table app.funnel_log add constraint funnel_log_event_check
  check (event in ('inquiry_submitted', 'inquiry_confirmed', 'contact_view', 'offer_sent', 'offer_accepted',
                   'quote_sent', 'quote_accepted', 'quote_rejected'));

/** Verze nabídky v rámci zakázky: 1., 2., … vystavená nabídka (stornované se nepočítají). */
create or replace function app.quote_version(p_document uuid) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select count(*)::int from public.documents o
                   where o.company_id = d.company_id and o.job_id = d.job_id and o.type = 'quote' and o.number is not null
                     and o.status <> 'canceled' and coalesce(o.issued_at, o.created_at) <= coalesce(d.issued_at, d.created_at)), 1)
  from public.documents d where d.id = p_document
$$;
revoke all on function app.quote_version(uuid) from public, anon, authenticated;

/** E-mail, na který jde řemeslníkovi oznámení: kdo odkaz poslal, jinak majitel firmy. */
create or replace function app.company_notify_email(p_company uuid, p_user uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select u.email from auth.users u join public.memberships m on m.user_id = u.id and m.company_id = p_company
      where u.id = p_user and m.role in ('owner', 'office')),
    (select u.email from public.memberships m join auth.users u on u.id = m.user_id
      where m.company_id = p_company and m.role = 'owner' order by m.created_at limit 1))
$$;
revoke all on function app.company_notify_email(uuid, uuid) from public, anon, authenticated;

/** Řemeslník: pošle vystavenou nabídku zákazníkovi (e-mailem, nebo jen vrátí odkaz ke zkopírování). */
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
    update public.jobs set status = 'quote_sent' where id = d.job_id and company_id = d.company_id and status in ('inquiry', 'quote_sent', 'rejected');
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
      || '<tr><td style="padding:2px 16px 2px 0;color:#556273">Cena celkem</td><td style="font-weight:700">' || app.kc(d.total_due) || '</td></tr>'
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
revoke all on function public.send_quote(uuid, text) from public, anon;
grant execute on function public.send_quote(uuid, text) to authenticated;

/** Řemeslník: zruší platné odkazy na nabídku (třeba poslané na špatný e-mail). */
create or replace function public.cancel_quote_link(p_document uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update app.quote_links set canceled_at = now()
  where document_id = p_document and canceled_at is null and app.can_write(company_id);
end $$;
revoke all on function public.cancel_quote_link(uuid) from public, anon;
grant execute on function public.cancel_quote_link(uuid) to authenticated;

/** Veřejně: nabídka podle odkazu. Stav open / accepted / rejected / expired / superseded / invalid. */
create or replace function public.get_quote(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  l app.quote_links%rowtype;
  d public.documents%rowtype;
  q app.quote_decisions%rowtype;
  st text;
  newer text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return jsonb_build_object('state', 'invalid'); end if;
  select * into l from app.quote_links where token_hash = encode(digest(p_token, 'sha256'), 'hex');
  if not found then return jsonb_build_object('state', 'invalid'); end if;
  select * into d from public.documents where id = l.document_id;
  if not found or d.status = 'canceled' then return jsonb_build_object('state', 'invalid'); end if;
  select * into q from app.quote_decisions where document_id = d.id;

  st := case when q.document_id is not null then q.decision
             when l.superseded_by is not null then 'superseded'
             when l.canceled_at is not null then 'invalid'
             when l.expires_at < now() then 'expired'
             else 'open' end;
  if st = 'invalid' then return jsonb_build_object('state', 'invalid'); end if;
  if st = 'superseded' then
    select number into newer from public.documents where id = l.superseded_by;
    return jsonb_build_object('state', 'superseded', 'supplier', d.snapshot #>> '{supplier,name}', 'number', d.number, 'newer', newer);
  end if;
  if st = 'expired' then return jsonb_build_object('state', 'expired', 'supplier', d.snapshot #>> '{supplier,name}', 'number', d.number); end if;
  if l.opened_at is null then update app.quote_links set opened_at = now() where token_hash = l.token_hash; end if;

  return jsonb_build_object(
    'state', st,
    'version', l.version,
    'expires_at', l.expires_at,
    'decision', case when q.document_id is not null then jsonb_build_object('decision', q.decision, 'name', q.name, 'note', q.note, 'decided_at', q.decided_at) end,
    'document', jsonb_build_object('type', d.type, 'number', d.number, 'issue_date', d.issue_date, 'taxable_date', d.taxable_date,
                                   'due_date', d.due_date, 'valid_until', d.valid_until, 'total_due', d.total_due, 'snapshot', d.snapshot),
    'theme', (select invoice_theme from public.companies where id = d.company_id)
  );
end $$;
revoke all on function public.get_quote(text) from public;
grant execute on function public.get_quote(text) to anon, authenticated;

/** Veřejně: zákazník nabídku přijme, nebo odmítne. Jen jednou; řemeslník i zákazník dostanou e-mail. */
create or replace function public.decide_quote(p_token text, p_decision text, p_name text, p_note text default null,
                                               p_email text default null, p_user_agent text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  l app.quote_links%rowtype;
  d public.documents%rowtype;
  v_name text := left(btrim(coalesce(p_name, '')), 120);
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 2000), '');
  v_mail text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  firm text;
  firm_mail text;
  cust_mail text;
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
  accepted boolean := p_decision = 'accepted';
  word text;
begin
  if p_decision not in ('accepted', 'rejected') then raise exception 'neznámé rozhodnutí' using errcode = '22023'; end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'odkaz neplatí' using errcode = '22023'; end if;
  select * into l from app.quote_links where token_hash = encode(digest(p_token, 'sha256'), 'hex') for update;
  if not found then raise exception 'odkaz neplatí' using errcode = '22023'; end if;
  select * into d from public.documents where id = l.document_id for update;
  if d.status = 'canceled' then raise exception 'nabídka byla stornována' using errcode = '22023'; end if;
  if exists (select 1 from app.quote_decisions where document_id = d.id) then
    raise exception 'o nabídce už bylo rozhodnuto' using errcode = '23505';
  end if;
  if l.superseded_by is not null then raise exception 'nabídku nahradila novější verze' using errcode = '22023'; end if;
  if l.canceled_at is not null then raise exception 'odkaz neplatí' using errcode = '22023'; end if;
  if l.expires_at < now() then raise exception 'platnost nabídky vypršela' using errcode = '22023'; end if;
  if accepted and length(v_name) < 3 then raise exception 'napište prosím své jméno' using errcode = '22023'; end if;
  if v_mail is not null and (length(v_mail) > 254 or v_mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'neplatný e-mail' using errcode = '22023';
  end if;
  cust_mail := coalesce(v_mail, l.sent_to, nullif(d.snapshot #>> '{customer,email}', ''));

  insert into app.quote_decisions (document_id, company_id, job_id, decision, name, note, email, user_agent, ip_hash)
  values (d.id, d.company_id, d.job_id, p_decision, coalesce(nullif(v_name, ''), 'zákazník'), v_note, cust_mail,
          left(p_user_agent, 300), app.caller_ip_hash());
  update app.quote_links set canceled_at = coalesce(canceled_at, now()) where document_id = d.id and token_hash <> l.token_hash;

  if d.job_id is not null then
    if accepted then
      update public.jobs set status = 'approved' where id = d.job_id and company_id = d.company_id and status in ('inquiry', 'quote_sent', 'rejected');
    else
      update public.jobs set status = 'rejected' where id = d.job_id and company_id = d.company_id and status in ('inquiry', 'quote_sent');
    end if;
  end if;
  insert into app.funnel_log (event) values (case when accepted then 'quote_accepted' else 'quote_rejected' end);

  word := case when accepted then 'přijal' else 'odmítl' end;
  firm := coalesce(d.snapshot #>> '{supplier,name}', (select name from public.companies where id = d.company_id));
  firm_mail := app.company_notify_email(d.company_id, l.created_by);
  if firm_mail is not null then
    perform app.send_email_reply(firm_mail,
      case when accepted then 'Nabídka ' || d.number || ' přijata' else 'Nabídka ' || d.number || ' odmítnuta' end
        || ' – ' || coalesce(nullif(v_name, ''), 'zákazník'),
      app.email_layout(case when accepted then 'Zákazník přijal nabídku' else 'Zákazník nabídku odmítl' end,
        '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#556273"><strong style="color:#05264c">'
        || app.html_escape(coalesce(nullif(v_name, ''), 'Zákazník')) || '</strong> ' || word || ' cenovou nabídku <strong style="color:#05264c">'
        || app.html_escape(d.number) || '</strong> na ' || app.kc(d.total_due) || ' (' || to_char(now() at time zone 'Europe/Prague', 'FMDD. FMMM. YYYY HH24:MI') || ').</p>'
        || case when v_note is not null then '<p style="margin:0 0 16px;padding:12px 14px;background:#f4f6f9;border-radius:12px;font-size:15px;line-height:1.5;color:#05264c;white-space:pre-line">'
                || app.html_escape(v_note) || '</p>' else '' end
        || case when accepted then '<p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#556273">Zakázka je teď <strong>odsouhlasená</strong>. Další krok: smlouva o dílo s podpisem, termín v kalendáři a záloha.</p>'
                else '<p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#556273">Zakázka je označená jako odmítnutá. Upravenou nabídku můžete poslat znovu.</p>' end
        || case when d.job_id is not null then '<p style="margin:0 0 24px"><a href="' || site || '/app/zakazky/' || d.job_id
                || '" style="display:inline-block;background:#fe820d;color:#05264c;font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Otevřít zakázku</a></p>' else '' end),
      'quote_decision', cust_mail);
  end if;

  if cust_mail is not null then
    perform app.send_email_reply(cust_mail,
      case when accepted then 'Potvrzení: přijali jste nabídku ' else 'Potvrzení: odmítli jste nabídku ' end || d.number || ' – ' || firm,
      app.email_layout(case when accepted then 'Nabídku jste přijali' else 'Nabídku jste odmítli' end,
        '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#556273">' || case when accepted then 'Přijali' else 'Odmítli' end
        || ' jste cenovou nabídku <strong style="color:#05264c">' || app.html_escape(d.number) || '</strong> firmy <strong style="color:#05264c">'
        || app.html_escape(firm) || '</strong> na ' || app.kc(d.total_due) || ' dne ' || to_char(now() at time zone 'Europe/Prague', 'FMDD. FMMM. YYYY v HH24:MI') || '.</p>'
        || case when accepted then '<p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#556273">Firma se vám ozve kvůli termínu. Přijetí nabídky vyjadřuje souhlas s cenou a rozsahem prací; '
                || 'nejde o podpis smlouvy o dílo – tu vám firma případně pošle zvlášť.</p>'
                else '<p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#556273">Firmě jsme dali vědět. Pokud by vám vyhovovala upravená nabídka, odpovězte na tento e-mail.</p>' end
        || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Nabídku si můžete kdykoli znovu zobrazit: <a href="' || site || '/nabidka/' || p_token
        || '" style="color:#b4540a;word-break:break-all">' || site || '/nabidka/' || p_token || '</a>. Na tento e-mail můžete odpovědět – zpráva půjde přímo firmě.</p>'),
      'quote_decision', coalesce(nullif(d.snapshot #>> '{supplier,email}', ''), firm_mail));
  end if;
  return jsonb_build_object('ok', true, 'decision', p_decision);
end $$;
revoke all on function public.decide_quote(text, text, text, text, text, text) from public;
grant execute on function public.decide_quote(text, text, text, text, text, text) to anon, authenticated;

/** Řemeslník: stav nabídky (poslední odkaz a rozhodnutí zákazníka). */
create or replace function public.quote_status(p_document uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when app.is_staff(d.company_id) then jsonb_build_object(
    'version', app.quote_version(d.id),
    'link', (select jsonb_build_object('created_at', l.created_at, 'expires_at', l.expires_at, 'sent_to', l.sent_to, 'opened_at', l.opened_at,
               'state', case when l.superseded_by is not null then 'superseded' when l.canceled_at is not null then 'canceled'
                             when l.expires_at < now() then 'expired' else 'active' end,
               'newer', (select number from public.documents where id = l.superseded_by))
             from app.quote_links l where l.document_id = d.id order by l.created_at desc limit 1),
    'decision', (select jsonb_build_object('decision', q.decision, 'name', q.name, 'note', q.note, 'email', q.email, 'decided_at', q.decided_at)
                 from app.quote_decisions q where q.document_id = d.id)) end
  from public.documents d where d.id = p_document
$$;
revoke all on function public.quote_status(uuid) from public, anon;
grant execute on function public.quote_status(uuid) to authenticated;

/** Řemeslník: historie zakázky – změny zakázky a jejích dokladů, odeslání a rozhodnutí o nabídkách. Nejnovější nahoře. */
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
    select jsonb_build_object('at', l.created_at, 'kind', 'quote_sent', 'who', u.email, 'number', d.number, 'version', l.version, 'to', l.sent_to)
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
