-- Dotaz zákazníka k cenové nabídce (termín realizace, materiál, cena, rozsah…) přímo z odkazu na nabídku.
-- Dotaz se uloží k nabídce, firmě přijde e-mailem (odpověď jde rovnou zákazníkovi) a připomínky nabídky se zastaví –
-- zákazník je v kontaktu. Přijmout nebo odmítnout jde i potom.

create table if not exists app.quote_questions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  topic text not null check (topic in ('realizace', 'cena', 'rozsah', 'jine')),
  question text not null check (length(question) between 5 and 2000),
  name text,
  email text,
  phone text,
  ip_hash text,
  created_at timestamptz not null default now()
);
create index if not exists quote_questions_document on app.quote_questions (document_id, created_at);
alter table app.quote_questions enable row level security;

create or replace function public.ask_quote(p_token text, p_topic text, p_question text, p_name text default null,
                                            p_email text default null, p_phone text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  l app.quote_links%rowtype;
  d public.documents%rowtype;
  v_q text := btrim(coalesce(p_question, ''));
  v_name text := nullif(left(btrim(coalesce(p_name, '')), 120), '');
  v_mail text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_phone text := nullif(left(btrim(coalesce(p_phone, '')), 40), '');
  topic_label text;
  firm_mail text;
  reply text;
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
begin
  if p_topic not in ('realizace', 'cena', 'rozsah', 'jine') then raise exception 'neznámé téma dotazu' using errcode = '22023'; end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'odkaz neplatí' using errcode = '22023'; end if;
  select * into l from app.quote_links where token_hash = encode(digest(p_token, 'sha256'), 'hex');
  if not found or l.canceled_at is not null then raise exception 'odkaz neplatí' using errcode = '22023'; end if;
  select * into d from public.documents where id = l.document_id;
  if d.status = 'canceled' then raise exception 'nabídka byla stornována' using errcode = '22023'; end if;
  if l.superseded_by is not null then raise exception 'nabídku nahradila novější verze' using errcode = '22023'; end if;
  if l.expires_at < now() then raise exception 'platnost nabídky vypršela' using errcode = '22023'; end if;
  if length(v_q) < 5 then raise exception 'napište prosím svůj dotaz' using errcode = '22023'; end if;
  if length(v_q) > 2000 then raise exception 'dotaz je příliš dlouhý' using errcode = '22023'; end if;
  if v_mail is not null and (length(v_mail) > 254 or v_mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'neplatný e-mail' using errcode = '22023';
  end if;
  if v_phone is not null and v_phone !~ '^[0-9 +()/-]{6,40}$' then raise exception 'neplatný telefon' using errcode = '22023'; end if;
  if (select count(*) from app.quote_questions q where q.document_id = d.id and q.created_at > now() - interval '1 day') >= 5 then
    raise exception 'dnes už jste poslali hodně dotazů – počkejte prosím na odpověď firmy' using errcode = '54000';
  end if;
  reply := coalesce(v_mail, l.sent_to, nullif(d.snapshot #>> '{customer,email}', ''));

  insert into app.quote_questions (document_id, company_id, job_id, topic, question, name, email, phone, ip_hash)
  values (d.id, d.company_id, d.job_id, p_topic, v_q, v_name, reply, v_phone, app.caller_ip_hash());
  -- zákazník je v kontaktu → automatické připomínky nabídky už neposílat
  update app.quote_links set reminders_off = true where document_id = d.id and reminder_of is null and canceled_at is null;

  topic_label := case p_topic when 'realizace' then 'termín a průběh realizace' when 'cena' then 'cena a platba'
                              when 'rozsah' then 'rozsah prací a materiál' else 'jiný dotaz' end;
  firm_mail := app.company_notify_email(d.company_id, l.created_by);
  if firm_mail is not null then
    perform app.send_email_reply(firm_mail,
      'Dotaz k nabídce ' || d.number || ' – ' || coalesce(v_name, 'zákazník'),
      app.email_layout('Zákazník má dotaz k nabídce',
        '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#556273"><strong style="color:#05264c">'
        || app.html_escape(coalesce(v_name, 'Zákazník')) || '</strong> se ptá k cenové nabídce <strong style="color:#05264c">'
        || app.html_escape(d.number) || '</strong> na ' || app.kc(d.total_due) || ' – téma: <strong style="color:#05264c">' || topic_label || '</strong>.</p>'
        || '<p style="margin:0 0 16px;padding:12px 14px;background:#f4f6f9;border-radius:12px;font-size:15px;line-height:1.5;color:#05264c;white-space:pre-line">'
        || app.html_escape(v_q) || '</p>'
        || '<p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#556273">'
        || case when reply is not null then 'Odpovězte na tento e-mail – odpověď půjde přímo zákazníkovi (' || app.html_escape(reply) || ').'
                else 'Zákazník nezadal e-mail.' end
        || case when v_phone is not null then ' Telefon: <strong style="color:#05264c">' || app.html_escape(v_phone) || '</strong>.' else '' end
        || ' Když je potřeba nabídku upravit, upravte zakázku a pošlete novou verzi. Automatické připomínky nabídky jsme zastavili.</p>'
        || case when d.job_id is not null then '<p style="margin:0 0 24px"><a href="' || site || '/app/zakazky/' || d.job_id
                || '" style="display:inline-block;background:#fe820d;color:#05264c;font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Otevřít zakázku</a></p>' else '' end),
      'quote_question', reply);
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.ask_quote(text, text, text, text, text, text) from public;
grant execute on function public.ask_quote(text, text, text, text, text, text) to anon, authenticated;

/** Řemeslník: stav nabídky (poslední odeslání, připomínky, dotazy a rozhodnutí zákazníka). */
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
                 from app.quote_decisions q where q.document_id = d.id),
    'questions', coalesce((select jsonb_agg(jsonb_build_object('topic', q.topic, 'question', q.question, 'name', q.name, 'email', q.email,
                                   'phone', q.phone, 'at', q.created_at) order by q.created_at desc)
                           from app.quote_questions q where q.document_id = d.id), '[]'::jsonb)) end
  from public.documents d where d.id = p_document
$$;
revoke all on function public.quote_status(uuid) from public, anon;
grant execute on function public.quote_status(uuid) to authenticated;
