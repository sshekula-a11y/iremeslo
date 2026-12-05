-- iŘemeslo – vzhled dokladů: přibyla červená (9 barev).
alter table public.companies drop constraint if exists companies_invoice_theme_check;
alter table public.companies add constraint companies_invoice_theme_check
  check (invoice_theme in ('oranzova', 'svetlemodra', 'zelena', 'tmavemodra', 'petrolejova', 'fialova', 'cervena', 'vinova', 'mono'));
