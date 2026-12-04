-- iŘemeslo – ruční číslo faktury při vystavení (např. firma pokračuje v řadě z jiného programu).
-- issue_document dostane volitelný třetí parametr p_number. Bez něj se chová jako dosud (číslo z řady).
-- S ním: kontrola tvaru (stejně jako manualNumberError v packages/core/src/numbering.ts), jedinečnost
-- v rámci firmy a druhu dokladu, a když číslo odpovídá formátu řady za daný rok, řada se posune za něj,
-- aby další automatické číslo nenarazilo na ručně zadané.

drop function if exists public.issue_document(uuid, date);

create or replace function public.issue_document(p_document uuid, p_issue_date date default current_date, p_number text default null)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d public.documents%rowtype;
  terms int;
  num text;
  yr int := extract(year from p_issue_date)::int;
  fmt text;
  pat text;
  m text[];
begin
  select * into d from public.documents where id = p_document for update;
  if not found then raise exception 'doklad nenalezen'; end if;
  if not app.can_write(d.company_id) then raise exception 'nemáte oprávnění vystavovat doklady' using errcode = '42501'; end if;
  if d.type in ('invoice', 'invoice_non_payer', 'advance', 'credit_note') and not app.email_verified(auth.uid()) then
    raise exception 'nejdřív potvrďte svůj e-mail – odkaz jsme vám poslali' using errcode = '42501';
  end if;
  if d.status <> 'draft' then raise exception 'doklad % už je vystavený', d.number; end if;
  if d.snapshot = '{}'::jsonb then raise exception 'doklad nemá uložené položky a údaje (snapshot)'; end if;
  if d.client_id is null and d.type not in ('quote', 'cash_in', 'cash_out') then raise exception 'doklad nemá odběratele'; end if;
  if d.type in ('reminder', 'amendment') and d.related_document_id is null then
    raise exception 'upomínka i dodatek musí patřit k dokladu' using errcode = '22023';
  end if;

  num := nullif(btrim(coalesce(p_number, '')), '');
  if num is null then
    num := app.next_number(d.company_id, d.type, yr);
  else
    if d.type not in ('invoice', 'invoice_non_payer', 'advance') then
      raise exception 'ruční číslo jde zadat jen u faktury a zálohové faktury' using errcode = '22023';
    end if;
    if length(num) > 30 or num !~ '^[A-Za-z0-9][A-Za-z0-9/._-]*$'
       or length(regexp_replace(num, '\D', '', 'g')) not between 1 and 10 then
      raise exception 'neplatné číslo faktury %', num using errcode = '22023';
    end if;
    if exists (select 1 from public.documents x where x.company_id = d.company_id and x.type = d.type and x.number = num) then
      raise exception 'číslo % už má jiný doklad', num using errcode = '23505';
    end if;

    -- Řada: když číslo odpovídá formátu (např. FV-2026-045), další automatické bude 046.
    select f.format into fmt from public.series_formats f where f.company_id = d.company_id and f.doc_type = d.type;
    fmt := coalesce(fmt, app.default_series_format(d.type));
    pat := regexp_replace(fmt, '([.+*?^$()|\[\]\\/-])', '\\\1', 'g');
    pat := replace(pat, '{RRRR}', lpad(yr::text, 4, '0'));
    pat := replace(pat, '{RR}', lpad((yr % 100)::text, 2, '0'));
    pat := '^' || regexp_replace(pat, '\{N+\}', '(\d+)') || '$';
    m := regexp_match(num, pat);
    if m is not null and length(m[1]) <= 9 then
      insert into public.number_series (company_id, doc_type, year, format, next_seq)
      values (d.company_id, d.type, yr, fmt, 1)
      on conflict (company_id, doc_type, year) do nothing;
      update public.number_series s set next_seq = greatest(s.next_seq, m[1]::int + 1)
       where s.company_id = d.company_id and s.doc_type = d.type and s.year = yr;
    end if;
  end if;

  select c.payment_terms_days into terms from public.companies c where c.id = d.company_id;

  perform set_config('app.issuing', 'on', true);
  update public.documents set
    number = num,
    status = 'issued',
    issue_date = p_issue_date,
    taxable_date = case when d.type in ('invoice', 'invoice_non_payer', 'credit_note', 'ddpp')
                        then coalesce(d.taxable_date, p_issue_date) else d.taxable_date end,
    due_date = case when d.type in ('invoice', 'invoice_non_payer', 'advance')
                    then coalesce(d.due_date, p_issue_date + terms) else d.due_date end,
    valid_until = case when d.type = 'quote' then coalesce(d.valid_until, p_issue_date + 30) else d.valid_until end,
    issued_at = now()
  where id = p_document;
  perform set_config('app.issuing', 'off', true);
  return num;
end $$;
revoke all on function public.issue_document(uuid, date, text) from public;
grant execute on function public.issue_document(uuid, date, text) to authenticated;
