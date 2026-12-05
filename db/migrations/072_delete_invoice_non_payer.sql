-- iŘemeslo – neplátce DPH smí vystavenou fakturu smazat nebo otevřít k úpravě, dokud není zaplacená.
-- Plátce DPH dál jen storno / opravný doklad (zákon o DPH). Smazání jde jen funkcí delete_invoice
-- (app.deleting = on); když je faktura poslední v řadě, řada se vrátí, aby v číslování nezůstala díra.

create or replace function app.protect_documents() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' and current_setting('app.deleting', true) is distinct from 'on' then
      raise exception 'vystavený doklad % nelze smazat, jen stornovat opravným dokladem', old.number using errcode = '42501';
    end if;
    return old;
  end if;
  if old.status <> 'draft' then
    if new.status = 'draft' then raise exception 'vystavený doklad nelze vrátit do konceptu' using errcode = '42501'; end if;
    if row(new.company_id, new.type, new.number, new.issue_date, new.taxable_date, new.due_date, new.vat_mode,
           new.total_due, new.snapshot, new.client_id, new.job_id, new.related_document_id)
       is distinct from
       row(old.company_id, old.type, old.number, old.issue_date, old.taxable_date, old.due_date, old.vat_mode,
           old.total_due, old.snapshot, old.client_id, old.job_id, old.related_document_id) then
      raise exception 'vystavený doklad % nelze měnit', old.number using errcode = '42501';
    end if;
  elsif new.status <> 'draft' and new.number is distinct from old.number
        and current_setting('app.issuing', true) is distinct from 'on' then
    raise exception 'doklad se vystavuje jen funkcí issue_document' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.delete_invoice(p_document uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d public.documents%rowtype;
  yr int;
  s public.number_series%rowtype;
begin
  select * into d from public.documents where id = p_document for update;
  if not found then raise exception 'doklad nenalezen'; end if;
  if not app.can_write(d.company_id) then raise exception 'nemáte oprávnění mazat doklady' using errcode = '42501'; end if;
  if d.type <> 'invoice_non_payer' then
    raise exception 'smazat jde jen fakturu neplátce DPH – plátce fakturu stornuje opravným dokladem' using errcode = '42501';
  end if;
  if d.status not in ('issued', 'sent') then
    raise exception 'zaplacenou ani stornovanou fakturu nejde smazat' using errcode = '42501';
  end if;
  if exists (select 1 from public.payments p where p.company_id = d.company_id and p.document_id = d.id) then
    raise exception 'k faktuře je zapsaná platba – nejdřív ji odeberte' using errcode = '42501';
  end if;
  if exists (select 1 from public.documents x where x.company_id = d.company_id and x.related_document_id = d.id) then
    raise exception 'k faktuře patří další doklad (např. upomínka) – faktura zůstane' using errcode = '42501';
  end if;

  perform set_config('app.deleting', 'on', true);
  delete from public.documents where id = d.id;
  perform set_config('app.deleting', 'off', true);

  -- Poslední číslo v řadě se uvolní (další faktura dostane totéž číslo).
  yr := extract(year from d.issue_date)::int;
  select * into s from public.number_series n
   where n.company_id = d.company_id and n.doc_type = d.type and n.year = yr for update;
  if found and s.next_seq > 1 and app.format_document_number(s.format, yr, s.next_seq - 1) = d.number then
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
