-- Plná kontrola nad fakturami: zrušit zaplacení (zpět na „čeká na platbu“) a stornovat vystavenou fakturu.
-- Smazání zůstává podle 099 (neplátce vždy nezaplacenou, plátce poslední nezaplacenou v řadě).

-- Zaplaceno → čeká na platbu: odebere zapsané platby, doklad vrátí do stavu „vystaveno“, zakázku do „hotovo“.
create or replace function public.unmark_paid(p_document uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d public.documents%rowtype;
begin
  select * into d from public.documents where id = p_document for update;
  if not found then raise exception 'doklad nenalezen'; end if;
  if not app.can_write(d.company_id) then raise exception 'nemáte oprávnění měnit doklady' using errcode = '42501'; end if;
  if d.type not in ('invoice', 'invoice_non_payer', 'advance') then
    raise exception 'tento doklad se neplatí' using errcode = '42501';
  end if;
  if d.status <> 'paid' then raise exception 'doklad není označený jako zaplacený' using errcode = '42501'; end if;
  if not exists (select 1 from public.payments p where p.company_id = d.company_id and p.document_id = d.id) then
    raise exception 'faktura je uhrazená zálohami – zaplacení zrušte u zálohy' using errcode = '42501';
  end if;
  if exists (select 1 from public.documents x where x.company_id = d.company_id and x.related_document_id = d.id
               and x.type = 'ddpp' and x.number is not null) then
    raise exception 'k záloze je vystavený daňový doklad k přijaté platbě – zaplacení už nejde zrušit' using errcode = '42501';
  end if;
  if d.type = 'advance' and exists (select 1 from public.advance_deductions a join public.documents x
        on x.company_id = a.company_id and x.id = a.invoice_id
        where a.company_id = d.company_id and a.advance_id = d.id and x.status <> 'canceled') then
    raise exception 'záloha je odečtená na faktuře – zaplacení zálohy nejde zrušit' using errcode = '42501';
  end if;
  if exists (select 1 from public.eet_records e where e.company_id = d.company_id and e.document_id = d.id
               and e.storno_of is null and e.status in ('ok', 'pending')
               and not exists (select 1 from public.eet_records s where s.storno_of = e.id)) then
    raise exception 'platba je zaevidovaná v EET – nejdřív ji stornujte v Evidenci tržeb' using errcode = '42501';
  end if;

  delete from public.payments p where p.company_id = d.company_id and p.document_id = d.id;
  update public.documents set status = 'issued' where id = d.id;
  if d.type <> 'advance' and d.job_id is not null then
    update public.jobs j set status = 'invoiced' where j.company_id = d.company_id and j.id = d.job_id and j.status = 'paid';
  end if;
  return jsonb_build_object('job_id', d.job_id, 'number', d.number);
end $$;
revoke all on function public.unmark_paid(uuid) from public;
grant execute on function public.unmark_paid(uuid) to authenticated;

-- Storno: nezaplacená faktura/záloha zůstane v řadě se svým číslem, jen se označí jako stornovaná
-- (nepočítá se do pohledávek; k zakázce jde vystavit novou fakturu).
create or replace function public.cancel_invoice(p_document uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d public.documents%rowtype;
begin
  select * into d from public.documents where id = p_document for update;
  if not found then raise exception 'doklad nenalezen'; end if;
  if not app.can_write(d.company_id) then raise exception 'nemáte oprávnění měnit doklady' using errcode = '42501'; end if;
  if d.type not in ('invoice', 'invoice_non_payer', 'advance') then
    raise exception 'stornovat jde jen fakturu nebo zálohu' using errcode = '42501';
  end if;
  if d.status = 'paid' then raise exception 'zaplacenou fakturu nejde stornovat – nejdřív zrušte zaplacení' using errcode = '42501'; end if;
  if d.status not in ('issued', 'sent') then raise exception 'fakturu nejde stornovat' using errcode = '42501'; end if;
  if exists (select 1 from public.payments p where p.company_id = d.company_id and p.document_id = d.id) then
    raise exception 'k faktuře je zapsaná platba – nejdřív zrušte zaplacení' using errcode = '42501';
  end if;
  if d.type = 'advance' and exists (select 1 from public.advance_deductions a join public.documents x
        on x.company_id = a.company_id and x.id = a.invoice_id
        where a.company_id = d.company_id and a.advance_id = d.id and x.status <> 'canceled') then
    raise exception 'záloha je odečtená na faktuře – nejdřív stornujte tu fakturu' using errcode = '42501';
  end if;

  update public.documents set status = 'canceled' where id = d.id;
  -- Zálohy odečtené na stornované faktuře se uvolní pro novou fakturu.
  delete from public.advance_deductions a where a.company_id = d.company_id and a.invoice_id = d.id;
  if d.type <> 'advance' and d.job_id is not null then
    update public.jobs j set status = 'done' where j.company_id = d.company_id and j.id = d.job_id and j.status in ('invoiced', 'paid');
  end if;
  return jsonb_build_object('job_id', d.job_id, 'number', d.number);
end $$;
revoke all on function public.cancel_invoice(uuid) from public;
grant execute on function public.cancel_invoice(uuid) to authenticated;
