-- iŘemeslo – rozpoznání oboru z textu poptávky i se skloňováním (fasáda/fasádu, zelená/zelenou).
-- Slovo výrazu z katalogu se shoduje se slovem textu podle kmene (bez posledních 2 znaků, aspoň 4 znaky);
-- krátká slova (do 4 znaků, např. DSG, CVT) jen přesně. Výraz platí, když se najdou všechna jeho slova.

create or replace function public.classify_text(t text, lim int default 3) returns jsonb
language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
declare
  nt text := btrim(regexp_replace(app.norm(left(coalesce(t, ''), 4000)), '[^a-z0-9]+', ' ', 'g'));
  res jsonb;
begin
  if length(nt) < 3 then return '[]'::jsonb; end if;
  with tw as (
    select distinct w from regexp_split_to_table(nt, ' ') w where length(w) >= 2
  ), terms as (
    select c.id, btrim(regexp_replace(app.norm(c.name), '[^a-z0-9]+', ' ', 'g')) as term from public.categories c where c.is_active
    union all select s.category_id, btrim(regexp_replace(app.norm(s.synonym), '[^a-z0-9]+', ' ', 'g')) from public.category_synonyms s
    union all select k.category_id, btrim(regexp_replace(app.norm(k.keyword), '[^a-z0-9]+', ' ', 'g')) from public.category_keywords k
  ), hits as (
    select tm.id, max(length(tm.term)) as len, count(*) as n
    from terms tm
    where length(tm.term) >= 3
      and not exists (
        select 1 from regexp_split_to_table(tm.term, ' ') x
        where length(x) > 0 and not exists (
          select 1 from tw where case when length(x) <= 4 then tw.w = x
                                      else left(tw.w, greatest(4, length(x) - 2)) = left(x, greatest(4, length(x) - 2)) end))
    group by tm.id
  ), ranked as (
    select h.id, (h.len + 2 * least(c.level, 4) + (h.n - 1) * 3)::numeric as score, c.name, c.path
    from hits h join public.categories c on c.id = h.id
    where app.category_visible(c.id)
    order by 2 desc, c.level desc
    limit greatest(lim, 2)
  ), top as (
    select r.*, row_number() over (order by r.score desc) as rn, max(r.score) over () as best,
           coalesce((select r2.score from ranked r2 order by r2.score desc offset 1 limit 1), 0) as second
    from ranked r
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', top.id, 'name', top.name, 'path', top.path,
           'breadcrumb', app.category_breadcrumb(top.id), 'score', top.score,
           'confidence', round(least(1, case when top.rn = 1 then 0.35 + 0.65 * (top.best - top.second) / nullif(top.best, 0)
                                              else 0.35 * top.score / nullif(top.best, 0) end), 3))
         order by top.rn), '[]'::jsonb)
  into res from top where top.rn <= lim;
  return res;
end $$;
revoke all on function public.classify_text(text, int) from public;
grant execute on function public.classify_text(text, int) to anon, authenticated;
