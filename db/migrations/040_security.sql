-- iŘemeslo – bezpečnostní opravy z auditu (listopad 2026).
-- 1) Pozvánky a členství ve firmě jen přes funkce s kontrolami (dřív šlo přímým zápisem obejít ověření e-mailu,
--    limit pozvánek i tarif). Stará funkce create_invitation (vracela token majiteli) se ruší.
-- 2) Do cizí poptávky už nejde přidat fotku (složka je po odeslání poptávky uzavřená).
-- 3) Kontaktní formulář si otisk IP adresy počítá sám (nejde podvrhnout a obejít limit).
-- 4) Jedno IČO = jedna ověřená firma; zákazník u nabídky vidí i název firmy podle ARES.

-- 1) Pozvánky a členství
drop function if exists public.create_invitation(uuid, text, text);

drop policy if exists invitations_owner on public.invitations;
create policy invitations_owner_read on public.invitations for select using (app.is_owner(company_id));
create policy invitations_owner_delete on public.invitations for delete using (app.is_owner(company_id));
revoke insert, update on public.invitations from authenticated, anon;

drop policy if exists memberships_owner on public.memberships;
-- majitel může člena odebrat (sebe ne – firma by zůstala bez majitele); přidat jen přes pozvánku
create policy memberships_owner_delete on public.memberships for delete
  using (app.is_owner(company_id) and user_id <> (select auth.uid()));
revoke insert, update on public.memberships from authenticated, anon;

-- 2) Fotky poptávky: po odeslání poptávky už se do její složky nic nepřidá
create or replace function public.inquiry_photo_upload_ok(p_name text) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_folder text := split_part(p_name, '/', 1);
begin
  if p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8,32}\.(jpg|png|webp)$' then return false; end if;
  if (select count(*) from storage.objects where bucket_id = 'inquiry-photos' and name like v_folder || '/%') >= 6 then return false; end if;
  if exists (select 1 from app.inquiries where photos_folder = v_folder::uuid) then return false; end if;
  if (select count(*) from storage.objects where bucket_id = 'inquiry-photos' and created_at > now() - interval '1 hour') >= 600 then return false; end if;
  return true;
end $$;

-- 3) Kontaktní formulář: limit podle skutečné IP (formulář se odesílá z prohlížeče); p_ip_hash se ignoruje
create or replace function public.send_contact_message(p_name text, p_email text, p_topic text, p_message text, p_ip_hash text default null)
returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  mail text := lower(btrim(coalesce(p_email, '')));
  operator_mail text := coalesce(app.setting('contact_email'), 'info@iremeslo.cz');
  topic_label text;
  src text := app.caller_ip_hash();
begin
  if mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(mail) > 254 then raise exception 'neplatný e-mail' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_name, ''))) < 2 then raise exception 'vyplňte jméno' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_message, ''))) < 10 then raise exception 'napište prosím zprávu' using errcode = '22023'; end if;
  if length(p_name) > 100 or length(p_message) > 4000 then raise exception 'zpráva je příliš dlouhá' using errcode = '22023'; end if;
  if (select count(*) from app.contact_messages where email = mail and created_at > now() - interval '1 hour') >= 3
     or (src is not null and (select count(*) from app.contact_messages where ip_hash = src and created_at > now() - interval '1 hour') >= 5)
     or (select count(*) from app.contact_messages where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'příliš mnoho zpráv, zkuste to prosím později' using errcode = '53400';
  end if;

  insert into app.contact_messages (name, email, topic, message, ip_hash, user_id)
  values (btrim(p_name), mail, p_topic, btrim(p_message), src, auth.uid());

  topic_label := case p_topic when 'remeslnik' then 'Řemeslník – aplikace' when 'zakaznik' then 'Zákazník – poptávka'
                              when 'predplatne' then 'Předplatné a fakturace' else 'Jiné' end;
  perform app.send_email_reply(operator_mail, 'Kontaktní formulář: ' || topic_label || ' – ' || left(btrim(p_name), 60),
    app.email_layout('Zpráva z kontaktního formuláře',
      '<p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#556273"><strong style="color:#05264c">' || app.html_escape(btrim(p_name))
      || '</strong> · ' || app.html_escape(mail) || ' · ' || topic_label || '</p>'
      || '<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#05264c;white-space:pre-line">' || app.html_escape(btrim(p_message)) || '</p>'
      || '<p style="margin:0 0 8px;font-size:13px;color:#556273">Odpovědí na tento e-mail odpovíte přímo odesílateli.</p>'),
    'contact', mail);
  return true;
end $$;
revoke all on function public.send_contact_message(text, text, text, text, text) from public;
grant execute on function public.send_contact_message(text, text, text, text, text) to anon, authenticated;

-- 4) Jedno IČO = jedna ověřená firma. Stávající firmy se nemění (případné duplicity řeší administrace).
create or replace function app.process_ares_checks() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  resp record;
  j jsonb;
  n int := 0;
begin
  for r in select * from app.ares_checks where status = 'pending' order by requested_at limit 200 loop
    select status_code, content into resp from net._http_response where id = r.request_id;
    if not found then
      if r.requested_at < now() - interval '10 minutes' then
        if r.attempts >= 5 then
          update app.ares_checks set status = 'error', checked_at = now(), detail = 'ARES neodpověděl' where company_id = r.company_id;
        else
          perform app.ares_request(r.company_id);
        end if;
      end if;
      continue;
    end if;

    if resp.status_code = 200 then
      begin
        j := resp.content::jsonb;
      exception when others then
        j := null;
      end;
      if j is not null and j ->> 'ico' = r.ico then
        if exists (select 1 from public.companies c where c.ico = r.ico and c.id <> r.company_id and c.ico_verified_at is not null) then
          -- IČO už používá jiná ověřená firma: neověřit, rozhodne provozovatel (doklad o oprávnění jednat za firmu)
          update app.ares_checks set status = 'error', checked_at = now(),
            detail = 'IČO už v iŘemeslo používá jiná ověřená firma – napište na info@iremeslo.cz' where company_id = r.company_id;
        else
          perform set_config('app.ares', 'on', true);
          update public.companies set ico_verified_at = now(), ares_name = left(j ->> 'obchodniJmeno', 300)
          where id = r.company_id and ico = r.ico;
          perform set_config('app.ares', 'off', true);
          update app.ares_checks set status = 'verified', checked_at = now(), detail = left(j ->> 'obchodniJmeno', 300) where company_id = r.company_id;
        end if;
      else
        update app.ares_checks set status = 'error', checked_at = now(), detail = 'nečekaná odpověď ARES' where company_id = r.company_id;
      end if;
    elsif resp.status_code in (400, 404) then
      update app.ares_checks set status = 'not_found', checked_at = now(), detail = 'IČO v ARES nenalezeno' where company_id = r.company_id;
    elsif r.attempts >= 5 then
      update app.ares_checks set status = 'error', checked_at = now(), detail = 'ARES vrátil ' || coalesce(resp.status_code::text, '?') where company_id = r.company_id;
    elsif r.requested_at < now() - interval '5 minutes' then
      perform app.ares_request(r.company_id);
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function app.process_ares_checks() from public, anon, authenticated;

-- Zákazník u nabídky vidí i oficiální název firmy z ARES (vlastní název si firma volí sama)
create or replace function public.inquiry_offers(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare iid uuid := app.inquiry_id_by_token(p_token);
begin
  if iid is null then return null; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', o.id, 'firm', c.name, 'ares_name', c.ares_name, 'ico', c.ico, 'city', c.city, 'web', c.web,
      'professions', (select jsonb_agg(p.name order by p.name) from public.company_professions cp join public.professions p on p.slug = cp.profession_slug where cp.company_id = c.id),
      'price', o.price, 'vat_note', o.vat_note, 'start_date', o.start_date, 'duration', o.duration, 'message', o.message,
      'valid_until', o.valid_until, 'status', o.status, 'created_at', o.created_at,
      'rating', app.company_rating(c.id),
      'reviews', (select coalesce(jsonb_agg(jsonb_build_object('rating', rv.rating, 'text', rv.text, 'author', rv.author, 'city', rv.city,
                    'created_at', rv.created_at, 'reply', rv.reply) order by rv.created_at desc), '[]'::jsonb)
                  from (select * from app.reviews where company_id = c.id and status = 'published' order by created_at desc limit 3) rv),
      'phone', case when o.status = 'accepted' then c.phone end,
      'email', case when o.status = 'accepted' then coalesce(c.email, (select u.email from public.memberships m join auth.users u on u.id = m.user_id
                                                                     where m.company_id = c.id and m.role = 'owner' order by m.created_at limit 1)) end)
      order by case o.status when 'accepted' then 0 when 'sent' then 1 else 2 end, o.price)
    from app.inquiry_offers o join public.companies c on c.id = o.company_id
    where o.inquiry_id = iid and o.status <> 'withdrawn'), '[]'::jsonb);
end $$;
revoke all on function public.inquiry_offers(text) from public;
grant execute on function public.inquiry_offers(text) to anon, authenticated;
