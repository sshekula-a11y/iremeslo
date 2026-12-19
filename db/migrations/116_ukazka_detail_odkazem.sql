-- Detail ukázkové poptávky (is_demo) zůstane dostupný přímým odkazem, i když už je skutečných poptávek dost
-- a ukázky zmizely ze seznamů (015). Jinak by zákazník z odkazu ve správě poptávky dostal 404.
-- Stránka ukázku označí a vyhledávačům ji nenabízí (robots noindex). Seznamy (list_inquiries) beze změny.
create or replace function public.get_inquiry(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select app.inquiry_public(i) from app.inquiries i
  where i.id = p_id and i.status in ('open', 'closed')
$$;
