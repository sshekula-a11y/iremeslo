-- iŘemeslo – výchozí naplnění katalogu oborů (vygenerováno: python3 db/catalog/katalog.py; neupravovat ručně).
-- Přidá jen chybějící položky (podle cesty); nic nepřepisuje, takže úpravy z administrace zůstanou.

do $$
declare
  v_parent uuid;
  v_id uuid;
begin
  v_parent := null;
  select id into v_id from public.categories where path = 'auto-moto';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Auto-moto a doprava vozidel', 'auto-moto', 'Servis, opravy a péče o osobní, užitková i nákladní vozidla a motocykly: autoservisy a diagnostika, opravy motorů a automatických převodovek, karosářské a lakýrnické práce, pneuservisy, detailing, autoskla, STK, odtahy i náhradní díly. Zadejte poptávku a nabídky pošlou specializované dílny z vašeho kraje.', 10, false, 'car', 'Auto-moto a doprava vozidel – poptávky a ověření dodavatelé', 'Servis, opravy a péče o osobní, užitková i nákladní vozidla a motocykly: autoservisy a diagnostika, opravy motorů a automatických převodovek,…', 'auto') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'auto') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'automobil') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'servis auta') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'vůz') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/automobilovy-prumysl';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Automobilový průmysl a výroba vozidel', 'automobilovy-prumysl', null, 10, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/autoservisy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Autoservisy a automechanici', 'autoservisy', null, 20, true, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'automechanik') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'autoopravna') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava auta') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'servis vozidel') on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'znacka', 'Značka vozidla', 'text', 'např. Škoda', null, true, 10, '[]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'model_rok', 'Model a rok výroby', 'text', 'např. Octavia III, 2017', null, true, 20, '[]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'najeto_km', 'Najeté kilometry', 'number', null, null, false, 30, '[]'::jsonb, '{"min": 0, "max": 3000000}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'pojizdne', 'Je vozidlo pojízdné?', 'select', null, null, true, 40, '["Ano", "Ne"]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'odtah', 'Potřebujete zajistit odtah?', 'select', null, null, true, 50, '["Ano", "Ne"]'::jsonb, '{}'::jsonb, '{"key": "pojizdne", "equals": ["Ne"]}'::jsonb, false) on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto/autoservisy');
  select id into v_id from public.categories where path = 'auto-moto/autoservisy/pravidelny-servis';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Pravidelný servis a údržba', 'pravidelny-servis', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'servisní prohlídka') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výměna oleje') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto/autoservisy');
  select id into v_id from public.categories where path = 'auto-moto/autoservisy/brzdy-podvozek';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Brzdy a podvozek', 'brzdy-podvozek', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'brzdové destičky') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'tlumiče') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výměna brzd') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto/autoservisy');
  select id into v_id from public.categories where path = 'auto-moto/autoservisy/klimatizace-vozidel';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Klimatizace vozidel', 'klimatizace-vozidel', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'autoklimatizace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'plnění klimatizace auta') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/karosarske-prace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Autoklempíři a karosářské práce', 'karosarske-prace', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'autoklempíř') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'karosář') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava karoserie') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'promáčklina') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/autolakovny';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Autolakýrníci a lakovny', 'autolakovny', null, 40, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'autolakýrník') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'lakovna') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'lakování auta') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/autodetailing';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Autodetailing a renovace vozidel', 'autodetailing', null, 50, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'detailing') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'keramická ochrana laku') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'leštění laku') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/automycky';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Automyčky a ruční mytí', 'automycky', null, 60, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'myčka') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'ruční mytí auta') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/cisteni-interieru-vozidel';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Čištění interiérů vozidel a tepování', 'cisteni-interieru-vozidel', null, 70, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'tepování auta') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čištění sedaček auta') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/pneuservisy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Pneuservisy a geometrie', 'pneuservisy', null, 80, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'geometrie kol') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pneuservis') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'přezutí') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výměna pneumatik') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/diagnostika-vozidel';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Diagnostika vozidel', 'diagnostika-vozidel', null, 90, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'check engine') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'chybová hláška auta') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'diagnostika auta') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/opravy-motoru-prevodovek';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Opravy motorů a převodovek', 'opravy-motoru-prevodovek', null, 100, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'generálka motoru') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava motoru') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'rozvody') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'spojka') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/automaticke-prevodovky';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Opravy automatických převodovek (DSG, CVT, PowerShift aj.)', 'automaticke-prevodovky', null, 110, true, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'automat') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'automatická převodovka') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava automatu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'převodovka automat') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'CVT') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'DSG') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'PowerShift') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'S tronic') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'mechatronika') on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'znacka', 'Značka vozidla', 'text', 'např. Škoda', null, true, 10, '[]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'model_rok', 'Model a rok výroby', 'text', 'např. Octavia III, 2017', null, true, 20, '[]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'najeto_km', 'Najeté kilometry', 'number', null, null, false, 30, '[]'::jsonb, '{"min": 0, "max": 3000000}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'pojizdne', 'Je vozidlo pojízdné?', 'select', null, null, true, 40, '["Ano", "Ne"]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'odtah', 'Potřebujete zajistit odtah?', 'select', null, null, true, 50, '["Ano", "Ne"]'::jsonb, '{}'::jsonb, '{"key": "pojizdne", "equals": ["Ne"]}'::jsonb, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'typ_prevodovky', 'Typ převodovky', 'select', null, null, true, 25, '["DSG / S tronic", "CVT", "PowerShift", "Klasický automat (měnič)", "Nevím"]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'pocet_stupnu', 'Počet stupňů', 'select', null, null, false, 26, '["6", "7", "8", "jiný / nevím"]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'projevy', 'Projevy závady', 'multiselect', null, null, false, 27, '["Cukání při rozjezdu", "Prokluzování", "Nouzový režim", "Hluk", "Únik oleje", "Chybová hláška"]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'protokol', 'Diagnostický protokol nebo fotka chybové hlášky', 'file', null, 'Nepovinné – nahrajte ho mezi fotky poptávky.', false, 60, '[]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto/automaticke-prevodovky');
  select id into v_id from public.categories where path = 'auto-moto/automaticke-prevodovky/oprava-dsg';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Oprava a repase převodovky DSG', 'oprava-dsg', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'DSG') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'mechatronika DSG') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava DSG') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'repase DSG') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'spojka DSG') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'DQ200') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'DQ250') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'DQ381') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'DSG6') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'DSG7') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto/automaticke-prevodovky');
  select id into v_id from public.categories where path = 'auto-moto/automaticke-prevodovky/oprava-cvt';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Oprava převodovky CVT', 'oprava-cvt', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'CVT') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'multitronic') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'variátor') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto/automaticke-prevodovky');
  select id into v_id from public.categories where path = 'auto-moto/automaticke-prevodovky/oprava-powershift';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Oprava převodovky PowerShift', 'oprava-powershift', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'Ford PowerShift') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'PowerShift') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto/automaticke-prevodovky');
  select id into v_id from public.categories where path = 'auto-moto/automaticke-prevodovky/vymena-oleje-automat';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Výměna oleje v automatické převodovce', 'vymena-oleje-automat', null, 40, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'olej DSG') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'proplach převodovky') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výměna oleje v automatu') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/autoelektrikari';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Autoelektrikáři a autoelektronika', 'autoelektrikari', null, 120, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'autoelektrika') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'autoelektrikář') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'elektrika auta') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/autoskla';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Autoskla a opravy čelních skel', 'autoskla', null, 130, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava kamínku') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výměna čelního skla') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čelní sklo') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/stk-emise';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'STK a měření emisí', 'stk-emise', null, 140, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'STK') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'emise') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'technická kontrola') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/prodej-automobilu';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Prodej automobilů a autobazary', 'prodej-automobilu', null, 150, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'autobazar') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'prodej auta') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výkup aut') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/pujcovny-vozidel';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Půjčovny vozidel', 'pujcovny-vozidel', null, 160, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pronájem auta') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'půjčovna aut') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'půjčovna dodávek') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/motoservisy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Motocykly a motoservisy', 'motoservisy', null, 170, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'motocykl') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'motoservis') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava motorky') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/nakladni-vozidla';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Nákladní vozidla a servisy', 'nakladni-vozidla', null, 180, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nákladní auto') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'servis kamionů') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'truck servis') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/odtahove-sluzby';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Odtahové služby a asistence', 'odtahove-sluzby', null, 190, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'asistence na cestě') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'odtah') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'odtahovka') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'auto-moto');
  select id into v_id from public.categories where path = 'auto-moto/nahradni-dily-auto';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Náhradní díly a příslušenství', 'nahradni-dily-auto', null, 200, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'autodíly') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'náhradní díly na auto') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'stavebnictvi';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Stavebnictví a rekonstrukce', 'stavebnictvi', 'Stavby a rekonstrukce od základů po střechu: stavební firmy a generální dodavatelé, novostavby, rekonstrukce bytů a domů, zednické a betonářské práce, demolice, zemní práce, fasády a zateplení, střechy, hydroizolace, ploty, dlažby, terasy i bazény. Popište stavbu a porovnejte nabídky ověřených firem.', 20, false, 'building', 'Stavebnictví a rekonstrukce – poptávky a ověření dodavatelé', 'Stavby a rekonstrukce od základů po střechu: stavební firmy a generální dodavatelé, novostavby, rekonstrukce bytů a domů, zednické a betonářské…', 'zednicke') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'rekonstrukce') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'stavba') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'stavební práce') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/stavebni-firmy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Stavební firmy a generální dodavatelé', 'stavebni-firmy', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'generální dodavatel') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'stavba na klíč') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'stavební firma') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/novostavby';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Novostavby rodinných a bytových domů', 'novostavby', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'novostavba') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'rodinný dům na klíč') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'stavba domu') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/rekonstrukce-bytu-domu';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Rekonstrukce bytů a domů', 'rekonstrukce-bytu-domu', null, 30, true, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'bytové jádro') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'přestavba') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'rekonstrukce bytu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'rekonstrukce domu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'rekonstrukce koupelny') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi/rekonstrukce-bytu-domu');
  select id into v_id from public.categories where path = 'stavebnictvi/rekonstrukce-bytu-domu/rekonstrukce-koupelny';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Rekonstrukce koupelny', 'rekonstrukce-koupelny', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'koupelna') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nová koupelna') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi/rekonstrukce-bytu-domu');
  select id into v_id from public.categories where path = 'stavebnictvi/rekonstrukce-bytu-domu/bytove-jadro';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Rekonstrukce bytového jádra', 'bytove-jadro', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'bytové jádro') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'umakart') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi/rekonstrukce-bytu-domu');
  select id into v_id from public.categories where path = 'stavebnictvi/rekonstrukce-bytu-domu/rekonstrukce-kuchyne';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Rekonstrukce kuchyně', 'rekonstrukce-kuchyne', null, 30, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/zednicke-prace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Hrubé stavby a zednické práce', 'zednicke-prace', null, 40, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'hrubá stavba') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'omítky') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'příčky') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zdění') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zedník') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/betonarske-prace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Betonářské a železobetonové konstrukce', 'betonarske-prace', null, 50, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'betonování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'betonář') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'železobeton') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/demolice';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Demolice a bourací práce', 'demolice', null, 60, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'bourací práce') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'bourání') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'demolice domu') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/zemni-prace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Zemní a výkopové práce', 'zemni-prace', null, 70, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'bagr') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'terénní úpravy') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výkopové práce') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výkopy') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/zaklady';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Základy a základové desky', 'zaklady', null, 80, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'základová deska') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'základy domu') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/fasady-zatepleni';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Fasády a zateplení budov', 'fasady-zatepleni', null, 90, true, null, null, null, 'fasady') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'ETICS') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'fasáda') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'fasádník') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zateplení') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zateplení domu') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/strechy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Střechy, pokrývači a klempíři', 'strechy', null, 100, true, null, null, null, 'strechy') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'klempíř') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nová střecha') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'okapy') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava střechy') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pokrývač') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'střecha') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi/strechy');
  select id into v_id from public.categories where path = 'stavebnictvi/strechy/pokryvacske-prace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Pokrývačské práce', 'pokryvacske-prace', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'krytina') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pokrývač') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'tašky') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi/strechy');
  select id into v_id from public.categories where path = 'stavebnictvi/strechy/klempirske-prace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Klempířské práce', 'klempirske-prace', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'klempíř') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'okapy') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oplechování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'svody') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi/strechy');
  select id into v_id from public.categories where path = 'stavebnictvi/strechy/ploche-strechy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Ploché střechy', 'ploche-strechy', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'fólie') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'hydroizolace střechy') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'plochá střecha') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/tesarske-konstrukce';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Tesařské konstrukce', 'tesarske-konstrukce', null, 110, false, null, null, null, 'tesarske') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dřevěná konstrukce') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'krov') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'tesař') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/kominy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Komíny a kominické práce', 'kominy', null, 120, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kominík') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'komín') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'revize komínu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vložkování komínu') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/hydroizolace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Hydroizolace a sanace vlhkosti', 'hydroizolace', null, 130, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'izolace spodní stavby') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'podřezání zdiva') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'sanace vlhkosti') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vlhké zdivo') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/ploty-brany';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Ploty, brány a oplocení', 'ploty-brany', null, 140, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'brána') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oplocení') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'plot') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'posuvná brána') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/zamkove-dlazby';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Zámkové dlažby a venkovní plochy', 'zamkove-dlazby', null, 150, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dlažba') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pokládka dlažby') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'příjezdová cesta') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zámková dlažba') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/asfaltovani';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Asfaltování a komunikace', 'asfaltovani', null, 160, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'asfalt') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'komunikace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'silnice') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/chodniky-parkoviste';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Chodníky a parkoviště', 'chodniky-parkoviste', null, 170, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'chodník') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'parkoviště') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'stavebnictvi');
  select id into v_id from public.categories where path = 'stavebnictvi/bazeny-pergoly-terasy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Bazény, pergoly a terasy', 'bazeny-pergoly-terasy', null, 180, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'bazén') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dřevěná terasa') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pergola') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'terasa') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zastřešení terasy') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'remeslne-prace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Řemeslné práce', 'remeslne-prace', 'Řemeslníci pro domácnosti i firmy: instalatéři, elektrikáři, plynaři, topenáři, zámečníci, svářeči, truhláři, tesaři, podlaháři, obkladači, malíři a natěrači, sádrokartonáři, sklenáři, čalouníci i hodinoví manželé na drobné opravy. Poptávku pošleme řemeslníkům s ověřeným IČO z vašeho okolí.', 30, false, 'hammer', 'Řemeslné práce – poptávky a ověření dodavatelé', 'Řemeslníci pro domácnosti i firmy: instalatéři, elektrikáři, plynaři, topenáři, zámečníci, svářeči, truhláři, tesaři, podlaháři, obkladači, malíři a…', 'jine') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'montáž') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'oprava') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'řemeslník') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/instalateri';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Instalatéři a voda', 'instalateri', null, 10, true, null, null, null, 'instalace') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'bojler') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'instalatér') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kapající kohoutek') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'ucpaný odpad') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vodoinstalace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výměna baterie') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/elektrikari';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Elektrikáři', 'elektrikari', null, 20, true, null, null, null, 'elektro') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'elektrika') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'elektrikář') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'elektroinstalace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'jistič') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'světla') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zásuvka') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/plynari';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Plynaři', 'plynari', null, 30, false, null, null, null, 'instalace') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'plynař') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'plynoinstalace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'plynový kotel') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'revize plynu') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/topenari';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Topenáři', 'topenari', null, 40, false, null, null, null, 'instalace') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kotel') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'podlahové topení') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'radiátory') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'topenář') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'topení') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/zamecnici';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Zámečníci', 'zamecnici', null, 50, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'otevření dveří') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výměna zámku') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zabouchnuté dveře') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zámečník') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/svareci';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Svářeči', 'svareci', null, 60, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'svaření') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'svařování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'svářeč') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/truhlari';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Truhláři', 'truhlari', null, 70, false, null, null, null, 'tesarske') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kuchyňská linka') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nábytek na míru') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'truhlář') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/tesari';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Tesaři', 'tesari', null, 80, false, null, null, null, 'tesarske') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'krov') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pergola') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'tesař') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/podlahari';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Podlaháři', 'podlahari', null, 90, false, null, null, null, 'podlahy') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'broušení parket') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'lino') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'plovoucí podlaha') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'podlahář') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vinyl') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/obkladaci';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Obkladači', 'obkladaci', null, 100, false, null, null, null, 'obklady') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dlažba v koupelně') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'obkladač') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'obklady') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pokládka dlaždic') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/maliri-naterace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Malíři a natěrači', 'maliri-naterace', null, 110, true, null, null, null, 'malovani') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'malování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'malíř') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'natěrač') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nátěr') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vymalovat byt') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výmalba') on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'mistnosti', 'Místnosti (název a plocha stěn)', 'text', 'např. obývák 45 m²', 'Každou místnost zadejte zvlášť.', false, 10, '[]'::jsonb, '{}'::jsonb, null, true) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'stav', 'Stav stěn', 'select', null, null, false, 20, '["Dobrý", "Praskliny", "Plíseň", "Stará malba se odlupuje"]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace/maliri-naterace');
  select id into v_id from public.categories where path = 'remeslne-prace/maliri-naterace/malovani-interieru';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Malování interiérů', 'malovani-interieru', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'malování pokoje') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vymalování bytu') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace/maliri-naterace');
  select id into v_id from public.categories where path = 'remeslne-prace/maliri-naterace/naterace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Natěračské práce', 'naterace', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'natírání') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nátěr oken') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nátěr plotu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nátěr střechy') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace/maliri-naterace');
  select id into v_id from public.categories where path = 'remeslne-prace/maliri-naterace/sterky-tapetovani';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Dekorativní stěrky a tapetování', 'sterky-tapetovani', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'benátský štuk') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'stěrky') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'tapety') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/sadrokartonari';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Sádrokartonáři', 'sadrokartonari', null, 120, false, null, null, null, 'zednicke') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'SDK') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'podhled') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'příčka ze sádrokartonu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'sádrokarton') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/sklenari';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Sklenáři', 'sklenari', null, 130, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'sklenář') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'skleněné zábradlí') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výměna skla') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zasklení') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/calounici';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Čalouníci', 'calounici', null, 140, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'přečalounění') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čalouník') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čalounění sedačky') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/montazni-prace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Montážní a servisní práce', 'montazni-prace', null, 150, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'montáž') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'montáž nábytku') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'servis') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/hodinovy-manzel';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Hodinoví manželé', 'hodinovy-manzel', null, 160, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'drobné opravy') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'hodinový manžel') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'údržbář') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'remeslne-prace');
  select id into v_id from public.categories where path = 'remeslne-prace/opravy-domacnosti';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Opravy domácností', 'opravy-domacnosti', null, 170, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'drobné opravy') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'opravy v domácnosti') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'cisteni-uklid';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Čištění, úklid a údržba', 'cisteni-uklid', 'Úklid domácností, kanceláří a bytových domů, průmyslový úklid, mytí oken, čištění koberců, fasád, střech, dlažeb a fotovoltaiky, tlakové čištění, odstraňování graffiti, deratizace, výškové práce i správa a údržba objektů. Jednorázově i pravidelně – zadejte rozsah a firmy vám pošlou cenu.', 40, false, 'sparkles', 'Čištění, úklid a údržba – poptávky a ověření dodavatelé', 'Úklid domácností, kanceláří a bytových domů, průmyslový úklid, mytí oken, čištění koberců, fasád, střech, dlažeb a fotovoltaiky, tlakové čištění,…', 'uklid') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'mytí') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'uklízečka') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'úklid') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'čištění') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/uklid-domacnosti';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Úklid domácností a bytů', 'uklid-domacnosti', null, 10, true, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'generální úklid') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pravidelný úklid') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'uklízečka') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'úklid bytu') on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'plocha_m2', 'Plocha k úklidu (m²)', 'number', null, null, true, 10, '[]'::jsonb, '{"min": 1, "max": 100000}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'frekvence', 'Jak často', 'select', null, null, true, 20, '["Jednorázově", "Týdně", "Každé 2 týdny", "Měsíčně", "Denně"]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid/uklid-domacnosti');
  select id into v_id from public.categories where path = 'cisteni-uklid/uklid-domacnosti/uklid-po-stavbe';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Úklid po stavbě a rekonstrukci', 'uklid-po-stavbe', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'postavební úklid') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'úklid po malování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'úklid po rekonstrukci') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid/uklid-domacnosti');
  select id into v_id from public.categories where path = 'cisteni-uklid/uklid-domacnosti/uklid-po-stehovani';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Úklid po stěhování', 'uklid-po-stehovani', null, 20, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/uklid-kancelari';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Úklid kanceláří a komerčních prostor', 'uklid-kancelari', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'úklid firmy') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'úklid kanceláře') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'úklid obchodu') on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'plocha_m2', 'Plocha k úklidu (m²)', 'number', null, null, true, 10, '[]'::jsonb, '{"min": 1, "max": 100000}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'frekvence', 'Jak často', 'select', null, null, true, 20, '["Jednorázově", "Týdně", "Každé 2 týdny", "Měsíčně", "Denně"]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/uklid-bytovych-domu';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Úklid bytových domů a SVJ', 'uklid-bytovych-domu', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'úklid SVJ') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'úklid schodiště') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'úklid společných prostor') on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'plocha_m2', 'Plocha k úklidu (m²)', 'number', null, null, true, 10, '[]'::jsonb, '{"min": 1, "max": 100000}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'frekvence', 'Jak často', 'select', null, null, true, 20, '["Jednorázově", "Týdně", "Každé 2 týdny", "Měsíčně", "Denně"]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/prumyslovy-uklid';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Průmyslový úklid', 'prumyslovy-uklid', null, 40, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'úklid hal') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'úklid výroby') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/cisteni-fasad';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Čištění a mytí fasád', 'cisteni-fasad', null, 50, true, null, null, null, 'cisteni') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'mytí fasády') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nátěr fasády proti řasám') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zelená fasáda') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čištění fasády') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'řasa na fasádě') on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'typ_objektu', 'Typ objektu', 'select', null, null, true, 10, '["Rodinný dům", "Bytový dům", "Komerční objekt", "Průmyslová hala", "Jiný"]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'plocha_m2', 'Plocha fasády (m²)', 'number', null, null, true, 20, '[]'::jsonb, '{"min": 1, "max": 200000}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'podlazi', 'Počet podlaží', 'number', null, null, false, 30, '[]'::jsonb, '{"min": 1, "max": 60}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'povrch', 'Povrch fasády', 'select', null, null, false, 40, '["Omítka", "Zateplení (ETICS)", "Obklad / cihla", "Kámen", "Plech", "Nevím"]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'fotky', 'Fotografie fasády', 'file', null, 'Bez fotek nejde čištění nacenit.', true, 60, '[]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/cisteni-strech';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Čištění a renovace střech', 'cisteni-strech', null, 60, false, null, null, null, 'cisteni') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'mech na střeše') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nátěr střechy') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'renovace střechy') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čištění střechy') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/cisteni-dlazeb';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Čištění dlažeb a zpevněných ploch', 'cisteni-dlazeb', null, 70, false, null, null, null, 'cisteni') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'impregnace dlažby') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čištění dlažby') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čištění zámkové dlažby') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/cisteni-kobercu';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Čištění koberců a čalounění', 'cisteni-kobercu', null, 80, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'tepování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'tepování koberců') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čištění matrace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čištění sedačky') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/myti-oken';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Mytí oken a výloh', 'myti-oken', null, 90, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'mytí oken') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'mytí výloh') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'umytí oken') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/cisteni-fotovoltaiky';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Čištění solárních panelů a fotovoltaiky', 'cisteni-fotovoltaiky', null, 100, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'mytí panelů') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čištění FVE') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čištění solárů') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/cisteni-kanalizace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Čištění kanalizací a potrubí', 'cisteni-kanalizace', null, 110, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kamera do potrubí') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'krtkování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'ucpaná kanalizace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čištění odpadu') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/tlakove-cisteni';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Tlakové a vysokotlaké čištění', 'tlakove-cisteni', null, 120, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'tlakové mytí') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vysokotlaké mytí') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'wapka') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/odstranovani-graffiti';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Odstraňování graffiti', 'odstranovani-graffiti', null, 130, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'antigraffiti') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'graffiti') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/ddd';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Dezinfekce, dezinsekce a deratizace', 'ddd', null, 140, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'deratizace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dezinsekce') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'myši') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'potkani') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'štěnice') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'švábi') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/vyskove-prace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Výškové práce', 'vyskove-prace', null, 150, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'horolezecké práce') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'lezci') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'práce ve výškách') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/udrzba-objektu';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Správa a údržba objektů', 'udrzba-objektu', null, 160, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'správce objektu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'údržba budov') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/udrzba-spolecnych-prostor';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Údržba společných prostor', 'udrzba-spolecnych-prostor', null, 170, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'cisteni-uklid');
  select id into v_id from public.categories where path = 'cisteni-uklid/vyklizeni';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Odvoz odpadu a vyklízení', 'vyklizeni', null, 180, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kontejner') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'odvoz nábytku') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vyklizení sklepa') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vyklízení bytu') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'elektro-energetika';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Elektro a energetika', 'elektro-energetika', 'Elektroinstalace a revize, fotovoltaické elektrárny, bateriová úložiště, tepelná čerpadla, klimatizace, rekuperace, nabíjecí stanice pro elektromobily, hromosvody, záložní zdroje i energetické audity a průmyslová energetika. Zadejte poptávku a nabídky pošlou certifikované firmy z vašeho kraje.', 50, false, 'zap', 'Elektro a energetika – poptávky a ověření dodavatelé', 'Elektroinstalace a revize, fotovoltaické elektrárny, bateriová úložiště, tepelná čerpadla, klimatizace, rekuperace, nabíjecí stanice pro…', 'elektro') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'elektro') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'energie') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'úspora energie') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'elektro-energetika');
  select id into v_id from public.categories where path = 'elektro-energetika/elektroinstalace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Elektroinstalace a opravy', 'elektroinstalace', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'elektrikář') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'elektroinstalace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nové rozvody') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'rozvaděč') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'elektro-energetika');
  select id into v_id from public.categories where path = 'elektro-energetika/revize-elektro';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Revize elektroinstalací', 'revize-elektro', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'revize elektro') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'revizní technik') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'revizní zpráva') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'elektro-energetika');
  select id into v_id from public.categories where path = 'elektro-energetika/fotovoltaika';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Fotovoltaické elektrárny', 'fotovoltaika', null, 30, true, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'FVE') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'fotovoltaika') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'panely na střechu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'solární elektrárna') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'solární panely') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'elektro-energetika');
  select id into v_id from public.categories where path = 'elektro-energetika/solarni-ohrev';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Solární termické systémy', 'solarni-ohrev', null, 40, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'solární kolektory') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'solární ohřev vody') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'elektro-energetika');
  select id into v_id from public.categories where path = 'elektro-energetika/tepelna-cerpadla';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Tepelná čerpadla', 'tepelna-cerpadla', null, 50, true, null, null, null, 'instalace') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'TČ') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'tepelné čerpadlo') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vzduch voda') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'elektro-energetika');
  select id into v_id from public.categories where path = 'elektro-energetika/klimatizace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Klimatizace', 'klimatizace', null, 60, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'klima') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'klimatizace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'montáž klimatizace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'split') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'elektro-energetika');
  select id into v_id from public.categories where path = 'elektro-energetika/vzduchotechnika';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Vzduchotechnika a rekuperace', 'vzduchotechnika', null, 70, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'VZT') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'rekuperace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'větrání') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'elektro-energetika');
  select id into v_id from public.categories where path = 'elektro-energetika/nabijeci-stanice';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Nabíjecí stanice pro elektromobily', 'nabijeci-stanice', null, 80, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nabíjecí stanice') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nabíječka elektromobilu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'wallbox') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'elektro-energetika');
  select id into v_id from public.categories where path = 'elektro-energetika/energeticke-audity';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Energetické audity a poradenství', 'energeticke-audity', null, 90, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'energetický audit') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'energetický poradce') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'elektro-energetika');
  select id into v_id from public.categories where path = 'elektro-energetika/hromosvody';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Hromosvody', 'hromosvody', null, 100, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'bleskosvod') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'hromosvod') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'revize hromosvodu') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'elektro-energetika');
  select id into v_id from public.categories where path = 'elektro-energetika/zalozni-zdroje';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Záložní zdroje a generátory', 'zalozni-zdroje', null, 110, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'UPS') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'elektrocentrála') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'generátor') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'elektro-energetika');
  select id into v_id from public.categories where path = 'elektro-energetika/bateriova-uloziste';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Bateriová úložiště', 'bateriova-uloziste', null, 120, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'akumulace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'baterie k FVE') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'domácí baterie') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'elektro-energetika');
  select id into v_id from public.categories where path = 'elektro-energetika/prumyslova-energetika';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Průmyslová energetika', 'prumyslova-energetika', null, 130, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'VN') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kompenzace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'trafostanice') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Strojírenství a průmysl', 'strojirenstvi-prumysl', 'Strojírenská výroba a kovovýroba na zakázku: CNC obrábění, soustružení, frézování, broušení, laserové a plazmové řezání, ohýbání plechů, svařování, ocelové konstrukce, povrchové úpravy, práškové lakování, galvanizace, automatizace a robotika i servis a údržba výrobních linek. Poptejte výrobu podle výkresu.', 60, false, 'factory', 'Strojírenství a průmysl – poptávky a ověření dodavatelé', 'Strojírenská výroba a kovovýroba na zakázku: CNC obrábění, soustružení, frézování, broušení, laserové a plazmové řezání, ohýbání plechů, svařování,…', 'jine') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'strojírenství') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'výkres') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'výroba') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'zakázková výroba') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/strojirenska-vyroba';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Strojírenská výroba', 'strojirenska-vyroba', null, 10, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/cnc-obrabeni';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'CNC obrábění', 'cnc-obrabeni', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'CNC') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kusová výroba') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'obrábění') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/kovovyroba';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Kovovýroba', 'kovovyroba', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kovovýroba') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'schodiště z oceli') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zábradlí') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zámečnická výroba') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/soustruzeni-frezovani';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Soustružení a frézování', 'soustruzeni-frezovani', null, 40, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'frézování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'soustružení') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/brouseni';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Broušení', 'brouseni', null, 50, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/laserove-rezani';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Laserové a plazmové řezání', 'laserove-rezani', null, 60, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'laser') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'plazma') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vodní paprsek') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'řezání laserem') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/ohybani-plechu';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Ohýbání plechů', 'ohybani-plechu', null, 70, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'ohraňování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'ohýbání') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/svarovani';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Svařování a svařovací práce', 'svarovani', null, 80, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'MIG') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'TIG') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'svařování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'svařování hliníku') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'svářeč') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/slevarny';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Slévárny', 'slevarny', null, 90, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'odlitky') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'slévárna') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/ocelove-konstrukce';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Výroba ocelových konstrukcí', 'ocelove-konstrukce', null, 100, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'ocelová hala') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'ocelová konstrukce') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'přístřešek') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/povrchove-upravy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Povrchové úpravy', 'povrchove-upravy', null, 110, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pískování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'tryskání') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zinkování') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/praskove-lakovani';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Práškové lakování', 'praskove-lakovani', null, 120, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'komaxit') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'práškové barvy') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/galvanizace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Galvanizace', 'galvanizace', null, 130, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'chromování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'galvanické zinkování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'niklování') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/automatizace-robotika';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Průmyslová automatizace a robotika', 'automatizace-robotika', null, 140, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'PLC') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'automatizace výroby') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'robot') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/vyroba-stroju';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Výroba a montáž strojů', 'vyroba-stroju', null, 150, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'jednoúčelové stroje') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'montáž strojů') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/servis-stroju';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Servis průmyslových strojů', 'servis-stroju', null, 160, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava strojů') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'servis CNC') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/udrzba-linek';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Údržba výrobních linek', 'udrzba-linek', null, 170, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'preventivní údržba') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'údržba výroby') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'strojirenstvi-prumysl');
  select id into v_id from public.categories where path = 'strojirenstvi-prumysl/prumyslove-cisteni';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Průmyslové čištění', 'prumyslove-cisteni', null, 180, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'suchý led') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čištění nádrží') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čištění strojů') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'doprava-logistika';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Doprava, logistika a skladování', 'doprava-logistika', 'Přeprava zboží i osob a logistické služby: nákladní, dodávková a mezinárodní doprava, stěhování, kurýři, kontejnery, přeprava stavebních materiálů, jeřáby a manipulační technika, skladování a zásobování. Zadejte trasu, termín a náklad – dopravci vám pošlou nabídku.', 70, false, 'truck', 'Doprava, logistika a skladování – poptávky a ověření dodavatelé', 'Přeprava zboží i osob a logistické služby: nákladní, dodávková a mezinárodní doprava, stěhování, kurýři, kontejnery, přeprava stavebních materiálů,…', 'jine') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'doprava') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'logistika') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'přeprava') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'převoz') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'doprava-logistika');
  select id into v_id from public.categories where path = 'doprava-logistika/nakladni-doprava';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Nákladní doprava', 'nakladni-doprava', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kamion') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'paletová přeprava') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'přeprava zboží') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'doprava-logistika');
  select id into v_id from public.categories where path = 'doprava-logistika/mezinarodni-doprava';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Mezinárodní a vnitrostátní doprava', 'mezinarodni-doprava', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'mezinárodní přeprava') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'spedice') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'doprava-logistika');
  select id into v_id from public.categories where path = 'doprava-logistika/dodavkova-doprava';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Dodávková doprava', 'dodavkova-doprava', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dodávka') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'malý převoz') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'převoz dodávkou') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'doprava-logistika');
  select id into v_id from public.categories where path = 'doprava-logistika/stehovani';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Stěhovací služby', 'stehovani', null, 40, true, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'stěhováci') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'stěhování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'stěhování bytu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'stěhování firmy') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'stěhování klavíru') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'doprava-logistika');
  select id into v_id from public.categories where path = 'doprava-logistika/kuryri';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Kurýrní a zásilkové služby', 'kuryri', null, 50, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'expresní doručení') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kurýr') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'doprava-logistika');
  select id into v_id from public.categories where path = 'doprava-logistika/preprava-osob';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Přeprava osob a autobusová doprava', 'preprava-osob', null, 60, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'autobus') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'minibus') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'taxi') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zájezdová doprava') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'doprava-logistika');
  select id into v_id from public.categories where path = 'doprava-logistika/kontejnery';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Kontejnerová doprava', 'kontejnery', null, 70, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kontejner na odpad') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'přistavení kontejneru') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'doprava-logistika');
  select id into v_id from public.categories where path = 'doprava-logistika/preprava-materialu';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Přeprava stavebních materiálů', 'preprava-materialu', null, 80, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dovoz písku') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dovoz štěrku') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'sklápěčka') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'doprava-logistika');
  select id into v_id from public.categories where path = 'doprava-logistika/jerabnicke-prace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Jeřábnické práce', 'jerabnicke-prace', null, 90, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'autojeřáb') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'hydraulická ruka') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'jeřáb') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'doprava-logistika');
  select id into v_id from public.categories where path = 'doprava-logistika/manipulacni-technika';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Manipulační technika', 'manipulacni-technika', null, 100, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'plošina') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pronájem plošiny') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vysokozdvižný vozík') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'doprava-logistika');
  select id into v_id from public.categories where path = 'doprava-logistika/skladovani';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Skladování', 'skladovani', null, 110, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pronájem skladu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'sklad') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'uskladnění') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'doprava-logistika');
  select id into v_id from public.categories where path = 'doprava-logistika/logistika';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Logistika a zásobování', 'logistika', null, 120, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'fulfillment') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zásobování') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'drevo-nabytek-interiery';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Dřevo, nábytek a interiéry', 'drevo-nabytek-interiery', 'Nábytek a interiéry na míru: truhlářství, kuchyně, vestavěné skříně, čalounictví, dveře a okna, dřevostavby, dřevěné podlahy, renovace nábytku, palety, zpracování dřeva i interiérový design. Přiložte rozměry nebo nákres a porovnejte nabídky truhlářů a výrobců z vašeho kraje.', 80, false, 'armchair', 'Dřevo, nábytek a interiéry – poptávky a ověření dodavatelé', 'Nábytek a interiéry na míru: truhlářství, kuchyně, vestavěné skříně, čalounictví, dveře a okna, dřevostavby, dřevěné podlahy, renovace nábytku,…', 'tesarske') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'dřevo') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'interiér') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'na míru') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'nábytek') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'drevo-nabytek-interiery');
  select id into v_id from public.categories where path = 'drevo-nabytek-interiery/truhlarstvi';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Truhlářství', 'truhlarstvi', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'truhlárna') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'truhlář') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'drevo-nabytek-interiery');
  select id into v_id from public.categories where path = 'drevo-nabytek-interiery/vyroba-nabytku';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Výroba nábytku', 'vyroba-nabytku', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nábytek na míru') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výroba nábytku') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'drevo-nabytek-interiery');
  select id into v_id from public.categories where path = 'drevo-nabytek-interiery/kuchyne-na-miru';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Kuchyně na míru', 'kuchyne-na-miru', null, 30, true, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kuchyň na míru') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kuchyňská linka') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nová kuchyň') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'drevo-nabytek-interiery');
  select id into v_id from public.categories where path = 'drevo-nabytek-interiery/vestavene-skrine';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Vestavěné skříně', 'vestavene-skrine', null, 40, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'posuvné dveře skříně') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vestavěná skříň') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'šatní skříň') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'drevo-nabytek-interiery');
  select id into v_id from public.categories where path = 'drevo-nabytek-interiery/calounictvi';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Čalounictví', 'calounictvi', null, 50, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'přečalounění') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čalouník') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'drevo-nabytek-interiery');
  select id into v_id from public.categories where path = 'drevo-nabytek-interiery/dvere-okna';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Výroba dveří a oken', 'dvere-okna', null, 60, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dveře') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'eurookna') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'okna') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'plastová okna') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výměna oken') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'drevo-nabytek-interiery');
  select id into v_id from public.categories where path = 'drevo-nabytek-interiery/drevostavby';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Dřevostavby', 'drevostavby', null, 70, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dřevostavba') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'montovaný dům') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'srub') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'drevo-nabytek-interiery');
  select id into v_id from public.categories where path = 'drevo-nabytek-interiery/drevene-podlahy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Podlahy a dřevěné podlahy', 'drevene-podlahy', null, 80, false, null, null, null, 'podlahy') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'masivní podlaha') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'parkety') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'renovace parket') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'drevo-nabytek-interiery');
  select id into v_id from public.categories where path = 'drevo-nabytek-interiery/renovace-nabytku';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Renovace nábytku', 'renovace-nabytku', null, 90, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava nábytku') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'renovace starožitností') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'drevo-nabytek-interiery');
  select id into v_id from public.categories where path = 'drevo-nabytek-interiery/palety-obaly';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Palety a obaly', 'palety-obaly', null, 100, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'bedny') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dřevěné obaly') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'palety') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'drevo-nabytek-interiery');
  select id into v_id from public.categories where path = 'drevo-nabytek-interiery/zpracovani-dreva';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Pily a zpracování dřeva', 'zpracovani-dreva', null, 110, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'hranoly') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pila') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'řezivo') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'drevo-nabytek-interiery');
  select id into v_id from public.categories where path = 'drevo-nabytek-interiery/interierovy-design';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Interiérový design', 'interierovy-design', null, 120, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'bytový designér') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'návrh interiéru') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vizualizace interiéru') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'zahrada-zemedelstvi';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Zahrada a zemědělství', 'zahrada-zemedelstvi', 'Zahradnické služby od návrhu po údržbu: realizace zahrad, sekání trávy, kácení a ošetření stromů, výsadba zeleně, zavlažovací systémy, odvoz bioodpadu, ale i zemědělské služby, lesnictví a zemědělská technika. Popište pozemek a práce – zahradníci z okolí vám pošlou cenu.', 90, false, 'trees', 'Zahrada a zemědělství – poptávky a ověření dodavatelé', 'Zahradnické služby od návrhu po údržbu: realizace zahrad, sekání trávy, kácení a ošetření stromů, výsadba zeleně, zavlažovací systémy, odvoz…', 'zahrada') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'pozemek') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'zahrada') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'zeleň') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zahrada-zemedelstvi');
  select id into v_id from public.categories where path = 'zahrada-zemedelstvi/zahradnicke-sluzby';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Zahradnické služby', 'zahradnicke-sluzby', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zahradnické práce') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zahradník') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zahrada-zemedelstvi');
  select id into v_id from public.categories where path = 'zahrada-zemedelstvi/realizace-zahrad';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Realizace a návrhy zahrad', 'realizace-zahrad', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'návrh zahrady') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'realizace zahrady') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zahradní architekt') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zahrada-zemedelstvi');
  select id into v_id from public.categories where path = 'zahrada-zemedelstvi/udrzba-zahrad';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Údržba zahrad', 'udrzba-zahrad', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'prořez') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'stříhání živého plotu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'údržba zahrady') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zahrada-zemedelstvi');
  select id into v_id from public.categories where path = 'zahrada-zemedelstvi/sekani-travy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Sekání trávy', 'sekani-travy', null, 40, true, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'mulčování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'posekat trávu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'sekání trávníku') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zahrada-zemedelstvi');
  select id into v_id from public.categories where path = 'zahrada-zemedelstvi/kaceni-stromu';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Kácení stromů a arboristika', 'kaceni-stromu', null, 50, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'arborista') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'frézování pařezů') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kácení') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'ořez stromů') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'rizikové kácení') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zahrada-zemedelstvi');
  select id into v_id from public.categories where path = 'zahrada-zemedelstvi/vysadba';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Výsadba stromů a zeleně', 'vysadba', null, 60, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pokládka trávníku') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'trávník') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výsadba') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'živý plot') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zahrada-zemedelstvi');
  select id into v_id from public.categories where path = 'zahrada-zemedelstvi/zavlazovani';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Zavlažovací systémy', 'zavlazovani', null, 70, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'automatické zavlažování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kapková závlaha') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'závlaha') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zahrada-zemedelstvi');
  select id into v_id from public.categories where path = 'zahrada-zemedelstvi/zemedelske-sluzby';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Zemědělské služby', 'zemedelske-sluzby', null, 80, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'lisování balíků') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'orba') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'sklizeň') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zahrada-zemedelstvi');
  select id into v_id from public.categories where path = 'zahrada-zemedelstvi/rostlinna-zivocisna-vyroba';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Rostlinná a živočišná výroba', 'rostlinna-zivocisna-vyroba', null, 90, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'zahrada-zemedelstvi');
  select id into v_id from public.categories where path = 'zahrada-zemedelstvi/lesnictvi';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Lesnictví', 'lesnictvi', null, 100, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'lesní práce') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'těžba dřeva') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výsadba lesa') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zahrada-zemedelstvi');
  select id into v_id from public.categories where path = 'zahrada-zemedelstvi/zemedelska-technika';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Zemědělská technika', 'zemedelska-technika', null, 110, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'servis traktorů') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'traktor') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zahrada-zemedelstvi');
  select id into v_id from public.categories where path = 'zahrada-zemedelstvi/odvoz-bioodpadu';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Odvoz bioodpadu', 'odvoz-bioodpadu', null, 120, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'bioodpad') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'odvoz větví') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'štěpkování') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'reality-sprava';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Reality a správa nemovitostí', 'reality-sprava', 'Služby kolem nemovitostí: realitní kanceláře, prodej a pronájem, odhady, správa bytových domů a SVJ, správa komerčních objektů, facility management, energetické průkazy, technické inspekce, projektování, architektura a stavební dozor. Porovnejte nabídky odborníků na jednom místě.', 100, false, 'home', 'Reality a správa nemovitostí – poptávky a ověření dodavatelé', 'Služby kolem nemovitostí: realitní kanceláře, prodej a pronájem, odhady, správa bytových domů a SVJ, správa komerčních objektů, facility management,…', 'jine') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'SVJ') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'byt') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'dům') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'nemovitost') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reality-sprava');
  select id into v_id from public.categories where path = 'reality-sprava/realitni-kancelare';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Realitní kanceláře', 'realitni-kancelare', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'makléř') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'realitka') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'realitní makléř') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reality-sprava');
  select id into v_id from public.categories where path = 'reality-sprava/prodej-pronajem';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Prodej a pronájem nemovitostí', 'prodej-pronajem', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'prodej bytu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pronájem bytu') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reality-sprava');
  select id into v_id from public.categories where path = 'reality-sprava/odhady';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Odhady nemovitostí', 'odhady', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'odhad ceny') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'odhadce') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'znalecký posudek') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reality-sprava');
  select id into v_id from public.categories where path = 'reality-sprava/sprava-svj';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Správa bytových domů a SVJ', 'sprava-svj', null, 40, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'družstvo') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'správa SVJ') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'správce domu') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reality-sprava');
  select id into v_id from public.categories where path = 'reality-sprava/sprava-komercnich-objektu';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Správa komerčních objektů', 'sprava-komercnich-objektu', null, 50, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'reality-sprava');
  select id into v_id from public.categories where path = 'reality-sprava/facility-management';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Facility management', 'facility-management', null, 60, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'reality-sprava');
  select id into v_id from public.categories where path = 'reality-sprava/udrzba-nemovitosti';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Údržba nemovitostí', 'udrzba-nemovitosti', null, 70, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'reality-sprava');
  select id into v_id from public.categories where path = 'reality-sprava/energeticke-prukazy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Energetické průkazy budov', 'energeticke-prukazy', null, 80, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'PENB') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'průkaz energetické náročnosti') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reality-sprava');
  select id into v_id from public.categories where path = 'reality-sprava/technicke-inspekce';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Technické inspekce budov', 'technicke-inspekce', null, 90, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kontrola stavu domu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'prohlídka před koupí') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reality-sprava');
  select id into v_id from public.categories where path = 'reality-sprava/projektovani';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Projektování a architektura', 'projektovani', null, 100, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'architekt') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'projekt domu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'projektant') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'stavební povolení') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reality-sprava');
  select id into v_id from public.categories where path = 'reality-sprava/stavebni-dozor';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Stavební dozor', 'stavebni-dozor', null, 110, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'TDI') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'technický dozor investora') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'it-software';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'IT, software a technologie', 'it-software', 'Vývoj webů, e-shopů, mobilních aplikací a software na míru, AI a automatizace procesů, IT servis a podpora, správa serverů a sítí, kybernetická bezpečnost, hosting a cloud, telekomunikace i integrace systémů. Popište zadání a porovnejte nabídky vývojářů a IT firem.', 110, false, 'laptop', 'IT, software a technologie – poptávky a ověření dodavatelé', 'Vývoj webů, e-shopů, mobilních aplikací a software na míru, AI a automatizace procesů, IT servis a podpora, správa serverů a sítí, kybernetická…', 'jine') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'IT') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'počítač') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'software') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'web') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'it-software');
  select id into v_id from public.categories where path = 'it-software/weby';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Vývoj webových stránek', 'weby', null, 10, true, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'WordPress') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'tvorba webu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'web na míru') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'webové stránky') on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'typ_webu', 'Typ webu', 'select', null, null, true, 10, '["Prezentační web", "E-shop", "Webová aplikace", "Úprava stávajícího webu"]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'stranky', 'Přibližný počet stránek', 'number', null, null, false, 20, '[]'::jsonb, '{"min": 1, "max": 10000}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'spusteni', 'Požadované spuštění', 'date', null, null, false, 30, '[]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'it-software');
  select id into v_id from public.categories where path = 'it-software/eshopy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Vývoj e-shopů', 'eshopy', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'Shoptet') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'e-shop') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'eshop') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'internetový obchod') on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'typ_webu', 'Typ webu', 'select', null, null, true, 10, '["Prezentační web", "E-shop", "Webová aplikace", "Úprava stávajícího webu"]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'stranky', 'Přibližný počet stránek', 'number', null, null, false, 20, '[]'::jsonb, '{"min": 1, "max": 10000}'::jsonb, null, false) on conflict do nothing;
    insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)
    values (v_id, 'spusteni', 'Požadované spuštění', 'date', null, null, false, 30, '[]'::jsonb, '{}'::jsonb, null, false) on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'it-software');
  select id into v_id from public.categories where path = 'it-software/mobilni-aplikace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Vývoj mobilních aplikací', 'mobilni-aplikace', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'Android') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'aplikace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'appka') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'iOS') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'it-software');
  select id into v_id from public.categories where path = 'it-software/vyvoj-softwaru';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Vývoj softwaru', 'vyvoj-softwaru', null, 40, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'informační systém') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'programátor') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'software na míru') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'it-software');
  select id into v_id from public.categories where path = 'it-software/ai-automatizace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'AI a automatizace procesů', 'ai-automatizace', null, 50, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'automatizace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'chatbot') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'umělá inteligence') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'it-software');
  select id into v_id from public.categories where path = 'it-software/it-servis';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'IT servis a podpora', 'it-servis', null, 60, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'IT podpora') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'helpdesk') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'správa IT') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'it-software');
  select id into v_id from public.categories where path = 'it-software/servery-site';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Správa serverů a sítí', 'servery-site', null, 70, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kabeláž') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'server') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'síť') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'wifi') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'it-software');
  select id into v_id from public.categories where path = 'it-software/kyberneticka-bezpecnost';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Kybernetická bezpečnost', 'kyberneticka-bezpecnost', null, 80, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'NIS2') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'penetrační test') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zabezpečení IT') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'it-software');
  select id into v_id from public.categories where path = 'it-software/datova-centra';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Datová centra', 'datova-centra', null, 90, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'housing') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'serverovna') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'it-software');
  select id into v_id from public.categories where path = 'it-software/hosting-cloud';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Hosting a cloudové služby', 'hosting-cloud', null, 100, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'VPS') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'cloud') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'hosting') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'it-software');
  select id into v_id from public.categories where path = 'it-software/telekomunikace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Telekomunikace', 'telekomunikace', null, 110, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'internet') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'optika') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'telefonní ústředna') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'it-software');
  select id into v_id from public.categories where path = 'it-software/pocitacovy-servis';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Počítačový servis', 'pocitacovy-servis', null, 120, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava notebooku') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava počítače') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'záchrana dat') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'it-software');
  select id into v_id from public.categories where path = 'it-software/integrace-systemu';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Databáze a integrace systémů', 'integrace-systemu', null, 130, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'API') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'ERP') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'propojení systémů') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'reklama-marketing';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Reklama, marketing a média', 'reklama-marketing', 'Marketing a propagace pro firmy: digitální marketing, SEO, PPC reklama, sociální sítě, grafický design, logo a branding, tisk a polygrafie, reklamní předměty, polepy vozidel, foto a video produkce, tvorba obsahu i billboardy. Zadejte, co potřebujete propagovat, a porovnejte nabídky agentur.', 120, false, 'megaphone', 'Reklama, marketing a média – poptávky a ověření dodavatelé', 'Marketing a propagace pro firmy: digitální marketing, SEO, PPC reklama, sociální sítě, grafický design, logo a branding, tisk a polygrafie, reklamní…', 'jine') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'marketing') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'propagace') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'reklama') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reklama-marketing');
  select id into v_id from public.categories where path = 'reklama-marketing/digitalni-marketing';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Digitální marketing', 'digitalni-marketing', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'online marketing') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výkonnostní marketing') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reklama-marketing');
  select id into v_id from public.categories where path = 'reklama-marketing/seo';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'SEO optimalizace', 'seo', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'SEO') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'optimalizace pro vyhledávače') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reklama-marketing');
  select id into v_id from public.categories where path = 'reklama-marketing/ppc';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'PPC reklama', 'ppc', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'Google Ads') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'PPC') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'Sklik') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'reklama na Facebooku') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reklama-marketing');
  select id into v_id from public.categories where path = 'reklama-marketing/socialni-site';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Správa sociálních sítí', 'socialni-site', null, 40, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'Facebook') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'Instagram') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'TikTok') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'sociální sítě') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reklama-marketing');
  select id into v_id from public.categories where path = 'reklama-marketing/graficky-design';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Grafický design', 'graficky-design', null, 50, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'grafik') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'grafika') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'leták') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vizitky') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reklama-marketing');
  select id into v_id from public.categories where path = 'reklama-marketing/logo-branding';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Tvorba loga a branding', 'logo-branding', null, 60, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'branding') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'logo') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vizuální identita') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reklama-marketing');
  select id into v_id from public.categories where path = 'reklama-marketing/tisk';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Tisk a polygrafie', 'tisk', null, 70, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'tisk katalogů') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'tisk letáků') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'tiskárna') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reklama-marketing');
  select id into v_id from public.categories where path = 'reklama-marketing/reklamni-agentury';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Reklamní agentury', 'reklamni-agentury', null, 80, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'reklama-marketing');
  select id into v_id from public.categories where path = 'reklama-marketing/reklamni-predmety';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Reklamní předměty', 'reklamni-predmety', null, 90, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dárky s logem') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'propisky s logem') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'trička s potiskem') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reklama-marketing');
  select id into v_id from public.categories where path = 'reklama-marketing/polepy-vozidel';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Polepy vozidel', 'polepy-vozidel', null, 100, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'polep auta') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'reklama na auto') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'wrap') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reklama-marketing');
  select id into v_id from public.categories where path = 'reklama-marketing/fotograficke-sluzby';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Fotografické služby', 'fotograficke-sluzby', null, 110, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'firemní fotograf') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'produktové foto') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reklama-marketing');
  select id into v_id from public.categories where path = 'reklama-marketing/video-produkce';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Video produkce', 'video-produkce', null, 120, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dron') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'natáčení') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'reklamní video') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'video') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reklama-marketing');
  select id into v_id from public.categories where path = 'reklama-marketing/tvorba-obsahu';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Tvorba obsahu', 'tvorba-obsahu', null, 130, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'copywriting') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'texty na web') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'články') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'reklama-marketing');
  select id into v_id from public.categories where path = 'reklama-marketing/venkovni-reklama';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Billboardy a venkovní reklama', 'venkovni-reklama', null, 140, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'billboard') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'reklamní cedule') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'světelná reklama') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'obchod-dodavky';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Obchod, výroba a dodávky', 'obchod-dodavky', 'Dodávky zboží a materiálu pro firmy i domácnosti: velkoobchod a maloobchod, stavební a elektroinstalační materiál, hutní materiál, chemie, plasty, textil, obaly, sklo, výrobní komponenty, náhradní díly, průmyslové vybavení, kancelářské potřeby i potraviny. Poptejte množství a porovnejte ceny dodavatelů.', 130, false, 'package', 'Obchod, výroba a dodávky – poptávky a ověření dodavatelé', 'Dodávky zboží a materiálu pro firmy i domácnosti: velkoobchod a maloobchod, stavební a elektroinstalační materiál, hutní materiál, chemie, plasty,…', 'jine') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'dodávka') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'materiál') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'velkoobchod') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'zboží') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'obchod-dodavky');
  select id into v_id from public.categories where path = 'obchod-dodavky/velkoobchod';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Velkoobchod a maloobchod', 'velkoobchod', null, 10, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'obchod-dodavky');
  select id into v_id from public.categories where path = 'obchod-dodavky/e-commerce';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'E-commerce a internetové obchody', 'e-commerce', null, 20, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'obchod-dodavky');
  select id into v_id from public.categories where path = 'obchod-dodavky/stavebni-materialy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Stavební materiály', 'stavebni-materialy', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'beton') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'cement') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'cihly') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'izolace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'sádrokarton') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'obchod-dodavky');
  select id into v_id from public.categories where path = 'obchod-dodavky/elektromaterial';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Elektroinstalační materiál', 'elektromaterial', null, 40, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'jističe') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kabely') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'obchod-dodavky');
  select id into v_id from public.categories where path = 'obchod-dodavky/hutni-material';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Hutní materiál', 'hutni-material', null, 50, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'ocel') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'plechy') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'profily') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'trubky') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'obchod-dodavky');
  select id into v_id from public.categories where path = 'obchod-dodavky/chemie';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Chemické výrobky', 'chemie', null, 60, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'obchod-dodavky');
  select id into v_id from public.categories where path = 'obchod-dodavky/plasty-pryz';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Plasty a pryž', 'plasty-pryz', null, 70, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'plastové díly') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pryž') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vstřikování plastů') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'obchod-dodavky');
  select id into v_id from public.categories where path = 'obchod-dodavky/textil-dodavky';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Textil a oděvy', 'textil-dodavky', null, 80, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'obchod-dodavky');
  select id into v_id from public.categories where path = 'obchod-dodavky/papir-obaly';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Papír a obaly', 'papir-obaly', null, 90, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kartony') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'krabice') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'obalový materiál') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'obchod-dodavky');
  select id into v_id from public.categories where path = 'obchod-dodavky/sklo';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Sklo', 'sklo', null, 100, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'obchod-dodavky');
  select id into v_id from public.categories where path = 'obchod-dodavky/vyrobni-komponenty';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Výrobní komponenty', 'vyrobni-komponenty', null, 110, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'obchod-dodavky');
  select id into v_id from public.categories where path = 'obchod-dodavky/nahradni-dily';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Náhradní díly', 'nahradni-dily', null, 120, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'obchod-dodavky');
  select id into v_id from public.categories where path = 'obchod-dodavky/prumyslove-vybaveni';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Průmyslové vybavení', 'prumyslove-vybaveni', null, 130, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dílenské vybavení') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'regály') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'obchod-dodavky');
  select id into v_id from public.categories where path = 'obchod-dodavky/kancelarske-potreby';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Kancelářské potřeby', 'kancelarske-potreby', null, 140, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'obchod-dodavky');
  select id into v_id from public.categories where path = 'obchod-dodavky/potraviny-napoje';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Potraviny a nápoje', 'potraviny-napoje', null, 150, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'bezpecnost-ochrana';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Bezpečnost a ochrana', 'bezpecnost-ochrana', 'Zabezpečení osob, domů a firem: bezpečnostní agentury a fyzická ostraha, kamerové systémy, alarmy, přístupové systémy, požární ochrana a revize, BOZP, detekční systémy, bezpečnostní dveře a trezory. Popište objekt a požadavky – nabídky pošlou firmy s oprávněním z vašeho kraje.', 140, false, 'shield', 'Bezpečnost a ochrana – poptávky a ověření dodavatelé', 'Zabezpečení osob, domů a firem: bezpečnostní agentury a fyzická ostraha, kamerové systémy, alarmy, přístupové systémy, požární ochrana a revize,…', 'elektro') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'bezpečnost') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'ochrana') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'zabezpečení') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'bezpecnost-ochrana');
  select id into v_id from public.categories where path = 'bezpecnost-ochrana/bezpecnostni-agentury';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Bezpečnostní agentury', 'bezpecnostni-agentury', null, 10, false, null, null, null, 'jine') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'SBS') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'security') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'bezpecnost-ochrana');
  select id into v_id from public.categories where path = 'bezpecnost-ochrana/ostraha';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Fyzická ostraha', 'ostraha', null, 20, false, null, null, null, 'jine') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'hlídání objektu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'ostraha akce') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vrátný') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'bezpecnost-ochrana');
  select id into v_id from public.categories where path = 'bezpecnost-ochrana/kamerove-systemy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Kamerové systémy', 'kamerove-systemy', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'CCTV') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'IP kamery') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kamerový systém') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kamery') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'bezpecnost-ochrana');
  select id into v_id from public.categories where path = 'bezpecnost-ochrana/alarmy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Alarmy a zabezpečení', 'alarmy', null, 40, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'EZS') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'alarm') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zabezpečovací systém') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'bezpecnost-ochrana');
  select id into v_id from public.categories where path = 'bezpecnost-ochrana/pristupove-systemy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Přístupové systémy', 'pristupove-systemy', null, 50, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'ACS') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'docházka') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čipy') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'bezpecnost-ochrana');
  select id into v_id from public.categories where path = 'bezpecnost-ochrana/pozarni-ochrana';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Požární ochrana a revize', 'pozarni-ochrana', null, 60, false, null, null, null, 'jine') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'EPS') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'PO') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'hasicí přístroje') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'revize hasicích přístrojů') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'bezpecnost-ochrana');
  select id into v_id from public.categories where path = 'bezpecnost-ochrana/bozp';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'BOZP', 'bozp', null, 70, false, null, null, null, 'jine') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'bezpečnost práce') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'školení BOZP') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'bezpecnost-ochrana');
  select id into v_id from public.categories where path = 'bezpecnost-ochrana/detekcni-systemy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Detekční systémy', 'detekcni-systemy', null, 80, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'detekce kouře') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'detektor plynu') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'bezpecnost-ochrana');
  select id into v_id from public.categories where path = 'bezpecnost-ochrana/bezpecnostni-dvere';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Bezpečnostní dveře', 'bezpecnostni-dvere', null, 90, false, null, null, null, 'jine') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'bezpečnostní dveře') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pancéřové dveře') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'bezpecnost-ochrana');
  select id into v_id from public.categories where path = 'bezpecnost-ochrana/trezory';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Trezory a zabezpečení objektů', 'trezory', null, 100, false, null, null, null, 'jine') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'bezpečnostní fólie') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'mříže') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'trezor') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'zdravotnictvi-pece';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Zdravotnictví a péče', 'zdravotnictvi-pece', 'Zdravotní a sociální služby: lékařské ordinace, stomatologie, fyzioterapie a rehabilitace, laboratoře, veterinární péče, domácí zdravotní a pečovatelská péče, zdravotnické vybavení a materiál. Zadejte, co hledáte, a ozvou se vám poskytovatelé s registrací.', 150, false, 'heart-pulse', 'Zdravotnictví a péče – poptávky a ověření dodavatelé', 'Zdravotní a sociální služby: lékařské ordinace, stomatologie, fyzioterapie a rehabilitace, laboratoře, veterinární péče, domácí zdravotní a…', 'jine') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'lékař') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'péče') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'zdraví') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zdravotnictvi-pece');
  select id into v_id from public.categories where path = 'zdravotnictvi-pece/lekarske-ordinace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Lékařské ordinace', 'lekarske-ordinace', null, 10, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'zdravotnictvi-pece');
  select id into v_id from public.categories where path = 'zdravotnictvi-pece/stomatologie';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Stomatologie', 'stomatologie', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dentální hygiena') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zubař') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zubní implantát') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zdravotnictvi-pece');
  select id into v_id from public.categories where path = 'zdravotnictvi-pece/fyzioterapie';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Fyzioterapie a rehabilitace', 'fyzioterapie', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'fyzioterapeut') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'masáže') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'rehabilitace') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zdravotnictvi-pece');
  select id into v_id from public.categories where path = 'zdravotnictvi-pece/laboratore';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Laboratorní služby', 'laboratore', null, 40, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'laboratoř') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'rozbor vody') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zdravotnictvi-pece');
  select id into v_id from public.categories where path = 'zdravotnictvi-pece/veterina';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Veterinární služby', 'veterina', null, 50, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'veterinář') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zvěrolékař') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zdravotnictvi-pece');
  select id into v_id from public.categories where path = 'zdravotnictvi-pece/domaci-pece';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Domácí zdravotní péče', 'domaci-pece', null, 60, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'home care') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zdravotní sestra domů') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zdravotnictvi-pece');
  select id into v_id from public.categories where path = 'zdravotnictvi-pece/pecovatelske-sluzby';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Pečovatelské služby', 'pecovatelske-sluzby', null, 70, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pečovatelka') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'péče o seniory') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zdravotnictvi-pece');
  select id into v_id from public.categories where path = 'zdravotnictvi-pece/zdravotnicke-vybaveni';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Zdravotnické vybavení', 'zdravotnicke-vybaveni', null, 80, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kompenzační pomůcky') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'polohovací postel') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vozík') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'zdravotnictvi-pece');
  select id into v_id from public.categories where path = 'zdravotnictvi-pece/zdravotnicky-material';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Zdravotnický materiál', 'zdravotnicky-material', null, 90, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'gastronomie';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Gastronomie a potravinářství', 'gastronomie', 'Gastronomické služby a potravinářská výroba: catering na firemní i soukromé akce, restaurace, bistra, kavárny, pekárny, cukrárny, řeznictví, rozvoz jídel, gastro vybavení a servis gastro zařízení. Zadejte počet osob, termín a místo – nabídky pošlou provozovatelé z okolí.', 160, false, 'utensils', 'Gastronomie a potravinářství – poptávky a ověření dodavatelé', 'Gastronomické služby a potravinářská výroba: catering na firemní i soukromé akce, restaurace, bistra, kavárny, pekárny, cukrárny, řeznictví, rozvoz…', 'jine') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'gastro') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'jídlo') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'občerstvení') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'gastronomie');
  select id into v_id from public.categories where path = 'gastronomie/restaurace';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Restaurace a stravovací provozy', 'restaurace', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'stravování') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'závodní jídelna') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'gastronomie');
  select id into v_id from public.categories where path = 'gastronomie/catering';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Catering', 'catering', null, 20, true, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'catering na svatbu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'firemní catering') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'občerstvení na akci') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'raut') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'gastronomie');
  select id into v_id from public.categories where path = 'gastronomie/bistra-kavarny';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Bistra a kavárny', 'bistra-kavarny', null, 30, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'gastronomie');
  select id into v_id from public.categories where path = 'gastronomie/vyroba-potravin';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Výroba potravin', 'vyroba-potravin', null, 40, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'gastronomie');
  select id into v_id from public.categories where path = 'gastronomie/pekarny-cukrarny';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Pekárny a cukrárny', 'pekarny-cukrarny', null, 50, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dort na zakázku') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'svatební dort') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zákusky') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'gastronomie');
  select id into v_id from public.categories where path = 'gastronomie/reznictvi';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Řeznictví', 'reznictvi', null, 60, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'grilovací maso') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'maso') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zabijačka') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'gastronomie');
  select id into v_id from public.categories where path = 'gastronomie/potravinarske-provozy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Potravinářské provozy', 'potravinarske-provozy', null, 70, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'gastronomie');
  select id into v_id from public.categories where path = 'gastronomie/rozvoz-jidel';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Rozvoz jídel', 'rozvoz-jidel', null, 80, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'krabičková dieta') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'rozvoz obědů') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'gastronomie');
  select id into v_id from public.categories where path = 'gastronomie/gastro-vybaveni';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Gastro vybavení', 'gastro-vybaveni', null, 90, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'gastro technika') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'konvektomat') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nerezový nábytek') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'gastronomie');
  select id into v_id from public.categories where path = 'gastronomie/servis-gastro';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Servis gastro zařízení', 'servis-gastro', null, 100, false, null, null, null, 'elektro') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'chlazení') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava myčky') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'servis konvektomatu') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'cestovani-volny-cas';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Cestování a volný čas', 'cestovani-volny-cas', 'Ubytování, cestování a akce: hotely, penziony a apartmány, cestovní kanceláře, průvodci, sportoviště, fitness a osobní trenéři, organizace firemních i soukromých akcí a půjčovny vybavení. Zadejte termín a počet osob a porovnejte nabídky.', 170, false, 'plane', 'Cestování a volný čas – poptávky a ověření dodavatelé', 'Ubytování, cestování a akce: hotely, penziony a apartmány, cestovní kanceláře, průvodci, sportoviště, fitness a osobní trenéři, organizace firemních…', 'jine') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'akce') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'cestování') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'dovolená') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'volný čas') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cestovani-volny-cas');
  select id into v_id from public.categories where path = 'cestovani-volny-cas/hotely-penziony';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Hotely a penziony', 'hotely-penziony', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'hotel') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'ubytování pro skupinu') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cestovani-volny-cas');
  select id into v_id from public.categories where path = 'cestovani-volny-cas/ubytovani';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Apartmány a ubytování', 'ubytovani', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'apartmán') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'ubytování pro dělníky') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cestovani-volny-cas');
  select id into v_id from public.categories where path = 'cestovani-volny-cas/cestovni-kancelare';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Cestovní kanceláře', 'cestovni-kancelare', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'firemní výlet') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zájezd') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cestovani-volny-cas');
  select id into v_id from public.categories where path = 'cestovani-volny-cas/pruvodci';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Průvodcovské služby', 'pruvodci', null, 40, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'průvodce') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cestovani-volny-cas');
  select id into v_id from public.categories where path = 'cestovani-volny-cas/sportoviste';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Sportovní zařízení', 'sportoviste', null, 50, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'hřiště') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pronájem tělocvičny') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cestovani-volny-cas');
  select id into v_id from public.categories where path = 'cestovani-volny-cas/fitness-treneri';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Fitness centra a trenéři', 'fitness-treneri', null, 60, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'fitness') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'osobní trenér') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cestovani-volny-cas');
  select id into v_id from public.categories where path = 'cestovani-volny-cas/organizace-akci';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Organizace akcí a event management', 'organizace-akci', null, 70, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'firemní akce') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'svatba') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'teambuilding') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'večírek') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'cestovani-volny-cas');
  select id into v_id from public.categories where path = 'cestovani-volny-cas/pujcovny-vybaveni';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Půjčovny vybavení', 'pujcovny-vybaveni', null, 80, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'půjčovna nářadí') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'půjčovna stanů') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'skákací hrad') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'finance-pravo';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Finance, právo a poradenství', 'finance-pravo', 'Odborné služby pro podnikatele i domácnosti: účetnictví a mzdy, daňové poradenství, advokáti a právní služby, exekuce a insolvence, pojištění, finanční a podnikatelské poradenství, audity, administrativa a překlady. Popište situaci a porovnejte nabídky odborníků.', 180, false, 'scale', 'Finance, právo a poradenství – poptávky a ověření dodavatelé', 'Odborné služby pro podnikatele i domácnosti: účetnictví a mzdy, daňové poradenství, advokáti a právní služby, exekuce a insolvence, pojištění,…', 'jine') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'daně') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'poradenství') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'právník') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'účetní') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'finance-pravo');
  select id into v_id from public.categories where path = 'finance-pravo/ucetnictvi';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Účetnictví', 'ucetnictvi', null, 10, true, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'daňová evidence') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vedení účetnictví') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'účetní') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'finance-pravo');
  select id into v_id from public.categories where path = 'finance-pravo/danove-poradenstvi';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Daňové poradenství', 'danove-poradenstvi', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'DPH') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'daňové přiznání') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'daňový poradce') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'finance-pravo');
  select id into v_id from public.categories where path = 'finance-pravo/mzdove-ucetnictvi';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Mzdové účetnictví', 'mzdove-ucetnictvi', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'mzdová účetní') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'mzdy') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'personalistika') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'finance-pravo');
  select id into v_id from public.categories where path = 'finance-pravo/pravni-sluzby';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Právní služby a advokáti', 'pravni-sluzby', null, 40, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'advokát') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kupní smlouva') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'právník') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'smlouva') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'finance-pravo');
  select id into v_id from public.categories where path = 'finance-pravo/exekuce-insolvence';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Exekuce a insolvence', 'exekuce-insolvence', null, 50, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'insolvence') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oddlužení') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vymáhání pohledávek') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'finance-pravo');
  select id into v_id from public.categories where path = 'finance-pravo/pojisteni';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Pojištění', 'pojisteni', null, 60, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pojištění domu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pojištění firmy') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pojišťovací makléř') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'finance-pravo');
  select id into v_id from public.categories where path = 'finance-pravo/financni-poradenstvi';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Finanční poradenství', 'financni-poradenstvi', null, 70, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'hypotéka') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'investice') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'úvěr') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'finance-pravo');
  select id into v_id from public.categories where path = 'finance-pravo/podnikatelske-poradenstvi';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Podnikatelské poradenství', 'podnikatelske-poradenstvi', null, 80, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'dotace') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'konzultant') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'založení firmy') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'finance-pravo');
  select id into v_id from public.categories where path = 'finance-pravo/audity';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Audity', 'audity', null, 90, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'audit účetní závěrky') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'auditor') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'finance-pravo');
  select id into v_id from public.categories where path = 'finance-pravo/administrativa';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Administrativní služby', 'administrativa', null, 100, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'asistentka') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'sídlo firmy') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'virtuální kancelář') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'finance-pravo');
  select id into v_id from public.categories where path = 'finance-pravo/preklady';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Překladatelství a tlumočení', 'preklady', null, 110, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'překlad') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'soudní překlad') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'tlumočník') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'textil-odevy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Textil, oděvy a móda', 'textil-odevy', 'Šití a péče o oděvy: krejčovství, šití na míru, opravy a úpravy oděvů, výroba oděvů a textilu, prádelny a čistírny, výroba a opravy obuvi a pracovní oděvy s potiskem nebo výšivkou. Zadejte, co potřebujete ušít nebo opravit, a porovnejte nabídky.', 190, false, 'shirt', 'Textil, oděvy a móda – poptávky a ověření dodavatelé', 'Šití a péče o oděvy: krejčovství, šití na míru, opravy a úpravy oděvů, výroba oděvů a textilu, prádelny a čistírny, výroba a opravy obuvi a pracovní…', 'jine') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'oděvy') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'textil') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'šití') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'textil-odevy');
  select id into v_id from public.categories where path = 'textil-odevy/krejcovstvi';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Krejčovství', 'krejcovstvi', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'krejčová') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'krejčí') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'textil-odevy');
  select id into v_id from public.categories where path = 'textil-odevy/siti-na-miru';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Šití na míru', 'siti-na-miru', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oblek na míru') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'šaty na míru') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'textil-odevy');
  select id into v_id from public.categories where path = 'textil-odevy/opravy-odevu';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Opravy oděvů', 'opravy-odevu', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výměna zipu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'zkrácení kalhot') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'úprava oděvů') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'textil-odevy');
  select id into v_id from public.categories where path = 'textil-odevy/vyroba-odevu';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Výroba oděvů', 'vyroba-odevu', null, 40, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'textil-odevy');
  select id into v_id from public.categories where path = 'textil-odevy/textilni-vyroba';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Textilní výroba', 'textilni-vyroba', null, 50, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'textil-odevy');
  select id into v_id from public.categories where path = 'textil-odevy/cistirny';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Praní a čištění oděvů', 'cistirny', null, 60, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'chemické čištění') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'čistírna') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'textil-odevy');
  select id into v_id from public.categories where path = 'textil-odevy/pradelny';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Prádelny', 'pradelny', null, 70, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'praní prádla') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'prádelna pro hotely') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'textil-odevy');
  select id into v_id from public.categories where path = 'textil-odevy/vyroba-obuvi';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Výroba obuvi', 'vyroba-obuvi', null, 80, false, null, null, null, null) returning id into v_id;
  end if;
  v_parent := (select id from public.categories where path = 'textil-odevy');
  select id into v_id from public.categories where path = 'textil-odevy/opravy-obuvi';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Opravy obuvi', 'opravy-obuvi', null, 90, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava bot') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'švec') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'textil-odevy');
  select id into v_id from public.categories where path = 'textil-odevy/pracovni-odevy';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Pracovní oděvy', 'pracovni-odevy', null, 100, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'montérky') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'potisk oblečení') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výšivka loga') on conflict do nothing;
  end if;
  v_parent := null;
  select id into v_id from public.categories where path = 'osobni-sluzby';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Osobní a ostatní služby', 'osobni-sluzby', 'Služby pro jednotlivce a rodiny: kadeřnictví, kosmetika, masáže a wellness, fotografové, svatební služby, hlídání dětí, péče o seniory a domácí asistence, vyklízení, likvidace pozůstalostí, pohřební služby a opravy spotřebičů a elektroniky. Poptejte službu a vyberte si z nabídek.', 200, false, 'user', 'Osobní a ostatní služby – poptávky a ověření dodavatelé', 'Služby pro jednotlivce a rodiny: kadeřnictví, kosmetika, masáže a wellness, fotografové, svatební služby, hlídání dětí, péče o seniory a domácí…', 'jine') returning id into v_id;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'osobní služby') on conflict do nothing;
    insert into public.category_keywords (category_id, keyword) values (v_id, 'služby') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'osobni-sluzby');
  select id into v_id from public.categories where path = 'osobni-sluzby/kadernictvi';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Kadeřnictví', 'kadernictvi', null, 10, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kadeřnice') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'účes na svatbu') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'osobni-sluzby');
  select id into v_id from public.categories where path = 'osobni-sluzby/kosmetika';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Kosmetika', 'kosmetika', null, 20, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'kosmetička') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'líčení') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'manikúra') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'nehty') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'osobni-sluzby');
  select id into v_id from public.categories where path = 'osobni-sluzby/masaze-wellness';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Masáže a wellness', 'masaze-wellness', null, 30, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'masáž') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'wellness') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'osobni-sluzby');
  select id into v_id from public.categories where path = 'osobni-sluzby/fotografove';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Fotografové', 'fotografove', null, 40, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'focení') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'fotograf') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'svatební fotograf') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'osobni-sluzby');
  select id into v_id from public.categories where path = 'osobni-sluzby/svatebni-sluzby';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Svatební služby', 'svatebni-sluzby', null, 50, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'DJ') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'svatba') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'svatební koordinátor') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'výzdoba svatby') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'osobni-sluzby');
  select id into v_id from public.categories where path = 'osobni-sluzby/hlidani-deti';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Hlídání dětí', 'hlidani-deti', null, 60, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'babysitting') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'chůva') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'osobni-sluzby');
  select id into v_id from public.categories where path = 'osobni-sluzby/pece-o-seniory';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Péče o seniory', 'pece-o-seniory', null, 70, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'doprovod seniora') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pečovatelka') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'senior') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'osobni-sluzby');
  select id into v_id from public.categories where path = 'osobni-sluzby/domaci-asistence';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Domácí asistence', 'domaci-asistence', null, 80, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'asistence') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pomoc v domácnosti') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'osobni-sluzby');
  select id into v_id from public.categories where path = 'osobni-sluzby/odvoz-vyklizeni';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Odvoz odpadu a vyklízení', 'odvoz-vyklizeni', null, 90, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'odvoz starého nábytku') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vyklízení') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'osobni-sluzby');
  select id into v_id from public.categories where path = 'osobni-sluzby/likvidace-pozustalosti';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Likvidace pozůstalostí', 'likvidace-pozustalosti', null, 100, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pozůstalost') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'vyklizení bytu po zesnulém') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'osobni-sluzby');
  select id into v_id from public.categories where path = 'osobni-sluzby/pohrebni-sluzby';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Pohřební služby', 'pohrebni-sluzby', null, 110, false, null, null, null, null) returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pohřeb') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'pohřební ústav') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'osobni-sluzby');
  select id into v_id from public.categories where path = 'osobni-sluzby/opravy-spotrebicu';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Opravy spotřebičů', 'opravy-spotrebicu', null, 120, false, null, null, null, 'elektro') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava lednice') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava myčky') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava pračky') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'servis spotřebičů') on conflict do nothing;
  end if;
  v_parent := (select id from public.categories where path = 'osobni-sluzby');
  select id into v_id from public.categories where path = 'osobni-sluzby/opravy-elektroniky';
  if v_id is null then
    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)
    values (v_parent, 'Opravy elektroniky', 'opravy-elektroniky', null, 130, false, null, null, null, 'elektro') returning id into v_id;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava mobilu') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava notebooku') on conflict do nothing;
    insert into public.category_synonyms (category_id, synonym) values (v_id, 'oprava televize') on conflict do nothing;
  end if;
end $$;

-- Vazba profesí (/remeslnici) na katalog – jen u existujících profesí.
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'auto-moto/automobilovy-prumysl' and p.slug = 'automobilovy-prumysl' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'stavebnictvi/rekonstrukce-bytu-domu' and p.slug = 'rekonstrukce-bytu' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'stavebnictvi/zednicke-prace' and p.slug = 'zednik' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'stavebnictvi/fasady-zatepleni' and p.slug = 'fasadnik' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'stavebnictvi/strechy' and p.slug = 'pokryvac' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'stavebnictvi/strechy' and p.slug = 'klempir' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'stavebnictvi/tesarske-konstrukce' and p.slug = 'tesar' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'remeslne-prace/instalateri' and p.slug = 'instalater' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'remeslne-prace/elektrikari' and p.slug = 'elektrikar' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'remeslne-prace/plynari' and p.slug = 'plynar' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'remeslne-prace/topenari' and p.slug = 'topenar' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'remeslne-prace/zamecnici' and p.slug = 'zamecnik' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'remeslne-prace/truhlari' and p.slug = 'truhlar' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'remeslne-prace/tesari' and p.slug = 'tesar' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'remeslne-prace/podlahari' and p.slug = 'podlahar' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'remeslne-prace/obkladaci' and p.slug = 'obkladac' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'remeslne-prace/maliri-naterace' and p.slug = 'malir' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'remeslne-prace/maliri-naterace' and p.slug = 'naterac' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'remeslne-prace/sadrokartonari' and p.slug = 'sadrokartonar' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'remeslne-prace/hodinovy-manzel' and p.slug = 'hodinovy-manzel' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'cisteni-uklid/uklid-domacnosti' and p.slug = 'uklid' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'cisteni-uklid/cisteni-fasad' and p.slug = 'cisteni-strech-fasad-dlazby' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'cisteni-uklid/cisteni-strech' and p.slug = 'cisteni-strech-fasad-dlazby' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'cisteni-uklid/cisteni-strech' and p.slug = 'renovace-exterieru' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'cisteni-uklid/cisteni-dlazeb' and p.slug = 'cisteni-strech-fasad-dlazby' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'elektro-energetika/elektroinstalace' and p.slug = 'elektrikar' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'elektro-energetika/fotovoltaika' and p.slug = 'fotovoltaika' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'drevo-nabytek-interiery/truhlarstvi' and p.slug = 'truhlar' on conflict do nothing;
insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p where c.path = 'zahrada-zemedelstvi/zahradnicke-sluzby' and p.slug = 'zahradnik' on conflict do nothing;

-- Dosavadní výběr profesí firem → specializace v katalogu (kraje z nastavení upozornění).
insert into public.provider_categories (company_id, category_id)
select distinct on (cp.company_id, x.category_id) cp.company_id, x.category_id
from public.company_professions cp
join lateral (select m.category_id from public.category_professions m join public.categories c on c.id = m.category_id
              where m.profession_slug = cp.profession_slug order by c.level desc, c.path limit 1) x on true
on conflict (company_id, category_id) do nothing;

-- Dosavadní průmysly firem → hlavní obor katalogu (jen záloha, když v kraji není specialista).
insert into public.provider_categories (company_id, category_id)
select distinct ci.company_id, c.id
from public.company_industries ci
join (values
  ('automobilovy-prumysl', 'auto-moto'),
  ('strojirensky-prumysl', 'strojirenstvi-prumysl'),
  ('elektrotechnicky-prumysl', 'elektro-energetika'),
  ('chemicky-prumysl', 'strojirenstvi-prumysl'),
  ('farmaceuticky-prumysl', 'zdravotnictvi-pece'),
  ('potravinarsky-prumysl', 'gastronomie'),
  ('textilni-a-odevni-prumysl', 'textil-odevy'),
  ('drevozpracujici-a-nabytkarsky-prumysl', 'drevo-nabytek-interiery'),
  ('papirensky-a-polygraficky-prumysl', 'reklama-marketing'),
  ('hutnictvi-a-kovovyroba', 'strojirenstvi-prumysl'),
  ('plastikarsky-a-gumarensky-prumysl', 'strojirenstvi-prumysl'),
  ('energetika', 'elektro-energetika'),
  ('stavebnictvi', 'stavebnictvi'),
  ('architektura-a-projektovani', 'stavebnictvi'),
  ('reality-a-sprava-nemovitosti', 'reality-sprava'),
  ('it-a-software', 'it-software'),
  ('telekomunikace', 'it-software'),
  ('reklamni-prumysl', 'reklama-marketing'),
  ('media-a-vydavatelstvi', 'reklama-marketing'),
  ('design-a-moda', 'textil-odevy'),
  ('doprava-a-logistika', 'doprava-logistika'),
  ('velkoobchod', 'obchod-dodavky'),
  ('maloobchod-a-e-shopy', 'obchod-dodavky'),
  ('gastronomie-a-hotelnictvi', 'gastronomie'),
  ('cestovni-ruch', 'cestovani-volny-cas'),
  ('finance-a-bankovnictvi', 'finance-pravo'),
  ('pojistovnictvi', 'finance-pravo'),
  ('ucetnictvi-a-dane', 'finance-pravo'),
  ('pravni-sluzby', 'finance-pravo'),
  ('poradenstvi-a-konzultace', 'finance-pravo'),
  ('zdravotnictvi', 'zdravotnictvi-pece'),
  ('socialni-sluzby', 'zdravotnictvi-pece'),
  ('zemedelstvi-a-lesnictvi', 'zahrada-zemedelstvi'),
  ('bezpecnostni-sluzby', 'bezpecnost-ochrana'),
  ('uklidove-a-facility-sluzby', 'cisteni-uklid'),
  ('sport-a-fitness', 'cestovani-volny-cas'),
  ('kosmetika-a-wellness', 'osobni-sluzby')
) m(industry, path) on m.industry = ci.industry_slug
join public.categories c on c.path = m.path
on conflict (company_id, category_id) do nothing;

-- Dosavadní poptávky → zařazení do katalogu podle pevné kategorie (nejobecnější kategorie s tímto zařazením).
with pick as (
  select distinct on (c.legacy_category) c.legacy_category, c.id from public.categories c
  where c.legacy_category is not null order by c.legacy_category, c.level, c.sort_order
)
insert into app.inquiry_categories (inquiry_id, category_id, is_primary, source)
select i.id, pick.id, true, 'auto' from app.inquiries i join pick on pick.legacy_category = i.category
where i.category_id is null
on conflict do nothing;
update app.inquiries i set category_id = ic.category_id from app.inquiry_categories ic
where ic.inquiry_id = i.id and ic.is_primary and i.category_id is null;

