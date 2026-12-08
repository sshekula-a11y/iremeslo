-- Hledání služby: víceslovný dotaz, který obsahuje celý název nebo synonymum služby, ji najde
-- („nový plot“ dřív nabízel „Výsadba stromů a zeleně“ podle podobnosti se „živý plot“ místo „Ploty, brány a oplocení“).
create or replace function public.search_categories(q text, lim int default 10)
returns table (id uuid, name text, path text, breadcrumb text, level int, type text, score real, matched text)
language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
declare
  nq text := btrim(app.norm(q));
begin
  if length(nq) < 2 then return; end if;
  lim := least(greatest(coalesce(lim, 10), 1), 50);
  return query
  with terms as (
    select c.id, app.norm(c.name) as t, null::text as via, 1.0::real as w from public.categories c where c.is_active
    union all
    select s.category_id, app.norm(s.synonym), s.synonym, 0.97::real from public.category_synonyms s
    union all
    select k.category_id, app.norm(k.keyword), k.keyword, 0.9::real from public.category_keywords k
  ), scored as (
    select t.id, t.via,
           t.w * greatest(
             case when t.t = nq then 1.0
                  when t.t like nq || '%' then 0.95
                  when t.t like '% ' || nq || '%' or t.t like '%(' || nq || '%' then 0.9
                  when position(nq in t.t) > 0 then 0.8
                  -- celý název/synonymum je slovem dotazu („nový plot“ → synonymum „plot“); obecná klíčová slova ne
                  when t.w >= 0.97 and length(t.t) >= 3
                       and ' ' || regexp_replace(nq, '[^a-z0-9]+', ' ', 'g') || ' '
                           like '% ' || regexp_replace(t.t, '[^a-z0-9]+', ' ', 'g') || ' %'
                    then 0.8 + least(length(t.t), 20) * 0.005
                  else 0 end,
             extensions.word_similarity(nq, t.t) * 0.85,
             extensions.similarity(nq, t.t) * 0.85)::real as s
    from terms t
  ), best as (
    select distinct on (sc.id) sc.id, sc.s, sc.via from scored sc where sc.s >= 0.38 order by sc.id, sc.s desc
  )
  select c.id, c.name::text, c.path, app.category_breadcrumb(c.id), c.level, c.type::text,
         (b.s + least(c.level, 4) * 0.01)::real, b.via
  from best b join public.categories c on c.id = b.id
  where app.category_visible(c.id)
  order by b.s + least(c.level, 4) * 0.01 desc, c.level desc, c.name
  limit lim;
end $$;
revoke all on function public.search_categories(text, int) from public;
grant execute on function public.search_categories(text, int) to anon, authenticated;
