-- Smazání špatně vystavené faktury i pro plátce DPH: jen POSLEDNÍ faktura v číselné řadě (číslo se vrátí,
-- v řadě nezůstane díra), nezaplacená, bez platby a bez navazujícího dokladu. Neplátce dál smí smazat
-- kteroukoli nezaplacenou fakturu (072). Faktura s ručně zadaným číslem mimo řadu není „poslední v řadě“.

/** Je doklad posledním číslem ve své řadě (rok vystavení)? */
create or replace function app.document_is_last(p_document uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.documents d
    join public.number_series s on s.company_id = d.company_id and s.doc_type = d.type
      and s.year = extract(year from d.issue_date)::int
    where d.id = p_document and d.number is not null and s.next_seq > 1
      and app.format_document_number(s.format, s.year, s.next_seq - 1) = d.number
  )
$$;

/** Pro aplikaci: smí přihlášený tuto fakturu smazat? (tlačítko „Smazat fakturu“) */
create or replace function public.invoice_deletable(p_document uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((
    select app.can_write(d.company_id)
      and d.type in ('invoice', 'invoice_non_payer')
      and d.status in ('issued', 'sent')
      and (d.type = 'invoice_non_payer' or app.document_is_last(d.id))
      and not exists (select 1 from public.payments p where p.company_id = d.company_id and p.document_id = d.id)
      and not exists (select 1 from public.documents x where x.company_id = d.company_id and x.related_document_id = d.id)
    from public.documents d where d.id = p_document
  ), false)
$$;
revoke all on function public.invoice_deletable(uuid) from public;
grant execute on function public.invoice_deletable(uuid) to authenticated;

create or replace function public.delete_invoice(p_document uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d public.documents%rowtype;
  yr int;
  s public.number_series%rowtype;
  has_s boolean;
begin
  select * into d from public.documents where id = p_document for update;
  if not found then raise exception 'doklad nenalezen'; end if;
  if not app.can_write(d.company_id) then raise exception 'nemáte oprávnění mazat doklady' using errcode = '42501'; end if;
  if d.type not in ('invoice', 'invoice_non_payer') then
    raise exception 'smazat jde jen fakturu' using errcode = '42501';
  end if;
  if d.status not in ('issued', 'sent') then
    raise exception 'zaplacenou ani stornovanou fakturu nejde smazat' using errcode = '42501';
  end if;
  if d.type = 'invoice' and not app.document_is_last(d.id) then
    raise exception 'plátce DPH smí smazat jen poslední fakturu v řadě – starší opravte opravným dokladem' using errcode = '42501';
  end if;
  if exists (select 1 from public.payments p where p.company_id = d.company_id and p.document_id = d.id) then
    raise exception 'k faktuře je zapsaná platba – nejdřív ji odeberte' using errcode = '42501';
  end if;
  if exists (select 1 from public.documents x where x.company_id = d.company_id and x.related_document_id = d.id) then
    raise exception 'k faktuře patří další doklad (např. upomínka) – faktura zůstane' using errcode = '42501';
  end if;

  -- Poslední číslo v řadě se uvolní (další faktura dostane totéž číslo). Zjistit ještě před smazáním.
  yr := extract(year from d.issue_date)::int;
  select * into s from public.number_series n
   where n.company_id = d.company_id and n.doc_type = d.type and n.year = yr for update;
  has_s := found;

  perform set_config('app.deleting', 'on', true);
  delete from public.documents where id = d.id;
  perform set_config('app.deleting', 'off', true);

  if has_s and s.next_seq > 1 and app.format_document_number(s.format, yr, s.next_seq - 1) = d.number then
    update public.number_series n set next_seq = n.next_seq - 1
     where n.company_id = d.company_id and n.doc_type = d.type and n.year = yr;
  end if;

  if d.job_id is not null then
    update public.jobs j set status = 'done' where j.company_id = d.company_id and j.id = d.job_id and j.status in ('invoiced', 'paid');
  end if;
  return jsonb_build_object('job_id', d.job_id, 'number', d.number, 'issue_date', d.issue_date);
end $$;
revoke all on function public.delete_invoice(uuid) from public;
grant execute on function public.delete_invoice(uuid) to authenticated;
