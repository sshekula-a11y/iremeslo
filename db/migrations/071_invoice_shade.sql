-- iŘemeslo – vzhled dokladů: tónování odstínu (−2 nejsvětlejší … +2 nejtmavší), uloženo jako „barva:odstín“.
alter table public.companies drop constraint if exists companies_invoice_theme_check;
alter table public.companies add constraint companies_invoice_theme_check
  check (invoice_theme ~ '^(oranzova|svetlemodra|zelena|tmavemodra|petrolejova|fialova|cervena|vinova|mono)(:(-2|-1|1|2))?$');
