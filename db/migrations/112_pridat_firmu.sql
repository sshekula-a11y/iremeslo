-- iŘemeslo – „Přidat firmu zdarma“ bez registrace: člověk zadá IČO a e-mail, účet se založí automaticky.
--
-- Formulář /pridat-firmu volá signup_add_firm přímo z prohlížeče (limit registrací platí pro adresu návštěvníka,
-- stejně jako u signup_with_password, migrace 033). Heslo vymyslí prohlížeč náhodně a použije ho jen k prvnímu
-- přihlášení – člověk ho nezná a nikam se neposílá. Místo potvrzovacího e-mailu přijde e-mail „Firma je přidaná“
-- s přihlašovacím e-mailem a odkazem „Nastavit heslo“ (platí 7 dní, jen jednou). Nastavení hesla odkazem zároveň
-- potvrdí e-mail (reset_password maže app.unverified_users, migrace 036).

create or replace function public.signup_add_firm(p_email text, p_password text) returns uuid
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  uid uuid := gen_random_uuid();
  v_src text := app.caller_ip_hash();
  token text := encode(gen_random_bytes(32), 'hex');
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
  link text;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then
    raise exception 'neplatný e-mail' using errcode = '22023';
  end if;
  if length(coalesce(p_password, '')) < 8 then
    raise exception 'heslo musí mít aspoň 8 znaků' using errcode = '22023';
  end if;
  if octet_length(p_password) > 72 then
    raise exception 'heslo je příliš dlouhé (nejvýš 72 znaků)' using errcode = '22023';
  end if;
  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    raise exception 'e-mail už je registrovaný' using errcode = '23505';
  end if;
  if v_src is not null and ((select count(*) from app.signup_log where src_hash = v_src and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from app.signup_log where src_hash = v_src and created_at > now() - interval '1 day') >= 20) then
    raise exception 'příliš mnoho registrací z jednoho místa, zkuste to později' using errcode = '53400';
  end if;
  if (select count(*) from auth.users where created_at > now() - interval '1 hour') >= 300 then
    raise exception 'příliš mnoho registrací, zkuste to za chvíli' using errcode = '53400';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token
  ) values (
    '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', v_email,
    crypt(p_password, gen_salt('bf', 10)), now(),
    '{"provider": "email", "providers": ["email"]}'::jsonb, '{"signup": "iremeslo", "auto_account": true}'::jsonb, now(), now(),
    '', '', '', '', '', '', '', ''
  );

  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (uid::text, uid,
    jsonb_build_object('sub', uid::text, 'email', v_email, 'email_verified', true, 'phone_verified', false),
    'email', now(), now(), now());

  insert into app.unverified_users (user_id, email) values (uid, v_email);
  insert into app.signup_log (src_hash) values (v_src);

  insert into app.password_resets (token_hash, user_id, expires_at)
  values (encode(digest(token, 'sha256'), 'hex'), uid, now() + interval '7 days');
  link := site || '/prihlaseni/nove-heslo?t=' || token;
  perform app.send_email(v_email, 'Vaše firma je přidaná na iRemeslo.cz', app.email_layout('Firma je přidaná – nastavte si heslo',
    '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#556273">Děkujeme, vaši firmu jsme přidali na iRemeslo.cz '
    || 'a založili k ní účet zdarma. Veřejný profil firmy, prohlížení poptávek a odpovědi nabídkou jsou zdarma natrvalo.</p>'
    || '<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#556273">Přihlašovací e-mail: '
    || '<strong style="color:#05264c">' || app.html_escape(v_email) || '</strong><br>'
    || 'Heslo si nastavíte tímto tlačítkem. Tím zároveň potvrdíte, že e-mail patří vám:</p>'
    || '<p style="margin:0 0 24px"><a href="' || link || '" style="display:inline-block;background:#fe820d;color:#05264c;'
    || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Nastavit heslo</a></p>'
    || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Tlačítko nefunguje? Zkopírujte tento odkaz do prohlížeče:<br>'
    || '<span style="word-break:break-all;color:#b4540a">' || link || '</span></p>'
    || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Odkaz platí 7 dní a jen jednou. Později si heslo nastavíte '
    || 'přes „Zapomněli jste heslo?“ na přihlášení. Pokud jste firmu nepřidávali vy, napište nám na info@iremeslo.cz.</p>'),
    'firma_pridana');
  return uid;
end $$;
revoke all on function public.signup_add_firm(text, text) from public;
grant execute on function public.signup_add_firm(text, text) to anon, authenticated;
