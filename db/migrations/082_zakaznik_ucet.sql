-- iŘemeslo – číslo účtu zákazníka (soukromá osoba i firma). Český účet [předčíslí-]číslo/kód banky nebo IBAN;
-- tvar a kontrolní číslice hlídá aplikace, databáze jen délku.
alter table public.clients add column if not exists bank_account text;
alter table public.clients drop constraint if exists clients_bank_account_len;
alter table public.clients add constraint clients_bank_account_len check (bank_account is null or length(bank_account) between 4 and 40);
