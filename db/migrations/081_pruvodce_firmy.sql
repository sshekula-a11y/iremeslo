-- iŘemeslo – průvodce pro nové firmy (specializace → oblast působení → ověření IČO).
-- Řádek inquiry_alert_settings vzniká i automaticky (odeslání upozornění, převod 079), proto zvláštní sloupec area_saved_at:
-- kdy firma oblast působení sama uložila (i „Celá ČR“). Dřívější firmy s vybranými kraji ji mají nastavenou.
-- my_alert_settings vrací navíc 'saved'; starý kód klíč ignoruje.
alter table public.inquiry_alert_settings add column if not exists area_saved_at timestamptz;
update public.inquiry_alert_settings set area_saved_at = updated_at where area_saved_at is null and cardinality(regions) > 0;

create or replace function public.save_alert_settings(p_company uuid, p_enabled boolean, p_frequency text, p_regions text[])
 returns void
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare regs text[];
begin
  if not app.can_write(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  select coalesce(array_agg(distinct r order by r), '{}') into regs from unnest(coalesce(p_regions, '{}')) r;
  if cardinality(regs) >= 14 then regs := '{}'; end if;  -- všechny kraje = celá ČR
  insert into public.inquiry_alert_settings (company_id, enabled, frequency, regions, updated_at, area_saved_at)
  values (p_company, p_enabled, 'instant', regs, now(), now())
  on conflict (company_id) do update set enabled = excluded.enabled, frequency = 'instant', regions = excluded.regions,
    updated_at = now(), area_saved_at = now();
end $function$;

create or replace function public.my_alert_settings(p_company uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare s public.inquiry_alert_settings%rowtype;
begin
  if not app.is_staff(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  select * into s from public.inquiry_alert_settings where company_id = p_company;
  return jsonb_build_object(
    'enabled', coalesce(s.enabled, true), 'frequency', coalesce(s.frequency, 'instant'), 'regions', to_jsonb(coalesce(s.regions, '{}')),
    'saved', s.area_saved_at is not null,
    'verified', (select c.ico_verified_at is not null from public.companies c where c.id = p_company),
    'sent_30d', (select count(distinct date_trunc('hour', a.sent_at)) from app.inquiry_alerts_sent a where a.company_id = p_company and a.sent_at > now() - interval '30 days'),
    'inquiries_30d', (select count(*) from app.inquiry_alerts_sent a where a.company_id = p_company and a.sent_at > now() - interval '30 days'));
end $function$;
