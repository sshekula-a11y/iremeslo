-- 086: přehled cenových nabídek firmy (stránka Cenové nabídky): stav odeslání, otevření a rozhodnutí zákazníka.
create or replace function public.my_quotes(p_company uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.is_staff(p_company) then raise exception 'nemáte oprávnění' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x order by x ->> 'created_at' desc) from (
    select jsonb_build_object(
      'id', d.id, 'number', d.number, 'status', d.status, 'issue_date', d.issue_date, 'total_due', d.total_due, 'created_at', d.created_at,
      'customer', d.snapshot #>> '{customer,name}', 'job_id', d.job_id, 'job_title', j.title,
      'sent_at', l.created_at, 'sent_to', l.sent_to,
      'opened_at', (select min(o.opened_at) from app.quote_links o where o.document_id = d.id),
      'superseded', l.superseded_by is not null,
      'expired', l.expires_at < now(),
      'decision', q.decision, 'decided_at', q.decided_at) as x
    from public.documents d
    left join public.jobs j on j.id = d.job_id
    left join lateral (select * from app.quote_links ll where ll.document_id = d.id and ll.reminder_of is null order by ll.created_at desc limit 1) l on true
    left join app.quote_decisions q on q.document_id = d.id
    where d.company_id = p_company and d.type = 'quote' and d.number is not null
    order by d.created_at desc limit 500) s), '[]'::jsonb);
end $$;
revoke all on function public.my_quotes(uuid) from public, anon;
grant execute on function public.my_quotes(uuid) to authenticated;
