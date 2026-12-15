-- Pilotní provoz: zkušební období 3 měsíce zdarma místo 30 dní (rozhodnutí majitele 15. 12. 2026).
-- 1) nové firmy: app.trial_days() = počet dní do stejného dne za 3 měsíce (proto stable, ne immutable),
-- 2) stávající firmy bez zaplacené objednávky: období nejméně do 3 měsíců od registrace (nikdy se nezkracuje),
-- 3) nárok IČO na zkušební období (app.trial_claims) stejně, ať druhá registrace IČO nedostane méně,
-- 4) název veřejného tarifu.
-- (V produkci se nejdřív krátce použilo 6 měsíců a hned opravilo na 3 – výsledek je stejný jako tento soubor.)

create or replace function app.trial_days() returns int language sql stable set search_path = public, pg_temp as $$
  select ((current_date + interval '3 months')::date - current_date)
$$;
revoke all on function app.trial_days() from public;

update app.trial_claims t
set trial_end = greatest(t.trial_end, (t.claimed_at + interval '3 months')::date);

update public.subscriptions s
set period_end = greatest(s.period_end, (c.created_at + interval '3 months')::date)
from public.companies c
where c.id = s.company_id
  and s.status in ('trialing', 'active')
  and s.period_end is not null
  and not exists (select 1 from app.billing_orders o where o.company_id = s.company_id and o.status = 'paid');

update public.plans set name = 'Zkušební 3 měsíce' where id = 'zkusebni';
