-- iŘemeslo – upozornění na nové poptávky chodí všem firmám ihned po zveřejnění, podle oboru (profese) a kraje.
-- Bez volby frekvence a bez rozdílu tarifu: denní souhrn se ruší, kontrola nových poptávek běží každou minutu.

create or replace function app.process_inquiry_alerts(p_frequency text) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
  r record;
  sent int := 0;
  items text;
  n int;
  token text;
begin
  for r in
    with cand as (
      select i.id, i.category, i.region, i.title, i.city, i.term, i.term_date, coalesce(i.confirmed_at, i.created_at) as at
      from app.inquiries i
      where i.status = 'open' and not i.is_demo and i.expires_at >= now()
        and coalesce(i.confirmed_at, i.created_at) >= now() - interval '3 days'
    ), firms as (
      select c.id as company_id, c.name, coalesce(s.regions, '{}') as regions,
             (select u.email from public.memberships m join auth.users u on u.id = m.user_id
              where m.company_id = c.id and m.role = 'owner' and app.email_verified(u.id) order by m.created_at limit 1) as email
      from public.companies c
      left join public.inquiry_alert_settings s on s.company_id = c.id
      where c.ico_verified_at is not null and not c.read_only and app.subscription_ok(c.id)
        and coalesce(s.enabled, true)
        -- všem ihned po zveřejnění (bez denního souhrnu a bez rozdílu tarifu); 'daily' už nic neposílá
        and p_frequency = 'instant'
    ), matches as (
      select f.company_id, f.name, f.email, x.*
      from firms f
      join cand x on exists (select 1 from public.company_professions cp join public.professions p on p.slug = cp.profession_slug
                              where cp.company_id = f.company_id and p.category = x.category)
                 and (cardinality(f.regions) = 0 or x.region is null or x.region = any (f.regions))
      where f.email is not null
        and not exists (select 1 from app.inquiry_alerts_sent a where a.company_id = f.company_id and a.inquiry_id = x.id)
    )
    select company_id, name, email, array_agg(id order by at desc) as ids, count(*)::int as cnt
    from matches group by company_id, name, email
  loop
    n := least(r.cnt, 15);
    select string_agg(
             '<tr><td style="padding:12px 0;border-top:1px solid #dfe4eb">'
             || '<a href="' || site || '/poptavky/' || i.id || '" style="color:#05264c;font-size:16px;font-weight:700;text-decoration:none">' || app.html_escape(i.title) || '</a>'
             || '<div style="margin-top:4px;font-size:14px;color:#556273">' || app.html_escape(app.inquiry_category_label(i.category)) || ' · ' || app.html_escape(i.city)
             || coalesce(' · ' || app.region_label(i.region), '')
             || case i.term when 'asap' then ' · ihned' when 'month' then ' · do měsíce' when 'quarter' then ' · do 3 měsíců'
                             when 'date' then coalesce(' · od ' || to_char(i.term_date, 'FMDD. FMMM. YYYY'), '') else ' · termín dohodou' end
             || '</div></td></tr>', '' order by coalesce(i.confirmed_at, i.created_at) desc)
      into items
      from app.inquiries i where i.id = any (r.ids[1:n]);

    insert into public.inquiry_alert_settings (company_id) values (r.company_id) on conflict (company_id) do nothing;
    select s.unsubscribe_token into token from public.inquiry_alert_settings s where s.company_id = r.company_id;

    perform app.send_email(r.email,
      case when r.cnt = 1 then 'Nová poptávka ve vašem oboru' else r.cnt || ' nové poptávky ve vašem oboru' end,
      app.email_layout(case when r.cnt = 1 then 'Nová poptávka pro vás' else 'Nové poptávky pro vás' end,
        '<p style="margin:0 0 8px;font-size:16px;line-height:1.5;color:#556273">Zákazníci hledají řemeslníka ve vašem oboru. Ozvěte se jako první – kontakt zobrazíte v detailu poptávky.</p>'
        || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px">' || items || '</table>'
        || case when r.cnt > n then '<p style="margin:0 0 16px;font-size:14px;color:#556273">… a ' || (r.cnt - n) || ' dalších.</p>' else '' end
        || '<p style="margin:0 0 24px"><a href="' || site || '/poptavky?moje=1" style="display:inline-block;background:#fe820d;color:#05264c;'
        || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Zobrazit poptávky</a></p>'
        || '<p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#556273">Upozornění dostáváte jako ' || app.html_escape(r.name)
        || ' podle profesí firmy. <a href="' || site || '/app/nastaveni#upozorneni" style="color:#b4540a">Změnit obory nebo kraje</a> · '
        || '<a href="' || site || '/upozorneni/odhlasit?t=' || token || '" style="color:#b4540a">Odhlásit upozornění</a></p>'),
      'inquiry_alert');

    insert into app.inquiry_alerts_sent (company_id, inquiry_id)
    select r.company_id, unnest(r.ids) on conflict do nothing;
    sent := sent + 1;
  end loop;
  return sent;
end $$;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('iremeslo-inquiry-alerts', '* * * * *', $c$select app.process_inquiry_alerts('instant')$c$);
    if exists (select 1 from cron.job where jobname = 'iremeslo-inquiry-alerts-daily') then
      perform cron.unschedule('iremeslo-inquiry-alerts-daily');
    end if;
  end if;
end $$;

update public.plans set features = array_remove(features, 'instant_alerts') where 'instant_alerts' = any (features);
