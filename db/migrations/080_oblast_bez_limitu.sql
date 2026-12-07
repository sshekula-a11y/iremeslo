-- iŘemeslo – oblast působení firmy bez limitu 5 krajů (062). Vybrat jde libovolný počet krajů;
-- všech 14 se uloží jako prázdné pole = celá ČR. Zákazník vidí oblast působení firmy u její nabídky.
alter table public.inquiry_alert_settings drop constraint if exists inquiry_alert_settings_regions_max;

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
  insert into public.inquiry_alert_settings (company_id, enabled, frequency, regions, updated_at)
  values (p_company, p_enabled, 'instant', regs, now())
  on conflict (company_id) do update set enabled = excluded.enabled, frequency = 'instant', regions = excluded.regions, updated_at = now();
end $function$;

-- oblast působení u nabídky v porovnání pro zákazníka
create or replace function app.inquiry_offers_json(iid uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  select coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', o.id, 'firm', c.name, 'ares_name', c.ares_name, 'ico', c.ico, 'city', c.city, 'web', c.web,
      'price', o.price, 'vat_note', o.vat_note, 'start_date', o.start_date, 'duration', o.duration, 'message', o.message,
      'valid_until', o.valid_until, 'status', o.status, 'created_at', o.created_at,
      'rating', app.company_rating(c.id),
      'regions', to_jsonb(coalesce((select s.regions from public.inquiry_alert_settings s where s.company_id = c.id), '{}')),
      'reviews', (select coalesce(jsonb_agg(jsonb_build_object('rating', rv.rating, 'text', rv.text, 'author', rv.author, 'city', rv.city,
                    'created_at', rv.created_at, 'reply', rv.reply) order by rv.created_at desc), '[]'::jsonb)
                  from (select * from app.reviews where company_id = c.id and status = 'published' order by created_at desc limit 3) rv),
      'phone', case when o.status = 'accepted' then c.phone end,
      'email', case when o.status = 'accepted' then coalesce(c.email, (select u.email from public.memberships m join auth.users u on u.id = m.user_id
                                                                     where m.company_id = c.id and m.role = 'owner' order by m.created_at limit 1)) end)
      order by case o.status when 'accepted' then 0 when 'sent' then 1 else 2 end, o.price)
    from app.inquiry_offers o join public.companies c on c.id = o.company_id
    where o.inquiry_id = iid and o.status <> 'withdrawn'), '[]'::jsonb)
$function$;
