-- iŘemeslo – zkušební období prodlouženo z 30 dní na 3 měsíce (90 dní), jednou na IČO jako dosud.
-- Platí pro firmy založené od nasazení této migrace. Už běžící zkušební období se nemění
-- (záznamy v app.trial_claims a subscriptions zůstávají, jak byly).
create or replace function app.trial_days() returns int language sql immutable as $$ select 90 $$;
alter function app.trial_days() set search_path = public, pg_temp;
revoke all on function app.trial_days() from public;

update public.plans set name = 'Zkušební 3 měsíce' where id = 'zkusebni';

-- E-mail „zapomenuté heslo“ bez účtu (045) zval na „30 dní zdarma“: stejná funkce, jen nový text.
create or replace function public.request_password_reset(p_email text) returns boolean
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_src text := app.caller_ip_hash();
  uid uuid;
  token text;
  link text;
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'neplatný e-mail' using errcode = '22023'; end if;
  if v_src is not null and (select count(*) from app.password_reset_log where src_hash = v_src and created_at > now() - interval '1 hour') >= 10 then
    return true;
  end if;
  insert into app.password_reset_log (src_hash, email_hash) values (v_src, encode(digest(v_email, 'sha256'), 'hex'));
  select id into uid from auth.users where lower(email) = v_email;
  if uid is null then
    -- Účet s touto adresou není. Na stránce to neprozradíme, ale majiteli adresy napíšeme, co dělat dál
    -- (nejvýš jednou za 24 hodin na stejnou adresu, ať to nejde zneužít k obtěžování).
    if not exists (select 1 from app.password_reset_log where email_hash = encode(digest(v_email, 'sha256'), 'hex')
                   and no_account_sent and created_at > now() - interval '24 hours') then
      update app.password_reset_log set no_account_sent = true
      where id = (select max(id) from app.password_reset_log where email_hash = encode(digest(v_email, 'sha256'), 'hex'));
      perform app.send_email(v_email, 'Účet na iRemeslo.cz', app.email_layout('K tomuto e-mailu nemáme účet',
        '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#556273">Někdo (nejspíš vy) požádal o nové heslo pro adresu '
        || '<strong style="color:#05264c">' || app.html_escape(v_email) || '</strong>. K této adrese ale na iRemeslo.cz žádný účet není.</p>'
        || '<ul style="margin:0 0 16px;padding-left:20px;font-size:15px;line-height:1.6;color:#556273">'
        || '<li><strong style="color:#05264c">Zadávali jste poptávku?</strong> Účet nepotřebujete – poptávku spravujete odkazem z e-mailu, který jste dostali po jejím zadání.</li>'
        || '<li><strong style="color:#05264c">Registrovali jste se jinou adresou?</strong> Zkuste nové heslo pro ni.</li>'
        || '<li><strong style="color:#05264c">Jste řemeslník a účet ještě nemáte?</strong> Zaregistrujte se – 3 měsíce zdarma.</li></ul>'
        || '<p style="margin:0 0 24px"><a href="' || site || '/prihlaseni?rezim=registrace" style="display:inline-block;background:#fe820d;color:#05264c;'
        || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Vytvořit účet</a></p>'
        || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Pokud jste o nic nežádali, e-mail ignorujte.</p>'), 'password_reset_no_account');
    end if;
    return true;
  end if;
  if (select count(*) from app.password_resets where user_id = uid and created_at > now() - interval '1 hour') >= 3 then return true; end if;

  token := encode(gen_random_bytes(32), 'hex');
  insert into app.password_resets (token_hash, user_id) values (encode(digest(token, 'sha256'), 'hex'), uid);
  link := site || '/prihlaseni/nove-heslo?t=' || token;
  perform app.send_email(v_email, 'Nové heslo k iRemeslo.cz', app.email_layout('Nastavte si nové heslo',
    '<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#556273">Někdo (nejspíš vy) požádal o nové heslo k účtu '
    || '<strong style="color:#05264c">' || app.html_escape(v_email) || '</strong>. Nové heslo nastavíte tímto tlačítkem:</p>'
    || '<p style="margin:0 0 24px"><a href="' || link || '" style="display:inline-block;background:#fe820d;color:#05264c;'
    || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Nastavit nové heslo</a></p>'
    || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Odkaz platí 1 hodinu a jen jednou. '
    || 'Pokud jste o nové heslo nežádali, e-mail ignorujte – vaše současné heslo zůstává platné.</p>'), 'password_reset');
  return true;
end $$;

revoke all on function public.request_password_reset(text) from public;
grant execute on function public.request_password_reset(text) to anon, authenticated;
