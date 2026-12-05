-- iŘemeslo – časové razítko RFC 3161 k podpisu prstem (bez investice: veřejné autority DigiCert / FreeTSA).
--
-- Po uložení podpisu server pošle otisk podpisu (signature_hash, SHA-256) autoritě a token uloží sem.
-- Token dokazuje, že podpis (a tím i otisk dokladu) existoval v čase razítka; ověří ho kdokoli
-- (openssl ts -verify). Nejde o kvalifikované razítko podle eIDAS – to vyžaduje placenou službu.
-- Razítko se k podpisu přidá jen jednou, musí obsahovat otisk právě tohoto podpisu a jeho čas
-- nesmí být před podpisem ani v budoucnosti.

create table if not exists public.signature_timestamps (
  signature_id uuid primary key references public.document_signatures(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  tsa text not null check (tsa in ('DigiCert', 'FreeTSA')),
  token text not null check (length(token) between 100 and 30000),
  gen_time timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists signature_timestamps_company_idx on public.signature_timestamps (company_id);
alter table public.signature_timestamps enable row level security;
drop policy if exists signature_timestamps_read on public.signature_timestamps;
create policy signature_timestamps_read on public.signature_timestamps for select using (app.is_staff(company_id));
revoke all on public.signature_timestamps from anon, authenticated;
grant select on public.signature_timestamps to authenticated;

/** Uloží razítko k podpisu po kontrolách (jednou; token obsahuje otisk podpisu; čas sedí). */
create or replace function app.attach_timestamp(p_signature uuid, p_tsa text, p_token text, p_gen_time timestamptz) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.document_signatures%rowtype;
  raw bytea;
begin
  select * into s from public.document_signatures where id = p_signature;
  if not found then return false; end if;
  if exists (select 1 from public.signature_timestamps t where t.signature_id = s.id) then return false; end if;
  if p_tsa not in ('DigiCert', 'FreeTSA') then raise exception 'neznámá autorita' using errcode = '22023'; end if;
  begin
    raw := decode(p_token, 'base64');
  exception when others then
    raise exception 'neplatné razítko' using errcode = '22023';
  end;
  if position(decode(s.signature_hash, 'hex') in raw) = 0 then raise exception 'razítko nepatří k podpisu' using errcode = '22023'; end if;
  if p_gen_time < s.signed_at - interval '2 minutes' or p_gen_time > now() + interval '2 minutes' then
    raise exception 'čas razítka nesedí' using errcode = '22023';
  end if;
  insert into public.signature_timestamps (signature_id, company_id, tsa, token, gen_time)
  values (s.id, s.company_id, p_tsa, p_token, p_gen_time)
  on conflict (signature_id) do nothing;
  return found;
end $$;
revoke all on function app.attach_timestamp(uuid, text, text, timestamptz) from public, anon, authenticated;

/** Firma: podpisy dokladu bez razítka (otisk k orazítkování). */
create or replace function public.signatures_to_stamp(p_document uuid)
returns table (side text, signature_hash text)
language sql stable security definer set search_path = public, pg_temp as $$
  select s.side, s.signature_hash from public.document_signatures s
  where s.document_id = p_document and app.is_staff(s.company_id)
    and not exists (select 1 from public.signature_timestamps t where t.signature_id = s.id)
$$;
revoke all on function public.signatures_to_stamp(uuid) from public, anon;
grant execute on function public.signatures_to_stamp(uuid) to authenticated;

/** Firma: uloží razítko k podpisu svého dokladu. */
create or replace function public.attach_signature_timestamp(p_document uuid, p_side text, p_tsa text, p_token text, p_gen_time timestamptz)
returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare sid uuid;
begin
  select s.id into sid from public.document_signatures s
  where s.document_id = p_document and s.side = p_side and app.is_staff(s.company_id);
  if sid is null then raise exception 'podpis nenalezen' using errcode = 'P0002'; end if;
  return app.attach_timestamp(sid, p_tsa, p_token, p_gen_time);
end $$;
revoke all on function public.attach_signature_timestamp(uuid, text, text, text, timestamptz) from public, anon;
grant execute on function public.attach_signature_timestamp(uuid, text, text, text, timestamptz) to authenticated;

/** Zákazník (odkaz k podpisu): razítko ke svému podpisu, nejdéle hodinu po podpisu. */
create or replace function public.attach_signature_timestamp_by_token(p_token text, p_tsa text, p_stamp text, p_gen_time timestamptz)
returns boolean
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  r app.sign_requests%rowtype;
  sid uuid;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{48}$' then raise exception 'odkaz neplatí' using errcode = '22023'; end if;
  select * into r from app.sign_requests where token_hash = encode(digest(p_token, 'sha256'), 'hex');
  if not found or r.used_at is null or r.used_at < now() - interval '1 hour' then raise exception 'odkaz neplatí' using errcode = '22023'; end if;
  select s.id into sid from public.document_signatures s where s.document_id = r.document_id and s.side = 'customer';
  if sid is null then raise exception 'podpis nenalezen' using errcode = 'P0002'; end if;
  return app.attach_timestamp(sid, p_tsa, p_stamp, p_gen_time);
end $$;
revoke all on function public.attach_signature_timestamp_by_token(text, text, text, timestamptz) from public;
grant execute on function public.attach_signature_timestamp_by_token(text, text, text, timestamptz) to anon, authenticated;

/** Podpisy dokladu s kontrolou otisku – navíc otisk podpisu a časové razítko. */
drop function if exists public.document_signatures_of(uuid);
create function public.document_signatures_of(p_document uuid)
returns table (side text, signer_name text, place text, image text, signed_at timestamptz, doc_hash text, valid boolean,
               signature_hash text, tsa text, ts_time timestamptz)
language sql stable security invoker set search_path = public, pg_temp as $$
  select s.side, s.signer_name, s.place, s.image, s.signed_at, s.doc_hash, s.doc_hash = app.document_hash(d),
         s.signature_hash, t.tsa, t.gen_time
  from public.document_signatures s join public.documents d on d.id = s.document_id
  left join public.signature_timestamps t on t.signature_id = s.id
  where s.document_id = p_document
$$;
grant execute on function public.document_signatures_of(uuid) to authenticated;

/** Veřejně: listina podle odkazu – podpisy i s otiskem a časovým razítkem. */
create or replace function public.get_sign_request(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  r app.sign_requests%rowtype;
  d public.documents%rowtype;
  st text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{48}$' then return jsonb_build_object('state', 'invalid'); end if;
  select * into r from app.sign_requests where token_hash = encode(digest(p_token, 'sha256'), 'hex');
  if not found or r.canceled_at is not null then return jsonb_build_object('state', 'invalid'); end if;
  select * into d from public.documents where id = r.document_id;
  if d.status = 'canceled' then return jsonb_build_object('state', 'invalid'); end if;
  st := case when r.used_at is not null then 'signed' when r.expires_at < now() then 'expired' else 'open' end;
  if st = 'expired' then return jsonb_build_object('state', 'expired', 'supplier', d.snapshot #>> '{supplier,name}'); end if;
  if st = 'open' and r.opened_at is null then update app.sign_requests set opened_at = now() where token_hash = r.token_hash; end if;
  return jsonb_build_object(
    'state', st,
    'document', jsonb_build_object('type', d.type, 'number', d.number, 'issue_date', d.issue_date, 'taxable_date', d.taxable_date,
                                   'due_date', d.due_date, 'valid_until', d.valid_until, 'snapshot', d.snapshot),
    'theme', (select invoice_theme from public.companies where id = d.company_id),
    'expires_at', r.expires_at,
    'signatures', coalesce((select jsonb_agg(jsonb_build_object('side', s.side, 'signer_name', s.signer_name, 'place', s.place, 'image', s.image,
                       'signed_at', s.signed_at, 'doc_hash', s.doc_hash, 'valid', s.doc_hash = app.document_hash(d),
                       'signature_hash', s.signature_hash, 'tsa', t.tsa, 'ts_time', t.gen_time))
                     from public.document_signatures s left join public.signature_timestamps t on t.signature_id = s.id
                     where s.document_id = d.id), '[]'::jsonb)
  );
end $$;
revoke all on function public.get_sign_request(text) from public;
grant execute on function public.get_sign_request(text) to anon, authenticated;
