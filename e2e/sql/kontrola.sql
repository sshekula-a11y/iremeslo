-- Celkový test, po fázi „testy“ a před úklidem: e-maily, které běh vyvolal, a jestli je Resend přijal (HTTP 200).
-- Očekává se: overeni (ověření účtu), firma_pridana (přidat firmu bez registrace), poptavka (potvrzení poptávky), quote (nabídka e-mailem), quote_decision (přijetí nabídky – firmě i zákazníkovi), sign_done, svj_defect,
-- svj_reporter, svj_invitation (pozvánka do výboru SVJ), job_message (zpráva u zakázky – pracovníkovi a vedoucímu), quote_question (dotaz k nabídce) – všechny 200.
-- Místo {{run}} dosaďte hodnotu z e2e/out/stav.json. Odpověď Resendu se v databázi drží jen pár hodin.
select l.kind, l.created_at, l.error, r.status_code, (r.status_code = 200 and l.error is null) as ok
from app.email_log l left join net._http_response r on r.id = l.request_id
where l.to_email like '%e2e%' || '{{run}}' || '%'
order by l.created_at;

-- adresář: zkušební firmu test skryl (hidden_at vyplněné)
select ico, hidden_at is not null as skryta from public.firm_directory where ico = '00000019';
