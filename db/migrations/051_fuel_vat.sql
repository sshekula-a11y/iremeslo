-- iŘemeslo – plátce DPH si DPH z nafty/benzínu odečte: automatickou cenu paliva (ČSÚ, s DPH) mu počítáme bez DPH.
-- fuel_price u auta = cena za litr, se kterou se skutečně počítá (u plátce bez DPH, u neplátce s DPH).
-- Vlastní cenu zadává plátce rovnou bez DPH (popisek ve formuláři), ta se nepřepočítává.

create or replace function app.asset_fuel_cost() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare payer boolean;
begin
  if new.unit <> 'km' then
    new.fuel_type := null; new.fuel_price := null; new.fuel_consumption := null;
    return new;
  end if;
  if new.fuel_type is not null then
    select vat_payer into payer from public.companies where id = new.company_id;
    select case when coalesce(payer, false) then round(price / 1.21, 2) else price end
      into new.fuel_price from public.fuel_prices where fuel = new.fuel_type;
  end if;
  if new.fuel_price is not null and new.fuel_consumption is not null then
    new.running_cost := round(new.fuel_price * new.fuel_consumption / 100, 2);
  end if;
  return new;
end $$;

/** Nová cena paliva → přepočítat auta s tímto palivem (cenu s DPH / bez DPH doplní trigger výše). */
create or replace function app.fuel_price_changed() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.assets set updated_at = now() where fuel_type = new.fuel and unit = 'km';
  return null;
end $$;

/** Firma se stala plátcem DPH nebo jím přestala být → přepočítat její auta s automatickou cenou paliva. */
create or replace function app.company_vat_changed() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.assets set updated_at = now() where company_id = new.id and fuel_type is not null and unit = 'km';
  return null;
end $$;
drop trigger if exists companies_vat_fuel on public.companies;
create trigger companies_vat_fuel after update of vat_payer on public.companies
  for each row when (old.vat_payer is distinct from new.vat_payer) execute function app.company_vat_changed();

revoke all on function app.company_vat_changed() from public, anon, authenticated;

-- Přepočítat auta, která už automatickou cenu mají.
update public.assets set updated_at = now() where fuel_type is not null and unit = 'km';
