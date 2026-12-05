-- iŘemeslo – katalog podle technického zadání majitele (příklad hierarchie):
--   1 Auto-moto a doprava vozidel → 2 Autoservisy → 3 Pneuservisy / Autoelektrikáři / Automatické převodovky
--   → 4 Oprava DSG / Repase převodovek / Diagnostika převodovek (konkrétní služby).
-- Přesun mění jen nadřazenou kategorii: cesty, úrovně a typy přepočítá trigger categories_tree
-- a staré adresy se samy zapíšou do category_redirects (301). ID kategorií zůstávají – specializace firem
-- i poptávky se nemění.

do $$
declare
  servis uuid := (select id from public.categories where path = 'auto-moto/autoservisy');
  prev uuid;
begin
  if servis is null then return; end if;  -- čistá databáze bez katalogu
  update public.categories set parent_id = servis, sort_order = 40 where path = 'auto-moto/pneuservisy';
  update public.categories set parent_id = servis, sort_order = 50 where path = 'auto-moto/autoelektrikari';
  update public.categories set parent_id = servis, sort_order = 60 where path = 'auto-moto/automaticke-prevodovky';
  prev := (select id from public.categories where path = 'auto-moto/autoservisy/automaticke-prevodovky');

  -- Formulář = pole předků + vlastní: značku, model, kilometry, pojízdnost a odtah už dává Autoservis.
  delete from public.category_form_fields
  where category_id = prev and key in ('znacka', 'model_rok', 'najeto_km', 'pojizdne', 'odtah');

  insert into public.categories (parent_id, name, slug, description, sort_order) values
    (prev, 'Repase převodovek', 'repase-prevodovek', 'Generální oprava (repase) automatické převodovky – CVT, klasické automaty; DSG viz Oprava a repase převodovky DSG.', 50),
    (prev, 'Diagnostika převodovek', 'diagnostika-prevodovek', 'Samostatná diagnostika automatické převodovky – chybové kódy, zkušební jízda, kontrola oleje a mechatroniky.', 60)
  on conflict do nothing;
  insert into public.category_synonyms (category_id, synonym)
  select c.id, s from public.categories c, unnest(case c.slug
      when 'repase-prevodovek' then array['repase automatu', 'repase CVT', 'generálka převodovky', 'renovace převodovky']
      else array['chybová hláška převodovky', 'kontrola převodovky', 'test mechatroniky'] end) s
  where c.parent_id = prev and c.slug in ('repase-prevodovek', 'diagnostika-prevodovek')
  on conflict do nothing;
end $$;

-- Čištění fasády: zadání uvádí i výšku objektu (lešení / plošina).
insert into public.category_form_fields (category_id, key, label, type, placeholder, required, sort_order, validation)
select id, 'vyska_m', 'Výška objektu (m)', 'number', 'např. 12', false, 35, '{"min":1,"max":300}'::jsonb
from public.categories where path = 'cisteni-uklid/cisteni-fasad'
on conflict do nothing;

-- Pořadí polí formuláře: podle sort_order napříč celou větví (zděděná i vlastní pole), ne „nejdřív předci“ –
-- typ převodovky (25) tak patří hned za model (20), jak ukazuje zadání. Pole stejného klíče dál přebíjí bližší kategorie.
create or replace function public.category_form(p_category uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(x.f order by x.sort_order, x.depth desc, x.label), '[]'::jsonb) from (
    select distinct on (f.key) f.key, f.sort_order, f.label, a.depth,
           jsonb_build_object('key', f.key, 'label', f.label, 'type', f.type, 'placeholder', f.placeholder, 'help', f.help,
             'required', f.required, 'options', f.options, 'validation', f.validation, 'show_if', f.show_if, 'repeatable', f.repeatable) as f
    from app.category_ancestors(p_category) a
    join public.category_form_fields f on f.category_id = a.id and f.is_active
    where app.category_visible(p_category)
    order by f.key, a.depth
  ) x
$$;
revoke all on function public.category_form(uuid) from public;
grant execute on function public.category_form(uuid) to anon, authenticated;
