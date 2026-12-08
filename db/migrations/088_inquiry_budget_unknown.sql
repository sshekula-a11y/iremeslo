-- Poptávka: u orientační ceny volba „Nevím“ (budget_kind = 'none') – cenu navrhnou řemeslníci v nabídce.
-- Uloží se bez rozpočtu (budget_kind/min/max = null, což omezení tabulky už dovoluje). Bez budget_kind se dál
-- vyžaduje rozpětí (výchozí 'range'), takže starší formulář bez volby neprojde bez ceny.
do $mig$
declare
  d text := pg_get_functiondef('public.submit_inquiry(jsonb)'::regprocedure);
  n text;
begin
  n := replace(d, $a$if v_bkind = 'fixed' then v_bmin := coalesce(v_bmin, v_bmax); v_bmax := v_bmin; end if;$a$,
                  $a$if v_bkind = 'none' then v_bmin := null; v_bmax := null;
  elsif v_bkind = 'fixed' then v_bmin := coalesce(v_bmin, v_bmax); v_bmax := v_bmin; end if;$a$);
  n := replace(n, $a$if v_bkind not in ('range', 'fixed') or v_bmin is null or v_bmax is null then$a$,
                  $a$if v_bkind = 'none' then null;
  elsif v_bkind not in ('range', 'fixed') or v_bmin is null or v_bmax is null then$a$);
  n := replace(n, $a$v_bkind, round(v_bmin), round(v_bmax)$a$, $a$nullif(v_bkind, 'none'), round(v_bmin), round(v_bmax)$a$);
  if n = d or n !~ $a$v_bkind = 'none' then v_bmin := null$a$ or n !~ $a$v_bkind = 'none' then null;$a$ or n !~ $a$nullif\(v_bkind, 'none'\)$a$ then
    raise exception 'submit_inquiry: nepodařilo se doplnit volbu „Nevím“ (změnilo se tělo funkce?)';
  end if;
  execute n;
end $mig$;
