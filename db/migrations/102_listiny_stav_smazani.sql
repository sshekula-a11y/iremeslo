-- Listiny (cenové nabídky, smlouvy, protokoly, dodací listy, upomínky, reklamace, dodatky): ruční stav a smazání.
-- Nejde o daňové doklady – faktury, zálohy, DDPP, opravné a pokladní doklady se řídí svými pravidly (099, 100).

create or replace function app.is_listina(p_type text) returns boolean
language sql immutable as $$
  select p_type in ('quote', 'contract', 'handover', 'delivery', 'reminder', 'claim', 'amendment')
$$;

/**
 * Ruční stav listiny: 'issued' (vystaveno), 'sent' (odesláno), 'canceled' (zrušeno).
 * U nabídky navíc 'accepted' / 'rejected' – zákazník rozhodl jinak než odkazem (telefonem, osobně).
 * Návrat na 'issued' / 'sent' u nabídky zruší dřívější rozhodnutí (oprava omylu).
 */
create or replace function public.set_document_status(p_document uuid, p_status text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d public.documents%rowtype;
  had text;
  who text;
begin
  select * into d from public.documents where id = p_document for update;
  if not found or not app.can_write(d.company_id) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  if not app.is_listina(d.type) or d.number is null then
    raise exception 'stav jde ručně měnit jen u vystavených listin (nabídka, smlouva, protokol…)' using errcode = '22023';
  end if;
  if p_status not in ('issued', 'sent', 'canceled', 'accepted', 'rejected')
     or (p_status in ('accepted', 'rejected') and d.type <> 'quote') then
    raise exception 'neznámý stav' using errcode = '22023';
  end if;
  select decision into had from app.quote_decisions where document_id = d.id;

  if p_status in ('accepted', 'rejected') then
    select coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), u.email) into who from auth.users u where u.id = auth.uid();
    delete from app.quote_decisions where document_id = d.id;
    insert into app.quote_decisions (document_id, company_id, job_id, decision, name, note)
    values (d.id, d.company_id, d.job_id, p_status, 'zapsáno ručně', 'Zapsal(a) ' || coalesce(who, 'uživatel') || ' v aplikaci.');
    update app.quote_links set canceled_at = coalesce(canceled_at, now()) where document_id = d.id;
    if d.status = 'canceled' then update public.documents set status = 'issued' where id = d.id; end if;
    if d.job_id is not null then
      if p_status = 'accepted' then
        update public.jobs set status = 'approved' where id = d.job_id and company_id = d.company_id and status in ('inquiry', 'quote_sent', 'rejected');
      else
        update public.jobs set status = 'rejected' where id = d.job_id and company_id = d.company_id and status in ('inquiry', 'quote_sent', 'approved');
      end if;
    end if;
    return p_status;
  end if;

  update public.documents set status = p_status where id = d.id;
  if d.type = 'quote' then
    if p_status = 'canceled' then
      update app.quote_links set canceled_at = coalesce(canceled_at, now()) where document_id = d.id;
    elsif had is not null then
      -- Rozhodnutí zrušené omylem zapsané: zakázka se vrátí do stavu „nabídka odeslána“.
      delete from app.quote_decisions where document_id = d.id;
      if d.job_id is not null then
        update public.jobs set status = 'quote_sent' where id = d.job_id and company_id = d.company_id and status in ('approved', 'rejected');
      end if;
    end if;
  end if;
  if p_status = 'canceled' then
    update app.sign_requests set canceled_at = coalesce(canceled_at, now()) where document_id = d.id and used_at is null;
  end if;
  return p_status;
end $$;
revoke all on function public.set_document_status(uuid, text) from public, anon;
grant execute on function public.set_document_status(uuid, text) to authenticated;

/**
 * Smazání listiny včetně podpisů, odkazů ke schválení a rozhodnutí zákazníka.
 * Nejde smazat listinu, na kterou navazuje jiný doklad (dodatek, protokol ke smlouvě…) – nejdřív ten.
 * Když je listina posledním číslem v řadě, číslo se vrátí (další listina dostane totéž).
 */
create or replace function public.delete_document(p_document uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d public.documents%rowtype;
  dep text;
  yr int;
  s public.number_series%rowtype;
  has_s boolean := false;
begin
  select * into d from public.documents where id = p_document for update;
  if not found or not app.can_write(d.company_id) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  if not app.is_listina(d.type) then
    raise exception 'takto jde smazat jen listina (nabídka, smlouva, protokol…) – fakturu stornujte' using errcode = '22023';
  end if;
  select coalesce(x.number, 'koncept') into dep from public.documents x
   where x.company_id = d.company_id and x.related_document_id = d.id limit 1;
  if found then
    raise exception 'na listinu navazuje doklad % – nejdřív smažte ten', dep using errcode = '22023';
  end if;

  if d.number is not null then
    yr := extract(year from d.issue_date)::int;
    select * into s from public.number_series n where n.company_id = d.company_id and n.doc_type = d.type and n.year = yr for update;
    has_s := found;
  end if;

  update app.quote_links set superseded_by = null where superseded_by = d.id;
  perform set_config('app.deleting', 'on', true);
  delete from public.documents where id = d.id;
  perform set_config('app.deleting', 'off', true);

  if has_s and s.next_seq > 1 and app.format_document_number(s.format, yr, s.next_seq - 1) = d.number then
    update public.number_series n set next_seq = n.next_seq - 1
     where n.company_id = d.company_id and n.doc_type = d.type and n.year = yr;
  end if;

  -- Smazaná jediná nabídka zakázky: zakázka se vrátí do poptávky.
  if d.type = 'quote' and d.job_id is not null and not exists (
       select 1 from public.documents q where q.company_id = d.company_id and q.job_id = d.job_id and q.type = 'quote'
         and q.number is not null and q.status <> 'canceled') then
    update public.jobs set status = 'inquiry' where id = d.job_id and company_id = d.company_id and status = 'quote_sent';
  end if;
  return jsonb_build_object('job_id', d.job_id, 'number', d.number, 'type', d.type);
end $$;
revoke all on function public.delete_document(uuid) from public, anon;
grant execute on function public.delete_document(uuid) to authenticated;
