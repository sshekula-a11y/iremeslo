-- IR-05: veřejný katalog jen pro řemesla, stavebnictví a SVJ. Obory mimo ně se vypnou (is_active = false):
-- zmizí z /obory, navigace, sitemap a našeptávače poptávky. Data zůstávají (specializace firem, historie),
-- obor jde kdykoli znovu zapnout v administraci /ssh/katalog.
update public.categories c set is_active = false, updated_at = now()
where split_part(c.path, '/', 1) in (
  'it-software', 'reklama-marketing', 'obchod-dodavky', 'zdravotnictvi-pece', 'gastronomie',
  'cestovani-volny-cas', 'finance-pravo', 'textil-odevy', 'osobni-sluzby'
) and c.is_active;
