-- iŘemeslo – ověřená hodnocení firem (audit, fáze 8).
-- Hodnotit může jen zákazník, který přes iRemeslo.cz vybral nabídku firmy (odkaz z jeho e-mailu), jedno hodnocení
-- k jedné poptávce. Výzva přijde e-mailem 14 dní po výběru nabídky (nebo týden po zahájení prací, je-li později).
-- Hodnocení zůstane i po smazání poptávky (úklid po 90 dnech) – uloží se jen obor, obec a jméno ve tvaru „Jana D.“
-- nebo „Zákazník“, podle volby zákazníka. Firma může odpovědět, provozovatel může hodnocení skrýt.
-- Způsob ověření zveřejňujeme u hodnocení (§ 5 odst. 6 zákona o ochraně spotřebitele).

create table if not exists app.reviews (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inquiry_id uuid unique references app.inquiries(id) on delete set null,
  offer_id uuid references app.inquiry_offers(id) on delete set null,
  rating smallint not null check (rating between 1 and 5),
  text text check (text is null or length(text) <= 1000),
  author text not null check (length(author) between 1 and 60),
  show_name boolean not null default true,
  category text,
  city text,
  status text not null default 'published' check (status in ('published', 'hidden')),
  reply text check (reply is null or length(reply) <= 1000),
  reply_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reviews_company_idx on app.reviews (company_id, created_at desc);
create index if not exists reviews_offer_idx on app.reviews (offer_id);
alter table app.reviews enable row level security;

alter table app.inquiry_offers add column if not exists review_requested_at timestamptz;

/** „Jana Dvořáková“ → „Jana D.“ */
create or replace function app.review_author(p_name text, p_show boolean) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case when not p_show or coalesce(btrim(p_name), '') = '' then 'Zákazník'
    else left(split_part(btrim(p_name), ' ', 1), 40)
         || case when array_length(regexp_split_to_array(btrim(p_name), '\s+'), 1) > 1
                 then ' ' || upper(left((regexp_split_to_array(btrim(p_name), '\s+'))[array_length(regexp_split_to_array(btrim(p_name), '\s+'), 1)], 1)) || '.'
                 else '' end
  end
$$;

/** Průměr a počet zveřejněných hodnocení firmy. */
create or replace function app.company_rating(p_company uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('avg', round(avg(rating)::numeric, 1), 'count', count(*))
  from app.reviews where company_id = p_company and status = 'published'
$$;

/** Formulář hodnocení (odkaz z e-mailu zákazníka). */
create or replace function public.review_form(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  iid uuid := app.inquiry_id_by_token(p_token);
  i app.inquiries%rowtype;
  o app.inquiry_offers%rowtype;
  r app.reviews%rowtype;
  firm text;
begin
  if iid is null then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  select * into i from app.inquiries where id = iid;
  select * into o from app.inquiry_offers where inquiry_id = iid and status = 'accepted' limit 1;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_offer'); end if;
  select name into firm from public.companies where id = o.company_id;
  select * into r from app.reviews where inquiry_id = iid;
  return jsonb_build_object('ok', true, 'firm', firm, 'title', i.title, 'city', i.city,
    'name_preview', app.review_author(i.contact_name, true),
    'review', case when r.id is null then null else jsonb_build_object('rating', r.rating, 'text', r.text, 'show_name', r.show_name,
      'created_at', r.created_at, 'editable', r.created_at > now() - interval '60 days') end);
end $$;
revoke all on function public.review_form(text) from public;
grant execute on function public.review_form(text) to anon, authenticated;

create or replace function public.submit_review(p_token text, p_rating int, p_text text, p_show_name boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  iid uuid := app.inquiry_id_by_token(p_token);
  i app.inquiries%rowtype;
  o app.inquiry_offers%rowtype;
  existing app.reviews%rowtype;
  v_text text := nullif(left(btrim(coalesce(p_text, '')), 1000), '');
  owner_mail text;
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
begin
  if iid is null then raise exception 'odkaz neplatí' using errcode = '22023'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'zvolte počet hvězdiček 1 až 5' using errcode = '22023'; end if;
  select * into i from app.inquiries where id = iid;
  select * into o from app.inquiry_offers where inquiry_id = iid and status = 'accepted' limit 1;
  if not found then raise exception 'hodnotit lze jen firmu, jejíž nabídku jste vybrali' using errcode = '42501'; end if;
  select * into existing from app.reviews where inquiry_id = iid for update;
  if existing.id is not null then
    if existing.created_at < now() - interval '60 days' then raise exception 'hodnocení už nejde upravit' using errcode = '22023'; end if;
    update app.reviews set rating = p_rating, text = v_text, show_name = coalesce(p_show_name, true),
      author = app.review_author(i.contact_name, coalesce(p_show_name, true)), updated_at = now()
    where id = existing.id;
    return jsonb_build_object('ok', true, 'updated', true);
  end if;
  insert into app.reviews (company_id, inquiry_id, offer_id, rating, text, author, show_name, category, city)
  values (o.company_id, iid, o.id, p_rating, v_text, app.review_author(i.contact_name, coalesce(p_show_name, true)),
          coalesce(p_show_name, true), i.category, i.city);

  select u.email into owner_mail from public.memberships m join auth.users u on u.id = m.user_id
  where m.company_id = o.company_id and m.role = 'owner' order by m.created_at limit 1;
  if owner_mail is not null then
    perform app.send_email(owner_mail, 'Nové hodnocení od zákazníka: ' || repeat('★', p_rating) || repeat('☆', 5 - p_rating),
      app.email_layout('Máte nové hodnocení',
        '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#556273">Zákazník z poptávky <strong style="color:#05264c">„'
        || app.html_escape(i.title) || '“</strong> vás ohodnotil: <strong style="color:#05264c">' || repeat('★', p_rating) || repeat('☆', 5 - p_rating) || '</strong></p>'
        || coalesce('<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#05264c;white-space:pre-line">„' || app.html_escape(v_text) || '“</p>', '')
        || '<p style="margin:0 0 24px"><a href="' || site || '/app/hodnoceni" style="display:inline-block;background:#fe820d;color:#05264c;'
        || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Zobrazit a odpovědět</a></p>'),
      'review_new');
  end if;
  return jsonb_build_object('ok', true, 'updated', false);
end $$;
revoke all on function public.submit_review(text, int, text, boolean) from public;
grant execute on function public.submit_review(text, int, text, boolean) to anon, authenticated;

/** Porovnání nabídek pro zákazníka – navíc hodnocení firmy. */
create or replace function public.inquiry_offers(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare iid uuid := app.inquiry_id_by_token(p_token);
begin
  if iid is null then return null; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', o.id, 'firm', c.name, 'ico', c.ico, 'city', c.city, 'web', c.web,
      'professions', (select jsonb_agg(p.name order by p.name) from public.company_professions cp join public.professions p on p.slug = cp.profession_slug where cp.company_id = c.id),
      'price', o.price, 'vat_note', o.vat_note, 'start_date', o.start_date, 'duration', o.duration, 'message', o.message,
      'valid_until', o.valid_until, 'status', o.status, 'created_at', o.created_at,
      'rating', app.company_rating(c.id),
      'reviews', (select coalesce(jsonb_agg(jsonb_build_object('rating', rv.rating, 'text', rv.text, 'author', rv.author, 'city', rv.city,
                    'created_at', rv.created_at, 'reply', rv.reply) order by rv.created_at desc), '[]'::jsonb)
                  from (select * from app.reviews where company_id = c.id and status = 'published' order by created_at desc limit 3) rv),
      'phone', case when o.status = 'accepted' then c.phone end,
      'email', case when o.status = 'accepted' then coalesce(c.email, (select u.email from public.memberships m join auth.users u on u.id = m.user_id
                                                                     where m.company_id = c.id and m.role = 'owner' order by m.created_at limit 1)) end)
      order by case o.status when 'accepted' then 0 when 'sent' then 1 else 2 end, o.price)
    from app.inquiry_offers o join public.companies c on c.id = o.company_id
    where o.inquiry_id = iid and o.status <> 'withdrawn'), '[]'::jsonb);
end $$;
revoke all on function public.inquiry_offers(text) from public;
grant execute on function public.inquiry_offers(text) to anon, authenticated;

/** Hodnocení firmy v aplikaci (kdo je členem firmy). */
create or replace function public.my_reviews(p_company uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.is_staff(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  return jsonb_build_object('rating', app.company_rating(p_company),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'rating', r.rating, 'text', r.text, 'author', r.author,
      'category', r.category, 'city', r.city, 'status', r.status, 'reply', r.reply, 'reply_at', r.reply_at, 'created_at', r.created_at)
      order by r.created_at desc) from app.reviews r where r.company_id = p_company), '[]'::jsonb));
end $$;
revoke all on function public.my_reviews(uuid) from public, anon;
grant execute on function public.my_reviews(uuid) to authenticated;

create or replace function public.reply_review(p_company uuid, p_review uuid, p_reply text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v text := nullif(left(btrim(coalesce(p_reply, '')), 1000), '');
begin
  if not app.can_write(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  update app.reviews set reply = v, reply_at = case when v is null then null else now() end, updated_at = now()
  where id = p_review and company_id = p_company;
  if not found then raise exception 'hodnocení nenalezeno' using errcode = '22023'; end if;
end $$;
revoke all on function public.reply_review(uuid, uuid, text) from public, anon;
grant execute on function public.reply_review(uuid, uuid, text) to authenticated;

create or replace function public.admin_reviews() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.require_admin();
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'company_id', r.company_id, 'firm', c.name, 'rating', r.rating,
    'text', r.text, 'author', r.author, 'city', r.city, 'status', r.status, 'reply', r.reply, 'created_at', r.created_at) order by r.created_at desc)
    from (select * from app.reviews order by created_at desc limit 300) r join public.companies c on c.id = r.company_id), '[]'::jsonb);
end $$;
revoke all on function public.admin_reviews() from public, anon;
grant execute on function public.admin_reviews() to authenticated;

create or replace function public.admin_review_status(p_id uuid, p_status text, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare cid uuid;
begin
  perform app.require_admin();
  if p_status not in ('published', 'hidden') then raise exception 'neznámý stav' using errcode = '22023'; end if;
  update app.reviews set status = p_status, updated_at = now() where id = p_id returning company_id into cid;
  if cid is null then raise exception 'hodnocení nenalezeno' using errcode = '22023'; end if;
  perform app.log_admin('review_' || p_status, cid, null, jsonb_build_object('review', p_id, 'reason', p_reason));
end $$;
revoke all on function public.admin_review_status(uuid, text, text) from public, anon;
grant execute on function public.admin_review_status(uuid, text, text) to authenticated;

/** Výzva k hodnocení e-mailem: jednou, 14 dní po výběru nabídky (nebo týden po zahájení prací, je-li později). */
create or replace function app.process_review_requests() returns int
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  r record;
  n int := 0;
  token text;
  link text;
  site text := rtrim(coalesce(app.setting('site_url'), 'https://www.iremeslo.cz'), '/');
begin
  for r in
    select o.id as offer_id, o.inquiry_id, i.title, i.contact_email, c.name as firm
    from app.inquiry_offers o
    join app.inquiries i on i.id = o.inquiry_id and not i.is_demo
    join public.companies c on c.id = o.company_id
    where o.status = 'accepted' and o.review_requested_at is null
      and greatest(o.decided_at + interval '14 days', coalesce(o.start_date + 7, o.decided_at::date)) <= now()
      and o.decided_at > now() - interval '80 days'
      and not exists (select 1 from app.reviews rv where rv.inquiry_id = o.inquiry_id)
    limit 200
  loop
    token := encode(gen_random_bytes(32), 'hex');
    insert into app.inquiry_tokens (token_hash, inquiry_id) values (encode(digest(token, 'sha256'), 'hex'), r.inquiry_id);
    link := site || '/hodnoceni?t=' || token;
    perform app.send_email(r.contact_email, 'Jak jste byli spokojeni? ' || r.firm, app.email_layout('Jak jste byli spokojeni?',
      '<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#556273">K poptávce <strong style="color:#05264c">„' || app.html_escape(r.title)
      || '“</strong> jste vybrali nabídku firmy <strong style="color:#05264c">' || app.html_escape(r.firm) || '</strong>.</p>'
      || '<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#556273">Ohodnoťte ji prosím – zabere to minutu a pomůžete dalším zákazníkům vybrat. '
      || 'Hodnocení je ověřené: může ho napsat jen ten, kdo nabídku firmy přes iRemeslo.cz vybral.</p>'
      || '<p style="margin:0 0 24px"><a href="' || link || '" style="display:inline-block;background:#fe820d;color:#05264c;'
      || 'font-size:16px;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:12px">Ohodnotit firmu</a></p>'
      || '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#556273">Práce ještě neskončila? Odkaz platí i později.</p>'),
      'review_request');
    update app.inquiry_offers set review_requested_at = now() where id = r.offer_id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function app.process_review_requests() from public, anon, authenticated;
revoke all on function app.company_rating(uuid), app.review_author(text, boolean) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('iremeslo-review-requests', '41 9 * * *', 'select app.process_review_requests()');
  end if;
end $$;
