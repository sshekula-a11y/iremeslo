-- Zakázky: ruční změna stavu a smazání zakázky.

-- Ochrana dokladů: smazání zakázky odpojí její vystavené doklady (job_id → null), nic jiného se na nich nezmění.
create or replace function app.protect_documents() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' and current_setting('app.deleting', true) is distinct from 'on' then
      raise exception 'vystavený doklad % nelze smazat, jen stornovat opravným dokladem', old.number using errcode = '42501';
    end if;
    return old;
  end if;
  if old.status <> 'draft' and current_setting('app.detaching', true) = 'on' and new.job_id is null
     and (to_jsonb(new) - 'job_id' - 'updated_at') = (to_jsonb(old) - 'job_id' - 'updated_at') then
    return new;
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

-- Ruční změna stavu. „Vyfakturováno“ a „Zaplaceno“ řídí faktura (vystavení, zaplacení, storno),
-- ostatní stavy jdou nastavit jen u zakázky bez platné faktury.
create or replace function public.set_job_status(p_job uuid, p_status text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  j public.jobs%rowtype;
  inv public.documents%rowtype;
begin
  select * into j from public.jobs where id = p_job for update;
  if not found or not app.can_write(j.company_id) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  if p_status not in ('inquiry', 'quote_sent', 'approved', 'in_progress', 'done', 'invoiced', 'paid', 'rejected') then
    raise exception 'neznámý stav zakázky' using errcode = '22023';
  end if;
  select * into inv from public.documents d
   where d.company_id = j.company_id and d.job_id = j.id and d.type in ('invoice', 'invoice_non_payer')
     and d.number is not null and d.status <> 'canceled'
   order by d.issue_date desc limit 1;
  if found then
    if p_status not in ('invoiced', 'paid') then
      raise exception 'k zakázce je vystavená faktura % – nejdřív ji stornujte nebo smažte', inv.number using errcode = '22023';
    end if;
    if p_status = 'paid' and inv.status <> 'paid' then
      raise exception 'faktura % není zaplacená – označte ji jako zaplacenou na faktuře', inv.number using errcode = '22023';
    end if;
    if p_status = 'invoiced' and inv.status = 'paid' then
      raise exception 'faktura % je zaplacená – zrušte zaplacení na faktuře', inv.number using errcode = '22023';
    end if;
  elsif p_status in ('invoiced', 'paid') then
    raise exception 'zakázka nemá vystavenou fakturu – vystavte ji' using errcode = '22023';
  end if;
  update public.jobs set status = p_status where id = j.id;
  return p_status;
end $$;
revoke all on function public.set_job_status(uuid, text) from public, anon;
grant execute on function public.set_job_status(uuid, text) to authenticated;

-- Smazání zakázky: koncepty dokladů se smažou, vystavené doklady (faktury, nabídky…) zůstanou bez zakázky
-- (číselná řada a účetnictví se nemění). Položky, fotky a zprávy zakázky se smažou, výdaje a termíny se odpojí.
-- Vrací cesty souborů (fotky), které má aplikace smazat z úložiště.
create or replace function public.delete_job(p_job uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  j public.jobs%rowtype;
  paths jsonb;
  kept int;
begin
  select * into j from public.jobs where id = p_job for update;
  if not found or not app.can_write(j.company_id) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;

  select coalesce(jsonb_agg(a.path), '[]'::jsonb) into paths from public.attachments a
   where a.company_id = j.company_id and a.job_id = j.id and a.path is not null;

  delete from public.documents d where d.company_id = j.company_id and d.job_id = j.id and d.status = 'draft';
  perform set_config('app.detaching', 'on', true);
  update public.documents d set job_id = null where d.company_id = j.company_id and d.job_id = j.id;
  get diagnostics kept = row_count;
  perform set_config('app.detaching', 'off', true);

  -- odkaz na nabídku pro zákazníka přestane platit; rozhodnutí zákazníka zůstává u dokladu nabídky
  update app.quote_links l set canceled_at = coalesce(l.canceled_at, now()) where l.job_id = j.id;
  delete from app.job_message_notified n where n.job_id = j.id;
  delete from public.jobs where id = j.id;
  return jsonb_build_object('number', j.number, 'paths', paths, 'kept_documents', kept);
end $$;
revoke all on function public.delete_job(uuid) from public, anon;
grant execute on function public.delete_job(uuid) to authenticated;
