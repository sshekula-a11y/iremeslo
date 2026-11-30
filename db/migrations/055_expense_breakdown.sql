-- iŘemeslo – rozpis účtenky: DPH po sazbách a odběratel na dokladu.
--
-- vat_rows: rekapitulace DPH [{rate, base, vat}] – každá sazba jednou (21 / 12 / 0 …).
--           vat_base a vat zůstávají jako součty přes sazby (daňový přehled je dál používá).
-- buyer_name / buyer_ico: komu je doklad vystaven. Když IČO odběratele není IČO firmy,
--           aplikace upozorní (doklad na někoho jiného si do nákladů dát nejde).
-- Zpětně kompatibilní: nové sloupce mají výchozí hodnoty, stará aplikace je ignoruje.

alter table public.expenses
  add column if not exists vat_rows jsonb not null default '[]'::jsonb,
  add column if not exists buyer_name text,
  add column if not exists buyer_ico text;

/** Rekapitulace DPH je pole nejvýš 5 položek {rate, base, vat}, čísla v rozumném rozsahu, každá sazba jednou. */
create or replace function app.valid_vat_rows(r jsonb) returns boolean
language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare e jsonb; rates numeric[] := '{}';
begin
  if jsonb_typeof(r) <> 'array' or jsonb_array_length(r) > 5 then return false; end if;
  for e in select * from jsonb_array_elements(r) loop
    if jsonb_typeof(e) <> 'object' or jsonb_typeof(e->'rate') <> 'number' or jsonb_typeof(e->'base') <> 'number'
       or jsonb_typeof(e->'vat') <> 'number' then return false; end if;
    if (e->>'rate')::numeric not between 0 and 30 or (e->>'base')::numeric not between 0 and 99999999.99
       or (e->>'vat')::numeric not between 0 and 99999999.99 or (e->>'rate')::numeric = any(rates) then return false; end if;
    rates := rates || (e->>'rate')::numeric;
  end loop;
  return true;
end $$;

do $$ begin
  alter table public.expenses add constraint expenses_vat_rows_check check (app.valid_vat_rows(vat_rows));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.expenses add constraint expenses_buyer_check check (
    (buyer_name is null or length(trim(buyer_name)) between 1 and 200)
    and (buyer_ico is null or buyer_ico ~ '^\d{8}$')
  );
exception when duplicate_object then null; end $$;

comment on column public.expenses.vat_rows is 'Rekapitulace DPH po sazbách: [{"rate":21,"base":1000.00,"vat":210.00}, …]. vat_base/vat = součty.';
comment on column public.expenses.buyer_name is 'Odběratel na dokladu (komu je vystaven).';
comment on column public.expenses.buyer_ico is 'IČO odběratele na dokladu.';
grant execute on function app.valid_vat_rows(jsonb) to authenticated;
