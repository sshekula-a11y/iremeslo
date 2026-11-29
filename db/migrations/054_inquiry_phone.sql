-- iŘemeslo – telefon u poptávky je povinný (řemeslníci se ozývají nejčastěji telefonem).
-- Formulář ho hlídá, databáze stejně (i pro volání mimo formulář). Ukázkové poptávky výjimkou.
create or replace function app.inquiry_phone_required() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if not new.is_demo and coalesce(trim(new.contact_phone), '') = '' then
    raise exception 'vyplňte telefon' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists inquiries_phone_required on app.inquiries;
create trigger inquiries_phone_required before insert on app.inquiries
  for each row execute function app.inquiry_phone_required();
revoke all on function app.inquiry_phone_required() from public, anon, authenticated;
