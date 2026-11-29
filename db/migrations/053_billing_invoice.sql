-- iŘemeslo – zálohová faktura za předplatné (PDF s logem iRemeslo a QR platbou) v e-mailu.
-- PDF vytvoří web (react-pdf) hned po výběru tarifu a předá ho sem; databáze ho pošle jako přílohu.
-- Výzvy k prodloužení z cronu chodí bez přílohy, s odkazem na fakturu v aplikaci (tam jde stáhnout PDF).

/** E-mail s přílohami: p_attachments = [{"filename": "...pdf", "content": "<base64>"}]. */
create or replace function app.send_email_att(p_to text, p_subject text, p_html text, p_kind text, p_attachments jsonb) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  api_key text;
  req bigint;
begin
  select decrypted_secret into api_key from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if coalesce(api_key, '') = '' then
    insert into app.email_log (to_email, kind, error) values (p_to, p_kind, 'chybí klíč Resend (administrace → E-maily)');
    return false;
  end if;
  req := net.http_post(
    url := 'https://api.resend.com/emails',
    body := jsonb_build_object('from', app.setting('mail_from'), 'to', jsonb_build_array(p_to), 'subject', p_subject, 'html', p_html)
            || case when p_attachments is not null and jsonb_array_length(p_attachments) > 0 then jsonb_build_object('attachments', p_attachments) else '{}'::jsonb end,
    headers := jsonb_build_object('Authorization', 'Bearer ' || api_key, 'Content-Type', 'application/json'),
    timeout_milliseconds := 15000
  );
  insert into app.email_log (to_email, kind, request_id) values (p_to, p_kind, req);
  return true;
exception when others then
  insert into app.email_log (to_email, kind, error) values (p_to, p_kind, left(sqlerrm, 300));
  return false;
end $$;

/** Výzva k platbě / zálohová faktura e-mailem; s PDF v příloze, když ho web vytvořil. */
drop function if exists app.billing_order_email(app.billing_orders);
create or replace function app.billing_order_email(o app.billing_orders, p_pdf text default null) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  mail text := app.billing_email(o.company_id);
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
  pname text := (select name from public.plans where id = o.plan_id);
  per text := case o.billing_interval when 'year' then 'rok' else 'měsíc' end;
  row_style text := '<tr><td style="padding:3px 16px 3px 0;color:#556273">';
  html text;
begin
  if mail is null then return false; end if;
  html := app.email_layout('Faktura za předplatné ' || app.html_escape(pname),
    '<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#556273">Děkujeme za výběr tarifu <strong style="color:#05264c">'
    || app.html_escape(pname) || '</strong> na ' || per || '. '
    || case when p_pdf is not null then 'Zálohovou fakturu s QR platbou posíláme v příloze.' else 'Zálohovou fakturu s QR platbou najdete v aplikaci.' end || '</p>'
    || '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px;font-size:16px;color:#05264c">'
    || row_style || 'Částka</td><td style="font-weight:700">' || app.kc(o.total) || '</td></tr>'
    || row_style || 'Účet</td><td style="font-weight:700">' || app.html_escape(app.setting('billing_account')) || '</td></tr>'
    || row_style || 'Variabilní symbol</td><td style="font-weight:700">' || o.vs || '</td></tr>'
    || row_style || 'Splatnost</td><td>' || to_char(o.due_date, 'FMDD. FMMM. YYYY') || '</td></tr>'
    || '</table>'
    || case when o.credit > 0 then '<p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#556273">Z ceny jsme odečetli '
         || app.kc(round(o.credit * (100 + app.billing_vat_pct()) / 100, 2)) || ' za nevyčerpané dny dosavadního tarifu.</p>' else '' end
    || '<p style="margin:0 0 24px"><a href="' || site || '/app/predplatne/faktura/' || o.id || '" style="display:inline-block;background:#fe820d;color:#05264c;'
    || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Zobrazit fakturu a QR platbu</a></p>'
    || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Zálohová faktura není daňový doklad. Daňový doklad vám pošleme hned po připsání platby'
    || case when o.starts = 'payment' then ' a tarif se zapne.' else '; tarif bude platit od konce současného období.' end
    || ' Částka je včetně ' || app.billing_vat_pct() || ' % DPH.</p>');
  return app.send_email_att(mail, 'Faktura za předplatné iRemeslo.cz – ' || pname || ' (VS ' || o.vs || ')', html, 'billing_order',
    case when p_pdf is not null then jsonb_build_array(jsonb_build_object('filename', 'faktura-iremeslo-' || o.vs || '.pdf', 'content', p_pdf)) end);
end $$;

/** Objednávka už e-mail neposílá sama – po vytvoření PDF ho pošle billing_send_invoice (s přílohou). */
create or replace function public.billing_order(p_company uuid, p_plan text, p_interval text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  c jsonb;
  o app.billing_orders%rowtype;
  vs text;
  sub public.subscriptions%rowtype;
begin
  if not app.is_owner(p_company) then raise exception 'předplatné objednává majitel firmy' using errcode = '42501'; end if;
  if coalesce(app.setting('billing_iban'), '') = '' then
    raise exception 'platby převodem zatím nejsou nastavené – napište nám prosím na info@iremeslo.cz' using errcode = 'P0001';
  end if;
  if (select count(*) from app.billing_orders where company_id = p_company and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'příliš mnoho objednávek za hodinu – zkuste to prosím později' using errcode = 'P0001';
  end if;
  c := app.billing_calc(p_company, p_plan, p_interval);
  select * into sub from public.subscriptions where company_id = p_company;
  update app.billing_orders set status = 'canceled' where company_id = p_company and status = 'pending';
  vs := to_char(current_date, 'YYYY') || lpad((nextval('app.billing_vs_seq') % 1000000)::text, 6, '0');
  insert into app.billing_orders (company_id, plan_id, billing_interval, kind, starts, price, credit, base, vat, total, vs, due_date, created_by)
  values (p_company, p_plan, p_interval, c ->> 'kind', c ->> 'starts', (c ->> 'price')::numeric, (c ->> 'credit')::numeric,
          (c ->> 'base')::numeric, (c ->> 'vat')::numeric, (c ->> 'total')::numeric, vs,
          case when c ->> 'starts' = 'period_end' and sub.period_end is not null then greatest(sub.period_end, current_date + 7) else current_date + 14 end,
          auth.uid())
  returning * into o;
  update public.subscriptions set cancel_at_period_end = false where company_id = p_company and cancel_at_period_end;
  return to_jsonb(o) - 'created_by' - 'payment_id';
end $$;

/** Pošle majiteli zálohovou fakturu k čekající objednávce (PDF z webu v base64; bez něj jen odkaz). */
create or replace function public.billing_send_invoice(p_company uuid, p_order bigint, p_pdf text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare o app.billing_orders%rowtype;
begin
  if not app.is_owner(p_company) then raise exception 'jen majitel firmy' using errcode = '42501'; end if;
  select * into o from app.billing_orders where id = p_order and company_id = p_company and status = 'pending';
  if not found then raise exception 'faktura už není aktuální' using errcode = 'P0002'; end if;
  if (select count(*) from app.email_log where kind = 'billing_order' and to_email = app.billing_email(p_company) and created_at > now() - interval '1 hour') >= 6 then
    raise exception 'fakturu jsme vám už několikrát poslali – zkuste to prosím později' using errcode = 'P0001';
  end if;
  if p_pdf is not null and (length(p_pdf) > 3000000 or p_pdf !~ '^JVBER[A-Za-z0-9+/=]+$') then
    raise exception 'neplatné PDF' using errcode = '22023';
  end if;
  return app.billing_order_email(o, p_pdf);
end $$;

/** Data zálohové faktury (stránka i PDF): objednávka, odběratel, dodavatel, účet. */
create or replace function public.billing_invoice(p_company uuid, p_order bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if not app.is_staff(p_company) then raise exception 'nemáte přístup' using errcode = '42501'; end if;
  select jsonb_build_object('id', o.id, 'vs', o.vs, 'status', o.status, 'issued_on', (o.created_at at time zone 'Europe/Prague')::date,
      'due_date', o.due_date, 'plan_name', p.name, 'billing_interval', o.billing_interval, 'kind', o.kind, 'starts', o.starts,
      'price', o.price, 'credit', o.credit, 'base', o.base, 'vat', o.vat, 'total', o.total, 'vat_pct', app.billing_vat_pct(),
      'start_date', (app.billing_calc(p_company, o.plan_id, o.billing_interval) ->> 'start_date'),
      'operator', app.setting('billing_operator')::jsonb, 'account', app.setting('billing_account'), 'iban', app.setting('billing_iban'),
      'customer', jsonb_build_object('name', c.name, 'ico', c.ico, 'dic', c.dic, 'street', c.street, 'city', c.city, 'zip', c.zip))
    into r
  from app.billing_orders o join public.plans p on p.id = o.plan_id join public.companies c on c.id = o.company_id
  where o.id = p_order and o.company_id = p_company;
  return r;
end $$;

-- Výzvy k prodloužení z cronu dál volají app.billing_order_email(o) – bez přílohy, s odkazem na fakturu.

revoke all on function app.send_email_att(text, text, text, text, jsonb), app.billing_order_email(app.billing_orders, text) from public, anon, authenticated;
revoke all on function public.billing_send_invoice(uuid, bigint, text), public.billing_invoice(uuid, bigint) from public, anon;
grant execute on function public.billing_send_invoice(uuid, bigint, text), public.billing_invoice(uuid, bigint) to authenticated;
