-- Hledání v registru firem: podmínka „okres NEBO kraj“ (a hranice spojené přes CTE) bránila použití indexu
-- (okres, nace); dotaz na velký okres (Plzeň, stěhování) trval přes 3 s = limit pro anonymní návštěvníky,
-- takže se výsledky na /hledat nezobrazily. Okres/kraj i předpony NACE se teď spočítají předem do proměnných
-- a dotaz jde přes index rozsahem kódů okresů (okres CZ0323…CZ0323, kraj CZ032…CZ032Z).
create or replace function public.search_registry(p_category uuid, p_obec text default null, p_okres text default null,
                                                  p_region text default null, p_limit int default 20)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_prefix text;
  v_lo text;
  v_hi text;
  v_likes text[];
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 50);
  r jsonb;
begin
  v_prefix := case p_region
    when 'praha' then 'CZ01' when 'stredocesky' then 'CZ02' when 'jihocesky' then 'CZ031' when 'plzensky' then 'CZ032'
    when 'karlovarsky' then 'CZ041' when 'ustecky' then 'CZ042' when 'liberecky' then 'CZ051' when 'kralovehradecky' then 'CZ052'
    when 'pardubicky' then 'CZ053' when 'vysocina' then 'CZ063' when 'jihomoravsky' then 'CZ064' when 'olomoucky' then 'CZ071'
    when 'zlinsky' then 'CZ072' when 'moravskoslezsky' then 'CZ080' end;
  v_lo := coalesce(p_okres, v_prefix);
  v_hi := coalesce(p_okres, v_prefix || 'Z');
  select array_agg(p || '%' order by i) into v_likes
  from (select n.prefixes from public.category_nace n join public.categories c
          on c.id = p_category and c.is_active and (c.path = n.path or c.path like n.path || '/%')
        order by length(n.path) desc limit 1) pre, unnest(pre.prefixes) with ordinality u(p, i);
  if v_lo is null or v_likes is null then
    return jsonb_build_object('total', 0, 'local', 0, 'items', '[]'::jsonb);
  end if;

  with hits as materialized (
    select f.ico, f.name, f.obec, f.nace, f.person, 'adresar' as src
    from public.firm_directory f
    where f.hidden_at is null and f.okres >= v_lo and f.okres <= v_hi and f.nace like any (v_likes)
    union all
    select f.ico, f.name, f.obec, f.nace, f.person, 'registr'
    from public.firm_registry f
    where f.hidden_at is null and f.okres >= v_lo and f.okres <= v_hi and f.nace like any (v_likes)
  )
  select jsonb_build_object(
    'total', (select count(*) from hits),
    'local', (select count(*) from hits where p_obec is not null and hits.obec = p_obec),
    'items', coalesce((
      select jsonb_agg(to_jsonb(h)) from (
        select hits.ico, hits.name, hits.obec, hits.nace, hits.person, hits.src from hits
        order by (p_obec is not null and hits.obec = p_obec) desc,
          (select min(i) from unnest(v_likes) with ordinality u(l, i) where hits.nace like l), hits.person, hits.name
        limit v_limit
      ) h), '[]'::jsonb))
  into r;
  return r;
end $$;
