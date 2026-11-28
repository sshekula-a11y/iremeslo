-- Oprava 041: v e-mailu s nabídkou datum platnosti odkazu (konec dne platnosti nabídky, ne půlnoc dalšího dne).
-- Funkce send_quote je v 041 už opravená; tento soubor ji jen znovu nasadí tam, kde 041 proběhla dřív.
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
