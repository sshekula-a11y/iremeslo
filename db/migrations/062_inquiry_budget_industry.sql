-- iŘemeslo – poptávky: orientační rozpočet (od–do nebo pevný), poptávky pro průmysly (firmy) a upozornění
-- e-mailem s odkazem na každou poptávku zvlášť. Firma i řemeslník vybírají nejvýše 5 krajů.
--
-- 1. Rozpočet: povinný u nových poptávek (hlídá submit_inquiry), starší poptávky ho nemají (zobrazí se „neuveden“).
-- 2. Obor „Průmysl a služby pro firmy“ (category = 'prumysl') s povinným průmyslem z tabulky industries (migrace 060).
-- 3. Upozornění: firma dostane poptávku, když sedí profese (obor) NEBO průmysl, a kraj (nejvýše 5, prázdné = celá ČR).
--    Každá poptávka chodí v samostatném e-mailu s rozpočtem a tlačítkem „Zobrazit poptávku a reagovat“.

-- 1 ------------------------------------------------------------------------
alter table app.inquiries add column if not exists budget_kind text check (budget_kind in ('range', 'fixed'));
alter table app.inquiries add column if not exists budget_min numeric(14, 2);
alter table app.inquiries add column if not exists budget_max numeric(14, 2);
alter table app.inquiries drop constraint if exists inquiries_budget_check;
alter table app.inquiries add constraint inquiries_budget_check check (
  (budget_kind is null and budget_min is null and budget_max is null)
  or (budget_kind is not null and budget_min >= 100 and budget_max <= 1000000000 and budget_min <= budget_max
      and (budget_kind = 'range' or budget_min = budget_max)));

-- 2 ------------------------------------------------------------------------
alter table app.inquiries add column if not exists industry text references public.industries(slug) on update cascade on delete set null;
alter table app.inquiries drop constraint if exists inquiries_category_check;
alter table app.inquiries add constraint inquiries_category_check check (category in (
  'malovani', 'fasady', 'cisteni', 'renovace', 'strechy', 'podlahy', 'obklady', 'zednicke',
  'instalace', 'elektro', 'tesarske', 'zahrada', 'uklid', 'auto', 'prumysl', 'jine'));
alter table app.inquiries drop constraint if exists inquiries_industry_check;
alter table app.inquiries add constraint inquiries_industry_check check ((category = 'prumysl') = (industry is not null)) not valid;
alter table app.inquiries validate constraint inquiries_industry_check;
create index if not exists inquiries_industry_idx on app.inquiries (industry) where industry is not null;

create or replace function app.inquiry_category_label(p text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case p
    when 'auto' then 'Automobilový průmysl' when 'cisteni' then 'Čištění střech, fasád a dlažeb' when 'elektro' then 'Elektroinstalace'
    when 'fasady' then 'Fasády a zateplení' when 'malovani' then 'Malování a natěračství' when 'obklady' then 'Obklady a dlažby'
    when 'podlahy' then 'Podlahy' when 'renovace' then 'Renovace exteriérů nemovitostí' when 'strechy' then 'Střechy a klempířství'
    when 'tesarske' then 'Tesařské a truhlářské práce' when 'uklid' then 'Úklid' when 'instalace' then 'Voda, topení, plyn'
    when 'zahrada' then 'Zahrada a terénní úpravy' when 'zednicke' then 'Zednické práce a rekonstrukce'
    when 'prumysl' then 'Průmysl a služby pro firmy' else 'Jiné' end
$$;

/** Rozpočet poptávky textem: „50 000 – 80 000 Kč“, „pevný rozpočet 60 000 Kč“, null když chybí. */
create or replace function app.inquiry_budget_label(p_kind text, p_min numeric, p_max numeric) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case
    when p_kind = 'fixed' then 'pevný rozpočet ' || replace(to_char(p_max, 'FM999G999G999G990'), ',', ' ') || ' Kč'
    when p_kind = 'range' then replace(to_char(p_min, 'FM999G999G999G990'), ',', ' ') || ' – '
                               || replace(to_char(p_max, 'FM999G999G999G990'), ',', ' ') || ' Kč'
  end
$$;

create or replace function app.inquiry_public(i app.inquiries) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', i.id, 'slug', i.slug, 'created_at', coalesce(i.confirmed_at, i.created_at), 'status',
    case when i.status = 'open' and i.expires_at < now() then 'expired' else i.status end,
    'category', i.category, 'title', i.title, 'quantity', i.quantity, 'unit', i.unit,
    'industry', i.industry, 'industry_name', (select d.name from public.industries d where d.slug = i.industry),
    'budget_kind', i.budget_kind, 'budget_min', i.budget_min, 'budget_max', i.budget_max,
    'description', i.description, 'city', i.city, 'zip', i.zip, 'region', i.region,
    'term', i.term, 'term_from', i.term_from, 'term_date', i.term_date,
    'expires_at', i.expires_at, 'is_demo', i.is_demo,
    -- fotky jen u nepotvrzené a aktivní poptávky (po uzavření je úklid smaže)
    'photos', case when i.photos_folder is not null and i.status in ('pending', 'open') then app.inquiry_photos(i.photos_folder) else '[]'::jsonb end,
    'views', (select count(*) from app.inquiry_contact_views v where v.inquiry_id = i.id)
  )
$$;
revoke all on function app.inquiry_public(app.inquiries) from public, anon, authenticated;

-- Seznam poptávek: navíc filtr podle průmyslu (p_industry) a „Moje obory“ podle profesí NEBO průmyslů firmy
-- (p_categories / p_industries). Jinak beze změny proti 019.
drop function if exists public.list_inquiries(text, text, int, int, text, int, text[]);
create or replace function public.list_inquiries(p_category text default null, p_city text default null,
                                                 p_limit int default 20, p_offset int default 0,
                                                 p_region text default null, p_days int default null,
                                                 p_categories text[] default null, p_industry text default null,
                                                 p_industries text[] default null) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with live as (
    select * from app.inquiries i where i.status = 'open' and i.expires_at >= now()
  ), f as (
    select * from live i
    where not i.is_demo
      and (coalesce(p_category, '') = '' or i.category = p_category)
      and (cardinality(coalesce(p_categories, '{}')) + cardinality(coalesce(p_industries, '{}')) = 0
           or i.category = any (coalesce(p_categories, '{}')) or i.industry = any (coalesce(p_industries, '{}')))
      and (coalesce(p_industry, '') = '' or i.industry = p_industry)
      and (coalesce(p_region, '') = '' or i.region = p_region)
      and (p_days is null or coalesce(i.confirmed_at, i.created_at) >= now() - make_interval(days => least(greatest(p_days, 1), 365)))
      and (coalesce(trim(p_city), '') = '' or i.city ilike '%' || replace(replace(trim(p_city), '%', ''), '_', '') || '%'
           or i.zip like replace(replace(trim(p_city), ' ', ''), '%', '') || '%'
           or replace(i.zip, ' ', '') like replace(replace(trim(p_city), ' ', ''), '%', '') || '%')
  ), real_count as (
    select count(*) as n from live where not is_demo
  )
  select jsonb_build_object(
    'total', (select count(*) from f),
    'real_total', (select n from real_count),
    'items', coalesce((select jsonb_agg(app.inquiry_public(x) order by coalesce(x.confirmed_at, x.created_at) desc)
                       from (select * from f order by coalesce(confirmed_at, created_at) desc
                             limit least(greatest(coalesce(p_limit, 20), 1), 50) offset greatest(coalesce(p_offset, 0), 0)) x), '[]'::jsonb),
    'demo', case when (select n from real_count) >= 5 then '[]'::jsonb else
      coalesce((select jsonb_agg(app.inquiry_public(x) order by x.created_at desc)
                from (select * from live where is_demo order by created_at desc
                      limit least(greatest(coalesce(p_limit, 20), 1), 50)) x), '[]'::jsonb) end
  )
$$;
revoke all on function public.list_inquiries(text, text, int, int, text, int, text[], text, text[]) from public;
grant execute on function public.list_inquiries(text, text, int, int, text, int, text[], text, text[]) to anon, authenticated;

/** Přechod při nasazení: poptávka bez klíče budget_kind (starší verze webu) projde bez rozpočtu. Migrace 063 vrací false. */
create or replace function app.inquiry_budget_legacy_ok(p jsonb) returns boolean
language sql immutable set search_path = public, pg_temp as $$ select not (p ? 'budget_kind') $$;
revoke all on function app.inquiry_budget_legacy_ok(jsonb) from public, anon, authenticated;

-- Zadání poptávky: navíc povinný rozpočet a u oboru „prumysl“ povinný průmysl. Zbytek beze změny proti 031.
create or replace function public.submit_inquiry(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_email text := lower(trim(coalesce(p ->> 'contact_email', '')));
  v_title text := trim(coalesce(p ->> 'title', ''));
  v_term text := coalesce(nullif(p ->> 'term', ''), 'flexible');
  v_term_date date := nullif(p ->> 'term_date', '')::date;
  v_term_from date := nullif(p ->> 'term_from', '')::date;
  v_phone text := nullif(regexp_replace(trim(coalesce(p ->> 'contact_phone', '')), '\s+', ' ', 'g'), '');
  v_zip text := nullif(trim(coalesce(p ->> 'zip', '')), '');
  v_region text := coalesce(nullif(p ->> 'region', ''), app.region_from_zip(nullif(trim(coalesce(p ->> 'zip', '')), '')));
  v_folder text := nullif(p ->> 'photos_folder', '');
  v_category text := p ->> 'category';
  v_industry text := case when p ->> 'category' = 'prumysl' then nullif(p ->> 'industry', '') end;
  v_bkind text := coalesce(nullif(p ->> 'budget_kind', ''), 'range');
  v_bmin numeric;
  v_bmax numeric;
  v_src text := app.caller_ip_hash();
  token text := encode(gen_random_bytes(32), 'hex');
  new_id uuid;
  link text;
  sent boolean;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then
    raise exception 'neplatný e-mail' using errcode = '22023';
  end if;
  if v_category = 'prumysl' and (v_industry is null or not exists (select 1 from public.industries d where d.slug = v_industry and d.published)) then
    raise exception 'vyberte průmysl' using errcode = '22023';
  end if;
  -- Rozpočet: částky v Kč (mezery a desetinná čárka povoleny); pevný rozpočet = jedna částka.
  begin
    v_bmin := nullif(replace(regexp_replace(coalesce(p ->> 'budget_min', ''), '\s', '', 'g'), ',', '.'), '')::numeric;
    v_bmax := nullif(replace(regexp_replace(coalesce(p ->> 'budget_max', ''), '\s', '', 'g'), ',', '.'), '')::numeric;
  exception when others then
    raise exception 'rozpočet zadejte jako částku v Kč' using errcode = '22023';
  end;
  if v_bkind = 'fixed' then v_bmin := coalesce(v_bmin, v_bmax); v_bmax := v_bmin; end if;
  if (v_bmin is null or v_bmax is null) and app.inquiry_budget_legacy_ok(p) then
    -- jen při nasazení: starší verze webu pole rozpočtu vůbec neposílá (migrace 063 tuto výjimku ruší)
    v_bkind := null; v_bmin := null; v_bmax := null;
  elsif v_bkind not in ('range', 'fixed') or v_bmin is null or v_bmax is null then
    raise exception 'vyplňte orientační rozpočet' using errcode = '22023';
  elsif v_bmin < 100 or v_bmax > 1000000000 then
    raise exception 'rozpočet musí být mezi 100 Kč a 1 mld. Kč' using errcode = '22023';
  elsif v_bmax < v_bmin then
    raise exception 'rozpočet „do“ nesmí být nižší než „od“' using errcode = '22023';
  end if;
  if v_term = 'date' then
    if v_term_from is null and v_term_date is null then
      raise exception 'zadejte datum zahájení nebo dokončení' using errcode = '22023';
    end if;
    if coalesce(v_term_from, current_date) < current_date or coalesce(v_term_date, current_date) < current_date then
      raise exception 'zadejte termín v budoucnosti' using errcode = '22023';
    end if;
    if v_term_from is not null and v_term_date is not null and v_term_date < v_term_from then
      raise exception 'dokončení nesmí být před zahájením' using errcode = '22023';
    end if;
  end if;
  if v_folder is not null and v_folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'neplatné fotky' using errcode = '22023';
  end if;
  if v_folder is not null and exists (select 1 from app.inquiries where photos_folder = v_folder::uuid) then
    raise exception 'fotky už patří jiné poptávce' using errcode = '22023';
  end if;
  -- Limity proti spamu: na adresu návštěvníka (formulář volá databázi přímo z prohlížeče, adresu dodá Cloudflare
  -- a volající ji nepodvrhne) a pojistka na nepotvrzené poptávky. Potvrzené poptávky ostatních nic neblokuje.
  if v_src is not null and ((select count(*) from app.inquiries where src_hash = v_src and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from app.inquiries where src_hash = v_src and created_at > now() - interval '1 day') >= 15) then
    raise exception 'příliš mnoho poptávek z jednoho místa, zkuste to později' using errcode = '53400';
  end if;
  if (select count(*) from app.inquiries where status = 'pending' and created_at > now() - interval '1 hour') >= 300 then
    raise exception 'příliš mnoho poptávek, zkuste to za chvíli' using errcode = '53400';
  end if;
  if (select count(*) from app.inquiries where contact_email = v_email and created_at > now() - interval '1 day') >= 5 then
    raise exception 'z tohoto e-mailu bylo dnes zadáno příliš mnoho poptávek' using errcode = '53400';
  end if;

  insert into app.inquiries (category, industry, title, quantity, unit, description, city, zip, region, street, term, term_from, term_date,
                             budget_kind, budget_min, budget_max,
                             contact_name, contact_phone, contact_email, token_hash, photos_folder, src_hash)
  values (v_category, v_industry, v_title, nullif(p ->> 'quantity', '')::numeric, nullif(p ->> 'unit', ''),
          trim(coalesce(p ->> 'description', '')), trim(coalesce(p ->> 'city', '')), v_zip, v_region,
          nullif(trim(coalesce(p ->> 'street', '')), ''), v_term, case when v_term = 'date' then v_term_from end,
          case when v_term = 'date' then v_term_date end,
          v_bkind, round(v_bmin), round(v_bmax),
          trim(coalesce(p ->> 'contact_name', '')), v_phone, v_email, encode(digest(token, 'sha256'), 'hex'), v_folder::uuid, v_src)
  returning id into new_id;

  link := rtrim(app.setting('site_url'), '/') || '/poptavky/sprava?t=' || token;
  sent := app.send_email(v_email, 'Potvrďte svou poptávku na iRemeslo.cz', app.email_layout('Potvrďte svou poptávku',
    '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#556273">Děkujeme za zadání poptávky '
    || '<strong style="color:#05264c">„' || app.html_escape(v_title) || '“</strong>.</p>'
    || '<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#556273">Poptávku zveřejníme, jakmile ji potvrdíte. '
    || 'Hned potom ji pošleme e-mailem firmám a řemeslníkům z vašeho oboru a kraje. Ozvou se vám jen ti s IČO ověřeným v ARES.</p>'
    || '<p style="margin:0 0 24px"><a href="' || link || '" style="display:inline-block;background:#fe820d;color:#05264c;'
    || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Potvrdit a zveřejnit poptávku</a></p>'
    || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Stejným odkazem poptávku později uzavřete, '
    || 'až najdete dodavatele. E-mail si proto uschovejte.<br>Tlačítko nefunguje? Zkopírujte tento odkaz do prohlížeče:<br>'
    || '<span style="word-break:break-all;color:#b4540a">' || link || '</span></p>'
    || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Pokud jste poptávku nezadali, e-mail ignorujte – '
    || 'nepotvrzenou poptávku do 3 dnů smažeme.</p>'), 'poptavka');
  return jsonb_build_object('id', new_id, 'email_sent', sent);
end $$;
revoke all on function public.submit_inquiry(jsonb) from public;
grant execute on function public.submit_inquiry(jsonb) to anon, authenticated;

-- 3 ------------------------------------------------------------------------
-- Kraje upozornění: nejvýše 5 (prázdné = celá ČR).
alter table public.inquiry_alert_settings drop constraint if exists inquiry_alert_settings_regions_max;
alter table public.inquiry_alert_settings add constraint inquiry_alert_settings_regions_max check (cardinality(regions) <= 5);

create or replace function public.save_alert_settings(p_company uuid, p_enabled boolean, p_frequency text, p_regions text[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.can_write(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  if cardinality(coalesce(p_regions, '{}')) > 5 then raise exception 'vyberte nejvýše 5 krajů' using errcode = '22023'; end if;
  insert into public.inquiry_alert_settings (company_id, enabled, frequency, regions, updated_at)
  values (p_company, p_enabled, 'instant', coalesce(p_regions, '{}'), now())
  on conflict (company_id) do update set enabled = excluded.enabled, frequency = 'instant', regions = excluded.regions, updated_at = now();
end $$;
revoke all on function public.save_alert_settings(uuid, boolean, text, text[]) from public, anon;
grant execute on function public.save_alert_settings(uuid, boolean, text, text[]) to authenticated;

/**
 * Upozornění na nové poptávky – každá poptávka v samostatném e-mailu s odkazem na detail.
 * Firma ji dostane, když sedí profese (obor poptávky) nebo průmysl a kraj. Volá se každou minutu (cron).
 * Nejvýš 10 e-mailů jedné firmě za běh, zbytek v dalším běhu; 'daily' už nic neposílá (migrace 061).
 */
create or replace function app.process_inquiry_alerts(p_frequency text) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
  r record;
  sent int := 0;
  link text;
  token text;
  v_budget text;
  v_label text;
  v_qty text;
  v_term text;
  v_excerpt text;
begin
  if p_frequency <> 'instant' then return 0; end if;
  for r in
    with cand as (
      select i.* from app.inquiries i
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
    ), matches as (
      select f.company_id, f.name, f.email, x.id as inquiry_id,
             row_number() over (partition by f.company_id order by coalesce(x.confirmed_at, x.created_at)) as nr,
             (select string_agg(p.name, ', ' order by p.name) from public.company_professions cp join public.professions p on p.slug = cp.profession_slug
               where cp.company_id = f.company_id and p.category = x.category) as by_profession,
             (select d.name from public.company_industries ci join public.industries d on d.slug = ci.industry_slug
               where ci.company_id = f.company_id and ci.industry_slug = x.industry) as by_industry
      from firms f
      join cand x on (cardinality(f.regions) = 0 or x.region is null or x.region = any (f.regions))
      where f.email is not null
        and not exists (select 1 from app.inquiry_alerts_sent a where a.company_id = f.company_id and a.inquiry_id = x.id)
    )
    select m.*, i.* from matches m join app.inquiries i on i.id = m.inquiry_id
    where (m.by_profession is not null or m.by_industry is not null) and m.nr <= 10
    order by m.company_id, m.nr
  loop
    insert into public.inquiry_alert_settings (company_id) values (r.company_id) on conflict (company_id) do nothing;
    select s.unsubscribe_token into token from public.inquiry_alert_settings s where s.company_id = r.company_id;

    link := site || '/poptavky/' || coalesce(r.slug, r.id::text);
    v_budget := app.inquiry_budget_label(r.budget_kind, r.budget_min, r.budget_max);
    v_label := coalesce((select d.name from public.industries d where d.slug = r.industry), app.inquiry_category_label(r.category));
    v_qty := case when r.unit = 'pausal' then 'paušál'
                when r.quantity is not null then replace(trim_scale(r.quantity)::text, '.', ',') || coalesce(' ' || case r.unit when 'm2' then 'm²' else r.unit end, '') end;
    v_term := case r.term when 'asap' then 'ihned' when 'month' then 'do měsíce' when 'quarter' then 'do 3 měsíců'
                        when 'date' then concat_ws(' – ', to_char(r.term_from, 'FMDD. FMMM. YYYY'), to_char(r.term_date, 'FMDD. FMMM. YYYY'))
                        else 'dohodou' end;
    v_excerpt := case when length(r.description) > 280 then left(r.description, 277) || '…' else r.description end;

    perform app.send_email(r.email,
      'Nová poptávka: ' || r.title || ' (' || r.city || ')',
      app.email_layout('Nová poptávka ve vašem oboru',
        '<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#556273">Zákazník právě zveřejnil poptávku, která odpovídá '
        || case when r.by_industry is not null then 'vašemu průmyslu' else 'vašim profesím' end
        || ' a krajům. Kontakt a možnost poslat nabídku najdete v detailu poptávky.</p>'
        || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border:1px solid #dfe4eb;border-radius:12px">'
        || '<tr><td style="padding:16px 18px">'
        || '<div style="font-size:13px;font-weight:700;color:#b4540a;text-transform:uppercase;letter-spacing:.03em">' || app.html_escape(v_label) || '</div>'
        || '<a href="' || link || '" style="display:block;margin-top:4px;color:#05264c;font-size:19px;font-weight:700;text-decoration:none">' || app.html_escape(r.title) || '</a>'
        || '<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:12px;font-size:15px;line-height:1.6;color:#05264c">'
        || '<tr><td style="padding-right:14px;color:#556273">Rozpočet</td><td style="font-weight:700">'
        ||   coalesce(app.html_escape(v_budget), 'neuveden') || '</td></tr>'
        || '<tr><td style="padding-right:14px;color:#556273">Místo</td><td>' || app.html_escape(r.city) || coalesce(', ' || app.region_label(r.region), '') || '</td></tr>'
        || '<tr><td style="padding-right:14px;color:#556273">Termín</td><td>' || app.html_escape(v_term) || '</td></tr>'
        || coalesce('<tr><td style="padding-right:14px;color:#556273">Rozsah</td><td>' || app.html_escape(v_qty) || '</td></tr>', '')
        || '</table>'
        || '<p style="margin:12px 0 0;font-size:14px;line-height:1.5;color:#556273">' || app.html_escape(v_excerpt) || '</p>'
        || '</td></tr></table>'
        || '<p style="margin:0 0 24px"><a href="' || link || '" style="display:inline-block;background:#fe820d;color:#05264c;'
        || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Zobrazit poptávku a reagovat</a></p>'
        || '<p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#556273">Upozornění dostáváte jako ' || app.html_escape(r.name)
        || ' podle ' || case when r.by_industry is not null then 'průmyslu ' || app.html_escape(r.by_industry) else 'profesí ' || app.html_escape(r.by_profession) end
        || '. <a href="' || site || '/app/nastaveni#upozorneni" style="color:#b4540a">Změnit obory nebo kraje</a> · '
        || '<a href="' || site || '/upozorneni/odhlasit?t=' || token || '" style="color:#b4540a">Odhlásit upozornění</a></p>'),
      'inquiry_alert');

    insert into app.inquiry_alerts_sent (company_id, inquiry_id) values (r.company_id, r.inquiry_id) on conflict do nothing;
    sent := sent + 1;
  end loop;
  return sent;
end $$;
revoke all on function app.process_inquiry_alerts(text) from public, anon, authenticated;
