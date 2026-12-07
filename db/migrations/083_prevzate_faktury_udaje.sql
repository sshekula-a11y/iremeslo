-- iŘemeslo – převzaté faktury: víc údajů z PDF/ISDOC a stav platby.
--
-- Převzaté faktury se teď počítají do přehledu Faktury (součty, filtry). U faktur z jiného programu
-- často nevíme, jestli jsou zaplacené: payment_status 'unknown' = neověřeno (uživatel je označí),
-- 'unpaid' = čeká na platbu, 'paid' = zaplaceno (paid_on = den úhrady).
-- Doplňkové údaje: variabilní symbol, DUZP, základ a DPH.

alter table public.imported_invoices add column if not exists variable_symbol text;
alter table public.imported_invoices add column if not exists taxable_date date;
alter table public.imported_invoices add column if not exists vat_base numeric(14, 2);
alter table public.imported_invoices add column if not exists vat_amount numeric(14, 2);
alter table public.imported_invoices add column if not exists payment_status text not null default 'unknown';

update public.imported_invoices set payment_status = 'paid' where paid_on is not null and payment_status <> 'paid';

do $$ begin
  alter table public.imported_invoices add constraint imported_invoices_payment_status_check
    check (payment_status in ('unknown', 'unpaid', 'paid') and (payment_status = 'paid') = (paid_on is not null));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.imported_invoices add constraint imported_invoices_vs_check
    check (variable_symbol is null or variable_symbol ~ '^\d{1,10}$');
exception when duplicate_object then null; end $$;
