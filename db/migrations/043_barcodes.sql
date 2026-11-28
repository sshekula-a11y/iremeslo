-- iŘemeslo – čtečka čárových kódů ve skladu.
-- Kód (EAN/GTIN) se hledá nejdřív ve vlastním skladu firmy, pak ve sdílených názvech výrobků: když některá firma
-- zadá položku s platným EAN, uloží se jen EAN → název a jednotka (bez firmy, ceny a množství), aby výrobek příště
-- poznala i jiná firma. Až nakonec web hledá ve veřejných databázích (Open Food/Products Facts).

create index if not exists stock_items_code_idx on public.stock_items (company_id, code) where code is not null;

/** Platný GTIN (EAN-8, UPC-A, EAN-13, GTIN-14) včetně kontrolní číslice. */
create or replace function app.gtin_ok(p text) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(p ~ '^(\d{8}|\d{12}|\d{13}|\d{14})$' and (
    (select sum(substr(p, length(p) - i, 1)::int * case when i % 2 = 1 then 3 else 1 end) from generate_series(1, length(p) - 1) i)
    + substr(p, length(p), 1)::int) % 10 = 0, false)
$$;

create table if not exists app.barcode_names (
  gtin text primary key check (app.gtin_ok(gtin)),
  name text not null check (length(btrim(name)) between 1 and 160),
  unit text not null default 'ks',
  uses int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table app.barcode_names enable row level security;

create or replace function app.share_barcode_name() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.code is not null and app.gtin_ok(new.code) and (tg_op = 'INSERT' or old.code is distinct from new.code) then
    insert into app.barcode_names (gtin, name, unit) values (new.code, left(btrim(new.name), 160), new.unit)
    on conflict (gtin) do update set uses = app.barcode_names.uses + 1, updated_at = now();
  end if;
  return new;
end $$;
revoke all on function app.share_barcode_name() from public, anon, authenticated;
drop trigger if exists stock_items_share_barcode on public.stock_items;
create trigger stock_items_share_barcode after insert or update of code on public.stock_items
  for each row execute function app.share_barcode_name();

/** Co je pod kódem: vlastní položka skladu, jinak návrh názvu ze sdílených výrobků. */
create or replace function public.barcode_lookup(p_company uuid, p_code text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  c text := regexp_replace(btrim(coalesce(p_code, '')), '\s+', '', 'g');
  it jsonb;
  sug jsonb;
begin
  if not app.is_staff(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  if c = '' or length(c) > 40 then raise exception 'neplatný kód' using errcode = '22023'; end if;
  select to_jsonb(s) - 'company_id' - 'created_at' - 'updated_at' into it
  from public.stock_items s where s.company_id = p_company and s.code = c order by s.created_at limit 1;
  if it is not null then return jsonb_build_object('code', c, 'item', it); end if;
  if app.gtin_ok(c) then
    select jsonb_build_object('name', b.name, 'unit', b.unit, 'source', 'iremeslo') into sug from app.barcode_names b where b.gtin = c;
  end if;
  return jsonb_build_object('code', c, 'gtin', app.gtin_ok(c), 'suggestion', sug);
end $$;
revoke all on function public.barcode_lookup(uuid, text) from public, anon;
grant execute on function public.barcode_lookup(uuid, text) to authenticated;
