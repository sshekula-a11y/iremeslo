-- Účet zdarma (pravidlo majitele platformy, 12/2026): majitel firmy s IČO ověřeným v ARES smí reagovat na poptávky
-- nabídkou v systému i bez předplatného a po skončení zkušebního období (stejně jako veřejný profil, migrace 110).
-- Zákazník nabídku vybere a teprve pak firma uvidí jeho kontakt (my_offers). Přímé zobrazení kontaktu z poptávky
-- (inquiry_contact) a ostatní funkce aplikace se dál řídí tarifem. Kancelář a pracovník bez předplatného nabídku nepošlou.

/** Smí firma poslat / stáhnout nabídku k poptávce: s předplatným člen týmu, bez něj jen majitel. */
create or replace function app.can_offer(p_company uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app.can_write(p_company) or app.is_owner(p_company)
$$;
revoke all on function app.can_offer(uuid) from public, anon, authenticated;

create or replace function public.send_offer(p_company uuid, p_inquiry uuid, p_price numeric, p_start date, p_duration text,
                                             p_message text, p_valid_days int default 14) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  i app.inquiries%rowtype;
  c public.companies%rowtype;
  o app.inquiry_offers%rowtype;
  is_new boolean;
  link text;
begin
  if not app.can_offer(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  if not app.email_verified(auth.uid()) then raise exception 'nejdřív potvrďte svůj e-mail' using errcode = '42501'; end if;
  select * into c from public.companies where id = p_company;
  if c.ico_verified_at is null then raise exception 'nabídku pošle jen firma s IČO ověřeným v ARES' using errcode = '42501'; end if;
  select * into i from app.inquiries where id = p_inquiry;
  if not found or i.status <> 'open' or i.expires_at < now() then raise exception 'poptávka už nepřijímá nabídky' using errcode = '22023'; end if;
  if i.is_demo then raise exception 'u ukázkové poptávky nabídku poslat nejde' using errcode = '22023'; end if;
  if p_price is null or p_price <= 0 then raise exception 'zadejte cenu' using errcode = '22023'; end if;
  if p_start is not null and p_start < current_date then raise exception 'termín zahájení nemůže být v minulosti' using errcode = '22023'; end if;
  if coalesce(p_valid_days, 14) not between 3 and 90 then raise exception 'platnost nabídky 3–90 dní' using errcode = '22023'; end if;
  if (select count(*) from app.inquiry_offers x where x.company_id = p_company and x.created_at > now() - interval '1 day') >= 30 then
    raise exception 'dnes jste poslali už 30 nabídek' using errcode = 'P0001';
  end if;

  select * into o from app.inquiry_offers where inquiry_id = p_inquiry and company_id = p_company for update;
  is_new := not found or o.status = 'withdrawn';
  if found and o.status in ('accepted', 'declined') then raise exception 'zákazník už o nabídce rozhodl' using errcode = '22023'; end if;

  insert into app.inquiry_offers (inquiry_id, company_id, created_by, price, vat_note, start_date, duration, message, valid_until)
  values (p_inquiry, p_company, auth.uid(), round(p_price, 2), case when c.vat_payer then 'with_vat' else 'non_payer' end,
          p_start, nullif(btrim(coalesce(p_duration, '')), ''), btrim(p_message), current_date + coalesce(p_valid_days, 14))
  on conflict (inquiry_id, company_id) do update set
    price = excluded.price, vat_note = excluded.vat_note, start_date = excluded.start_date, duration = excluded.duration,
    message = excluded.message, valid_until = excluded.valid_until, status = 'sent', updated_at = now(), created_by = excluded.created_by
  returning * into o;

  if is_new then
    link := app.inquiry_new_link(i.id);
    perform app.send_email(i.contact_email, 'Nová nabídka k poptávce: ' || i.title, app.email_layout('Máte novou nabídku',
      '<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#556273">K vaší poptávce <strong style="color:#05264c">„' || app.html_escape(i.title)
      || '“</strong> poslal nabídku <strong style="color:#05264c">' || app.html_escape(c.name) || '</strong> (IČO ' || coalesce(c.ico, '') || ', ověřeno v ARES).</p>'
      || '<p style="margin:0 0 16px;font-size:22px;font-weight:800;color:#05264c">' || app.kc(o.price)
      || '<span style="font-size:14px;font-weight:400;color:#556273">' || case o.vat_note when 'with_vat' then ' vč. DPH' else ' (neplátce DPH)' end || '</span></p>'
      || '<p style="margin:0 0 24px"><a href="' || link || '#nabidky" style="display:inline-block;background:#fe820d;color:#05264c;'
      || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Zobrazit a porovnat nabídky</a></p>'
      || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Nabídky si v klidu porovnejte. Až si vyberete, klepněte u nabídky na „Vybrat“ – firma dostane váš kontakt a ostatním dáme vědět.</p>'),
      'offer_new');
  end if;
  return jsonb_build_object('id', o.id, 'new', is_new);
end $$;
revoke all on function public.send_offer(uuid, uuid, numeric, date, text, text, int) from public, anon;
grant execute on function public.send_offer(uuid, uuid, numeric, date, text, text, int) to authenticated;

create or replace function public.withdraw_offer(p_company uuid, p_offer uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.can_offer(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  update app.inquiry_offers set status = 'withdrawn', updated_at = now() where id = p_offer and company_id = p_company and status = 'sent';
  return found;
end $$;
revoke all on function public.withdraw_offer(uuid, uuid) from public, anon;
grant execute on function public.withdraw_offer(uuid, uuid) to authenticated;
