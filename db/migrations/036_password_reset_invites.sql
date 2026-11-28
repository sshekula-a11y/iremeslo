-- iŘemeslo – obnova zapomenutého hesla a pozvánky zaměstnanců e-mailem (obojí ve firemní šabloně e-mailů).
--
-- Obnova hesla: formulář volá databázi z prohlížeče (limit podle adresy návštěvníka). Odpověď je vždy stejná,
-- ať účet existuje, nebo ne (nejde tak zjišťovat registrované e-maily). Odkaz platí 1 hodinu a jen jednou;
-- po změně hesla se odhlásí všechna ostatní přihlášení. Změna hesla odkazem z e-mailu zároveň potvrzuje e-mail.
--
-- Pozvánky: majitel pozve člověka e-mailem jako pracovníka nebo kancelář, volitelně k existující kartě zaměstnance.
-- Po přijetí se přihlášení propojí s kartou zaměstnance (pracovník pak vidí své zakázky). Pozvánka platí 7 dní.

-- ---------------------------------------------------------------- obnova hesla
create table if not exists app.password_resets (
  token_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 hour',
  used_at timestamptz
);
create index if not exists password_resets_user_idx on app.password_resets (user_id, created_at);
alter table app.password_resets enable row level security;

create table if not exists app.password_reset_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  src_hash text
);
create index if not exists password_reset_log_src_idx on app.password_reset_log (src_hash, created_at) where src_hash is not null;
alter table app.password_reset_log enable row level security;

/** Žádost o odkaz pro nové heslo. Vždy vrací true – neprozradí, jestli účet existuje. */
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
  insert into app.password_reset_log (src_hash) values (v_src);
  select id into uid from auth.users where lower(email) = v_email;
  if uid is null then return true; end if;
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

create or replace function public.password_reset_info(p_token text) returns jsonb
language sql stable security definer set search_path = public, extensions, pg_temp as $$
  select coalesce((
    select jsonb_build_object('ok', r.used_at is null and r.expires_at > now(), 'email', u.email,
      'reason', case when r.used_at is not null then 'used' when r.expires_at <= now() then 'expired' end)
    from app.password_resets r join auth.users u on u.id = r.user_id
    where r.token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') and coalesce(p_token, '') ~ '^[0-9a-f]{64}$'
  ), jsonb_build_object('ok', false, 'reason', 'invalid'))
$$;
revoke all on function public.password_reset_info(text) from public;
grant execute on function public.password_reset_info(text) to anon, authenticated;

/** Nastaví nové heslo odkazem z e-mailu. Vrací e-mail účtu (web pak rovnou přihlásí). */
create or replace function public.reset_password(p_token text, p_password text) returns text
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  r app.password_resets%rowtype;
  v_email text;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{64}$' then raise exception 'odkaz neplatí' using errcode = '22023'; end if;
  select * into r from app.password_resets where token_hash = encode(digest(p_token, 'sha256'), 'hex') for update;
  if not found or r.used_at is not null or r.expires_at <= now() then raise exception 'odkaz neplatí nebo vypršel' using errcode = '22023'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'heslo musí mít aspoň 8 znaků' using errcode = '22023'; end if;
  if octet_length(p_password) > 72 then raise exception 'heslo je příliš dlouhé (nejvýš 72 znaků)' using errcode = '22023'; end if;

  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf', 10)), updated_at = now()
  where id = r.user_id returning email into v_email;
  update app.password_resets set used_at = now() where token_hash = r.token_hash;
  update app.password_resets set used_at = now() where user_id = r.user_id and used_at is null;
  delete from app.unverified_users where user_id = r.user_id; -- odkaz z e-mailu potvrzuje, že e-mail patří jemu
  if to_regclass('auth.sessions') is not null then
    execute 'delete from auth.sessions where user_id = $1' using r.user_id; -- odhlásit všechna ostatní zařízení
  end if;
  return v_email;
end $$;
revoke all on function public.reset_password(text, text) from public;
grant execute on function public.reset_password(text, text) to anon, authenticated;

-- ---------------------------------------------------------------- pozvánky
alter table public.invitations add column if not exists employee_id uuid;

create or replace function public.invite_member(p_company uuid, p_email text, p_role text, p_employee uuid default null) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  token text := encode(gen_random_bytes(32), 'hex');
  firm text;
  emp text;
  inviter text;
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
  sent boolean;
begin
  if not app.is_owner(p_company) then raise exception 'zvát může jen majitel firmy' using errcode = '42501'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then raise exception 'neplatný e-mail' using errcode = '22023'; end if;
  if p_role not in ('office', 'worker') then raise exception 'neznámá role' using errcode = '22023'; end if;
  if p_employee is not null and not exists (select 1 from public.employees where id = p_employee and company_id = p_company) then
    raise exception 'zaměstnanec nepatří k firmě' using errcode = '22023';
  end if;
  if exists (select 1 from public.memberships m join auth.users u on u.id = m.user_id where m.company_id = p_company and lower(u.email) = v_email) then
    raise exception 'tento e-mail už do firmy patří' using errcode = '23505';
  end if;
  if (select count(*) from public.invitations where company_id = p_company and created_at > now() - interval '1 day') >= 30 then
    raise exception 'dnes už bylo odesláno příliš mnoho pozvánek' using errcode = '53400';
  end if;
  perform app.check_user_limit(p_company);
  delete from public.invitations where company_id = p_company and email = v_email and accepted_at is null;
  insert into public.invitations (company_id, email, role, token_hash, invited_by, employee_id)
  values (p_company, v_email, p_role, encode(digest(token, 'sha256'), 'hex'), auth.uid(), p_employee);

  select name into firm from public.companies where id = p_company;
  select name into emp from public.employees where id = p_employee;
  select email into inviter from auth.users where id = auth.uid();
  sent := app.send_email(v_email, firm || ' vás zve do aplikace iRemeslo.cz', app.email_layout('Pozvánka do firmy ' || app.html_escape(firm),
    '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#556273">'
    || 'Dobrý den,<br>' -- bez jména: v 1. pádě („Dobrý den, Tomáš“) by oslovení znělo nečesky
    || app.html_escape(coalesce(inviter, 'majitel firmy')) || ' vás zve do firmy <strong style="color:#05264c">' || app.html_escape(firm) || '</strong> v aplikaci iRemeslo.cz.</p>'
    || '<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#556273">'
    || case p_role when 'worker' then 'Uvidíte své zakázky, termíny a adresy prací – na telefonu i počítači. Ceny ani zisk neuvidíte.'
                   else 'Budete moct spravovat zakázky, zákazníky a doklady firmy.' end || '</p>'
    || '<p style="margin:0 0 24px"><a href="' || site || '/pozvanka?t=' || token || '" style="display:inline-block;background:#fe820d;color:#05264c;'
    || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Přijmout pozvánku</a></p>'
    || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Pozvánka platí 7 dní. Přihlaste se, nebo si zdarma vytvořte účet '
    || 's tímto e-mailem (' || app.html_escape(v_email) || '). Pokud pozvánku nečekáte, e-mail ignorujte.</p>'), 'invitation');
  return jsonb_build_object('ok', true, 'email_sent', sent);
end $$;
revoke all on function public.invite_member(uuid, text, text, uuid) from public, anon;
grant execute on function public.invite_member(uuid, text, text, uuid) to authenticated;

create or replace function public.company_invitations(p_company uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.is_owner(p_company) then raise exception 'jen pro majitele' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'email', i.email, 'role', i.role, 'employee_id', i.employee_id,
    'employee', e.name, 'created_at', i.created_at, 'expires_at', i.expires_at, 'expired', i.expires_at < now()) order by i.created_at desc)
    from public.invitations i left join public.employees e on e.id = i.employee_id
    where i.company_id = p_company and i.accepted_at is null), '[]'::jsonb);
end $$;
revoke all on function public.company_invitations(uuid) from public, anon;
grant execute on function public.company_invitations(uuid) to authenticated;

create or replace function public.cancel_invitation(p_company uuid, p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.is_owner(p_company) then raise exception 'jen pro majitele' using errcode = '42501'; end if;
  delete from public.invitations where id = p_id and company_id = p_company and accepted_at is null;
end $$;
revoke all on function public.cancel_invitation(uuid, uuid) from public, anon;
grant execute on function public.cancel_invitation(uuid, uuid) to authenticated;

/** Stránka pozvánky (odkaz z e-mailu): komu a kam pozvánka je. */
create or replace function public.invitation_info(p_token text) returns jsonb
language sql stable security definer set search_path = public, extensions, pg_temp as $$
  select coalesce((
    select jsonb_build_object('ok', i.accepted_at is null and i.expires_at > now(), 'company', c.name, 'email', i.email, 'role', i.role,
      'reason', case when i.accepted_at is not null then 'accepted' when i.expires_at <= now() then 'expired' end)
    from public.invitations i join public.companies c on c.id = i.company_id
    where i.token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') and length(coalesce(p_token, '')) between 40 and 64
  ), jsonb_build_object('ok', false, 'reason', 'invalid'))
$$;
revoke all on function public.invitation_info(text) from public;
grant execute on function public.invitation_info(text) to anon, authenticated;

/** Přijetí pozvánky: členství ve firmě, propojení s kartou zaměstnance a potvrzení e-mailu (odkaz přišel e-mailem). */
create or replace function public.accept_invitation(p_token text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  inv public.invitations%rowtype;
  my_email text;
begin
  if auth.uid() is null then raise exception 'nejste přihlášený' using errcode = '42501'; end if;
  select * into inv from public.invitations
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') for update;
  if not found or inv.accepted_at is not null or inv.expires_at < now() then
    raise exception 'pozvánka je neplatná nebo vypršela';
  end if;
  select lower(email) into my_email from auth.users where id = auth.uid();
  if my_email is distinct from inv.email then raise exception 'pozvánka je pro jiný e-mail'; end if;
  perform app.check_user_limit(inv.company_id);
  insert into public.memberships (company_id, user_id, role) values (inv.company_id, auth.uid(), inv.role)
  on conflict (company_id, user_id) do nothing;
  update public.invitations set accepted_at = now() where id = inv.id;
  if inv.employee_id is not null then
    update public.employees set user_id = auth.uid() where id = inv.employee_id and company_id = inv.company_id and user_id is null;
  end if;
  delete from app.unverified_users where user_id = auth.uid();
  return inv.company_id;
end $$;
revoke all on function public.accept_invitation(text) from public;
grant execute on function public.accept_invitation(text) to authenticated;
