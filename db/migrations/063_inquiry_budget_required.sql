-- iŘemeslo – orientační rozpočet je u nové poptávky povinný vždy (po nasazení webu s polem rozpočtu).
-- Ruší přechodnou výjimku z migrace 062 pro starší verzi webu, která rozpočet neposílala.
create or replace function app.inquiry_budget_legacy_ok(p jsonb) returns boolean
language sql immutable set search_path = public, pg_temp as $$ select false $$;
revoke all on function app.inquiry_budget_legacy_ok(jsonb) from public, anon, authenticated;
