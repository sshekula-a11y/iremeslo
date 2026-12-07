-- iŘemeslo – průvodce pro nové firmy (specializace → oblast působení → ověření IČO). my_alert_settings vrací navíc
-- 'saved' = firma už oblast působení / upozornění aspoň jednou uložila (i „Celá ČR“). Starý kód klíč ignoruje.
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
    'saved', s.company_id is not null,
    'verified', (select c.ico_verified_at is not null from public.companies c where c.id = p_company),
    'sent_30d', (select count(distinct date_trunc('hour', a.sent_at)) from app.inquiry_alerts_sent a where a.company_id = p_company and a.sent_at > now() - interval '30 days'),
    'inquiries_30d', (select count(*) from app.inquiry_alerts_sent a where a.company_id = p_company and a.sent_at > now() - interval '30 days'));
end $function$;
