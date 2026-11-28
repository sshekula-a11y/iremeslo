-- iŘemeslo – zájemci o iRemeslo SVJ (připravovaný produkt). Uložíme jen to, co potřebujeme k oznámení spuštění:
-- e-mail, roli, velikost domu, obec. Se souhlasem; mažeme nejpozději 12 měsíců od přihlášení (úklid každý den).
create table if not exists app.svj_waitlist (
  id bigint generated always as identity primary key,
  email text not null,
  name text,
  role text not null check (role in ('vybor', 'spravce', 'vlastnik', 'jine')),
  units int check (units is null or units between 1 and 10000),
  city text,
  note text,
  ip_hash text,
  created_at timestamptz not null default now(),
  unique (email)
);
alter table app.svj_waitlist enable row level security;

create or replace function public.svj_waitlist_join(p_email text, p_role text, p_units int default null, p_city text default null,
                                                    p_name text default null, p_note text default null) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  mail text := lower(btrim(coalesce(p_email, '')));
  src text := app.caller_ip_hash();
  operator_mail text := coalesce(app.setting('contact_email'), 'info@iremeslo.cz');
  role_label text;
begin
  if mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(mail) > 254 then raise exception 'neplatný e-mail' using errcode = '22023'; end if;
  if p_role not in ('vybor', 'spravce', 'vlastnik', 'jine') then raise exception 'neznámá role' using errcode = '22023'; end if;
  if p_units is not null and (p_units < 1 or p_units > 10000) then raise exception 'neplatný počet jednotek' using errcode = '22023'; end if;
  if (src is not null and (select count(*) from app.svj_waitlist where ip_hash = src and created_at > now() - interval '1 hour') >= 5)
     or (select count(*) from app.svj_waitlist where created_at > now() - interval '1 hour') >= 200 then
    raise exception 'příliš mnoho přihlášek, zkuste to prosím později' using errcode = '53400';
  end if;
  insert into app.svj_waitlist (email, name, role, units, city, note, ip_hash)
  values (mail, nullif(left(btrim(coalesce(p_name, '')), 100), ''), p_role, p_units, nullif(left(btrim(coalesce(p_city, '')), 100), ''),
          nullif(left(btrim(coalesce(p_note, '')), 1000), ''), src)
  on conflict (email) do update set role = excluded.role, units = coalesce(excluded.units, app.svj_waitlist.units),
    city = coalesce(excluded.city, app.svj_waitlist.city), name = coalesce(excluded.name, app.svj_waitlist.name),
    note = coalesce(excluded.note, app.svj_waitlist.note);

  role_label := case p_role when 'vybor' then 'člen výboru SVJ' when 'spravce' then 'správce domů' when 'vlastnik' then 'vlastník bytu' else 'jiné' end;
  perform app.send_email_reply(operator_mail, 'Zájemce o iRemeslo SVJ – ' || role_label,
    app.email_layout('Nový zájemce o iRemeslo SVJ',
      '<p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#556273">' || app.html_escape(mail) || ' · ' || role_label
      || coalesce(' · ' || p_units || ' jednotek', '') || coalesce(' · ' || app.html_escape(nullif(btrim(p_city), '')), '') || '</p>'
      || coalesce('<p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#05264c;white-space:pre-line">' || app.html_escape(nullif(btrim(p_note), '')) || '</p>', '')),
    'svj_waitlist', mail);
  return true;
end $$;
revoke all on function public.svj_waitlist_join(text, text, int, text, text, text) from public;
grant execute on function public.svj_waitlist_join(text, text, int, text, text, text) to anon, authenticated;

/** Administrace: zájemci o SVJ. */
create or replace function public.admin_svj_waitlist() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.require_admin();
  return coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'email', w.email, 'name', w.name, 'role', w.role, 'units', w.units,
    'city', w.city, 'note', w.note, 'created_at', w.created_at) order by w.created_at desc) from app.svj_waitlist w), '[]'::jsonb);
end $$;
revoke all on function public.admin_svj_waitlist() from public, anon;
grant execute on function public.admin_svj_waitlist() to authenticated;

-- úklid: nejpozději 12 měsíců od přihlášení
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('iremeslo-svj-waitlist-cleanup', '17 4 * * *', 'delete from app.svj_waitlist where created_at < now() - interval ''12 months''');
  end if;
end $$;
