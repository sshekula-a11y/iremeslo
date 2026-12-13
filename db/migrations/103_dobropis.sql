-- Opravný daňový doklad (dobropis) k faktuře plátce DPH.
-- Aplikace uloží koncept (typ credit_note, related_document_id = faktura, snapshot spočítaný v jádru)
-- a zavolá issue_credit_note: ta zkontroluje fakturu, přidělí číslo z řady DB a doklad vyrovná:
--  - celá nezaplacená faktura: faktura se označí jako stornovaná (nic se nedluží), dobropis je vyrovnaný zápočtem,
--  - zaplacená faktura (celá i část): dobropis čeká na vrácení peněz zákazníkovi (mark_credit_refunded).
-- Částečný dobropis jde jen k zaplacené faktuře (u nezaplacené opravte celou fakturu a vystavte novou).

-- Faktura s opravným dokladem: její stav mění jen funkce dobropisu (zrušit zaplacení ani storno nejde).
create or replace function app.guard_credited_invoice() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.status is distinct from old.status and old.type = 'invoice'
     and current_setting('app.crediting', true) is distinct from 'on'
     and exists (select 1 from public.documents x where x.company_id = old.company_id and x.type = 'credit_note'
                   and x.related_document_id = old.id and x.number is not null) then
    raise exception 'k faktuře % je vystavený opravný doklad – její stav už měnit nejde', old.number using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists documents_credited_guard on public.documents;
create trigger documents_credited_guard before update of status on public.documents
  for each row execute function app.guard_credited_invoice();

create or replace function public.issue_credit_note(p_document uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d public.documents%rowtype;
  r public.documents%rowtype;
  full_credit boolean;
  credited numeric;
  today date := (now() at time zone 'Europe/Prague')::date;
  settled boolean := false;
begin
  select * into d from public.documents where id = p_document for update;
  if not found or not app.can_write(d.company_id) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  if d.type <> 'credit_note' or d.status <> 'draft' then raise exception 'doklad není koncept opravného dokladu' using errcode = '22023'; end if;
  select * into r from public.documents where id = d.related_document_id and company_id = d.company_id for update;
  if not found or r.type <> 'invoice' or r.number is null then
    raise exception 'opravný doklad se vystavuje jen k vystavené faktuře plátce DPH' using errcode = '22023';
  end if;
  if r.status not in ('issued', 'sent', 'paid') then raise exception 'stornovanou fakturu nejde opravit' using errcode = '22023'; end if;
  if d.snapshot ->> 'relatedNumber' is distinct from r.number then raise exception 'opravný doklad nepatří k této faktuře' using errcode = '22023'; end if;
  if exists (select 1 from public.advance_deductions a where a.company_id = r.company_id and a.invoice_id = r.id) then
    raise exception 'fakturu s odečtenou zálohou opravným dokladem opravit nejde' using errcode = '22023';
  end if;
  if exists (select 1 from public.eet_records e where e.company_id = r.company_id and e.document_id = r.id) then
    raise exception 'faktura je v evidenci tržeb (EET) – opravný doklad k ní zatím vystavit nejde' using errcode = '22023';
  end if;
  if d.total_due >= 0 then raise exception 'opravný doklad musí fakturu snižovat' using errcode = '22023'; end if;

  full_credit := coalesce((d.snapshot ->> 'fullCredit')::boolean, false);
  select coalesce(sum(x.total_due), 0) into credited from public.documents x
   where x.company_id = r.company_id and x.type = 'credit_note' and x.related_document_id = r.id
     and x.number is not null and x.status <> 'canceled';
  if full_credit and credited <> 0 then
    raise exception 'k faktuře už je opravný doklad – zbytek opravte částečným dokladem' using errcode = '22023';
  end if;
  if full_credit and d.total_due <> -r.total_due then raise exception 'částka opravy nesedí s fakturou' using errcode = '22023'; end if;
  if -(credited + d.total_due) > r.total_due then raise exception 'opravy by byly vyšší než faktura' using errcode = '22023'; end if;
  if not full_credit and r.status <> 'paid' then
    raise exception 'nezaplacenou fakturu opravte celou a vystavte novou správnou fakturu' using errcode = '22023';
  end if;

  update public.documents set taxable_date = today, job_id = r.job_id, client_id = r.client_id where id = d.id;
  perform public.issue_document(d.id, today);
  perform set_config('app.crediting', 'on', true);

  if full_credit and r.status in ('issued', 'sent')
     and not exists (select 1 from public.payments p where p.company_id = r.company_id and p.document_id = r.id) then
    update public.documents set status = 'canceled' where id = r.id;
    update public.documents set status = 'paid' where id = d.id;
    if r.job_id is not null then
      update public.jobs set status = 'done' where id = r.job_id and company_id = r.company_id and status in ('invoiced', 'paid');
    end if;
    settled := true;
  end if;
  return jsonb_build_object('id', d.id, 'job_id', r.job_id, 'invoice_id', r.id, 'settled', settled);
end $$;
revoke all on function public.issue_credit_note(uuid) from public, anon;
grant execute on function public.issue_credit_note(uuid) to authenticated;

/** Peníze z opravného dokladu jsme zákazníkovi vrátili (záporná platba). Celá faktura je tím zrušená. */
create or replace function public.mark_credit_refunded(p_document uuid, p_paid_on date, p_method text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d public.documents%rowtype;
begin
  select * into d from public.documents where id = p_document for update;
  if not found or not app.can_write(d.company_id) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  if d.type <> 'credit_note' or d.status not in ('issued', 'sent') then raise exception 'opravný doklad nečeká na vrácení peněz' using errcode = '22023'; end if;
  if p_method not in ('bank', 'cash', 'card', 'other') then raise exception 'neznámý způsob platby' using errcode = '22023'; end if;
  if p_paid_on is null or p_paid_on < d.issue_date - 366 or p_paid_on > (now() at time zone 'Europe/Prague')::date + 1 then
    raise exception 'neplatné datum vrácení' using errcode = '22023';
  end if;
  insert into public.payments (company_id, document_id, paid_on, amount, method, note, created_by)
  values (d.company_id, d.id, p_paid_on, d.total_due, p_method, 'vráceno zákazníkovi', auth.uid());
  update public.documents set status = 'paid' where id = d.id;
  perform set_config('app.crediting', 'on', true);
  if coalesce((d.snapshot ->> 'fullCredit')::boolean, false) then
    update public.documents set status = 'canceled' where id = d.related_document_id and company_id = d.company_id and status = 'paid';
  end if;
  return jsonb_build_object('job_id', d.job_id);
end $$;
revoke all on function public.mark_credit_refunded(uuid, date, text) from public, anon;
grant execute on function public.mark_credit_refunded(uuid, date, text) to authenticated;

/** Oprava omylu: vrácení peněz se nestalo. Celá faktura se vrátí do stavu zaplacená. */
create or replace function public.unmark_credit_refunded(p_document uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d public.documents%rowtype;
begin
  select * into d from public.documents where id = p_document for update;
  if not found or not app.can_write(d.company_id) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  if d.type <> 'credit_note' or d.status <> 'paid'
     or not exists (select 1 from public.payments p where p.company_id = d.company_id and p.document_id = d.id) then
    raise exception 'u opravného dokladu není zapsané vrácení peněz' using errcode = '22023';
  end if;
  delete from public.payments p where p.company_id = d.company_id and p.document_id = d.id;
  update public.documents set status = 'issued' where id = d.id;
  perform set_config('app.crediting', 'on', true);
  if coalesce((d.snapshot ->> 'fullCredit')::boolean, false) then
    update public.documents set status = 'paid' where id = d.related_document_id and company_id = d.company_id and status = 'canceled';
  end if;
  return jsonb_build_object('job_id', d.job_id);
end $$;
revoke all on function public.unmark_credit_refunded(uuid) from public, anon;
grant execute on function public.unmark_credit_refunded(uuid) to authenticated;
