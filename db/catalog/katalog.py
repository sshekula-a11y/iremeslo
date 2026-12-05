#!/usr/bin/env python3
"""
Katalog oborů a služeb iŘemeslo – jediný zdroj výchozích dat modulu katalogu.

  python3 db/catalog/katalog.py            → db/catalog/katalog.json (formát importu v /ssh/katalog)
                                             + db/migrations/074_catalog_seed.sql (výchozí naplnění)

Další obory, služby a úrovně se přidávají bez úprav kódu: v administraci /ssh/katalog (ručně, nebo
importem JSON/CSV ve stejném formátu jako katalog.json). Tento soubor slouží jen pro výchozí naplnění
a pro obnovu prázdné databáze (vývoj, testy).

Zápis položky: "Název" nebo "Název|slug" (vlastní slug), případně dict s klíči
  name, slug, syn (synonyma), kw (klíčová slova), legacy (pevná kategorie poptávek), prof (slugy profesí),
  featured, children (podřízené položky ve stejném zápisu), fields (pole formuláře).
"""
import json
import os
import re
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))


def slugify(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"\(.*?\)", "", s)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:80].rstrip("-")


# ---------------------------------------------------------------------------
# Pole formulářů (příklady ze zadání; další doplní administrátor)
# ---------------------------------------------------------------------------

F_VOZIDLO = [
    {"key": "znacka", "label": "Značka vozidla", "type": "text", "required": True, "sort_order": 10, "placeholder": "např. Škoda"},
    {"key": "model_rok", "label": "Model a rok výroby", "type": "text", "required": True, "sort_order": 20, "placeholder": "např. Octavia III, 2017"},
    {"key": "najeto_km", "label": "Najeté kilometry", "type": "number", "sort_order": 30, "validation": {"min": 0, "max": 3000000}},
    {"key": "pojizdne", "label": "Je vozidlo pojízdné?", "type": "select", "required": True, "sort_order": 40, "options": ["Ano", "Ne"]},
    {"key": "odtah", "label": "Potřebujete zajistit odtah?", "type": "select", "sort_order": 50, "options": ["Ano", "Ne"],
     "show_if": {"key": "pojizdne", "equals": ["Ne"]}, "required": True},
]

F_PREVODOVKA = [
    {"key": "typ_prevodovky", "label": "Typ převodovky", "type": "select", "required": True, "sort_order": 25,
     "options": ["DSG / S tronic", "CVT", "PowerShift", "Klasický automat (měnič)", "Nevím"]},
    {"key": "pocet_stupnu", "label": "Počet stupňů", "type": "select", "sort_order": 26, "options": ["6", "7", "8", "jiný / nevím"]},
    {"key": "projevy", "label": "Projevy závady", "type": "multiselect", "sort_order": 27,
     "options": ["Cukání při rozjezdu", "Prokluzování", "Nouzový režim", "Hluk", "Únik oleje", "Chybová hláška"]},
    {"key": "protokol", "label": "Diagnostický protokol nebo fotka chybové hlášky", "type": "file", "sort_order": 60,
     "help": "Nepovinné – nahrajte ho mezi fotky poptávky."},
]

F_FASADA = [
    {"key": "typ_objektu", "label": "Typ objektu", "type": "select", "required": True, "sort_order": 10,
     "options": ["Rodinný dům", "Bytový dům", "Komerční objekt", "Průmyslová hala", "Jiný"]},
    {"key": "plocha_m2", "label": "Plocha fasády (m²)", "type": "number", "required": True, "sort_order": 20, "validation": {"min": 1, "max": 200000}},
    {"key": "podlazi", "label": "Počet podlaží", "type": "number", "sort_order": 30, "validation": {"min": 1, "max": 60}},
    {"key": "povrch", "label": "Povrch fasády", "type": "select", "sort_order": 40,
     "options": ["Omítka", "Zateplení (ETICS)", "Obklad / cihla", "Kámen", "Plech", "Nevím"]},
    {"key": "fotky", "label": "Fotografie fasády", "type": "file", "required": True, "sort_order": 60,
     "help": "Bez fotek nejde čištění nacenit."},
]

F_UKLID = [
    {"key": "plocha_m2", "label": "Plocha k úklidu (m²)", "type": "number", "required": True, "sort_order": 10, "validation": {"min": 1, "max": 100000}},
    {"key": "frekvence", "label": "Jak často", "type": "select", "required": True, "sort_order": 20,
     "options": ["Jednorázově", "Týdně", "Každé 2 týdny", "Měsíčně", "Denně"]},
]

F_MALOVANI = [
    {"key": "mistnosti", "label": "Místnosti (název a plocha stěn)", "type": "text", "sort_order": 10, "repeatable": True,
     "placeholder": "např. obývák 45 m²", "help": "Každou místnost zadejte zvlášť."},
    {"key": "stav", "label": "Stav stěn", "type": "select", "sort_order": 20, "options": ["Dobrý", "Praskliny", "Plíseň", "Stará malba se odlupuje"]},
]

F_WEB = [
    {"key": "typ_webu", "label": "Typ webu", "type": "select", "required": True, "sort_order": 10,
     "options": ["Prezentační web", "E-shop", "Webová aplikace", "Úprava stávajícího webu"]},
    {"key": "stranky", "label": "Přibližný počet stránek", "type": "number", "sort_order": 20, "validation": {"min": 1, "max": 10000}},
    {"key": "spusteni", "label": "Požadované spuštění", "type": "date", "sort_order": 30},
]

# ---------------------------------------------------------------------------
# Strom: 20 hlavních oborů ze zadání
# ---------------------------------------------------------------------------

OBORY = [
    {
        "name": "Auto-moto a doprava vozidel", "slug": "auto-moto", "icon": "car", "legacy": "auto",
        "description": "Servis, opravy a péče o osobní, užitková i nákladní vozidla a motocykly: autoservisy a diagnostika, "
                       "opravy motorů a automatických převodovek, karosářské a lakýrnické práce, pneuservisy, detailing, "
                       "autoskla, STK, odtahy i náhradní díly. Zadejte poptávku a nabídky pošlou specializované dílny z vašeho kraje.",
        "kw": ["auto", "vůz", "automobil", "servis auta"],
        "children": [
            {"name": "Automobilový průmysl a výroba vozidel", "slug": "automobilovy-prumysl", "prof": ["automobilovy-prumysl"]},
            {"name": "Autoservisy a automechanici", "slug": "autoservisy", "syn": ["autoopravna", "automechanik", "servis vozidel", "oprava auta"],
             "fields": F_VOZIDLO, "featured": True,
             "children": [
                 {"name": "Pravidelný servis a údržba", "slug": "pravidelny-servis", "syn": ["výměna oleje", "servisní prohlídka"]},
                 {"name": "Brzdy a podvozek", "slug": "brzdy-podvozek", "syn": ["výměna brzd", "tlumiče", "brzdové destičky"]},
                 {"name": "Klimatizace vozidel", "slug": "klimatizace-vozidel", "syn": ["plnění klimatizace auta", "autoklimatizace"]},
             ]},
            {"name": "Autoklempíři a karosářské práce", "slug": "karosarske-prace", "syn": ["autoklempíř", "karosář", "oprava karoserie", "promáčklina"]},
            {"name": "Autolakýrníci a lakovny", "slug": "autolakovny", "syn": ["autolakýrník", "lakování auta", "lakovna"]},
            {"name": "Autodetailing a renovace vozidel", "slug": "autodetailing", "syn": ["detailing", "leštění laku", "keramická ochrana laku"]},
            {"name": "Automyčky a ruční mytí", "slug": "automycky", "syn": ["myčka", "ruční mytí auta"]},
            {"name": "Čištění interiérů vozidel a tepování", "slug": "cisteni-interieru-vozidel", "syn": ["tepování auta", "čištění sedaček auta"]},
            {"name": "Pneuservisy a geometrie", "slug": "pneuservisy", "syn": ["přezutí", "pneuservis", "geometrie kol", "výměna pneumatik"]},
            {"name": "Diagnostika vozidel", "slug": "diagnostika-vozidel", "syn": ["diagnostika auta", "chybová hláška auta", "check engine"]},
            {"name": "Opravy motorů a převodovek", "slug": "opravy-motoru-prevodovek", "syn": ["oprava motoru", "generálka motoru", "rozvody", "spojka"]},
            {"name": "Opravy automatických převodovek (DSG, CVT, PowerShift aj.)", "slug": "automaticke-prevodovky",
             "syn": ["automatická převodovka", "automat", "oprava automatu", "převodovka automat"],
             "kw": ["DSG", "CVT", "PowerShift", "S tronic", "mechatronika"],
             "fields": F_VOZIDLO + F_PREVODOVKA, "featured": True,
             "children": [
                 {"name": "Oprava a repase převodovky DSG", "slug": "oprava-dsg", "syn": ["DSG", "repase DSG", "oprava DSG", "mechatronika DSG", "spojka DSG"],
                  "kw": ["DSG7", "DSG6", "DQ200", "DQ250", "DQ381"]},
                 {"name": "Oprava převodovky CVT", "slug": "oprava-cvt", "syn": ["CVT", "multitronic", "variátor"]},
                 {"name": "Oprava převodovky PowerShift", "slug": "oprava-powershift", "syn": ["PowerShift", "Ford PowerShift"]},
                 {"name": "Výměna oleje v automatické převodovce", "slug": "vymena-oleje-automat", "syn": ["olej DSG", "výměna oleje v automatu", "proplach převodovky"]},
             ]},
            {"name": "Autoelektrikáři a autoelektronika", "slug": "autoelektrikari", "syn": ["autoelektrikář", "autoelektrika", "elektrika auta"]},
            {"name": "Autoskla a opravy čelních skel", "slug": "autoskla", "syn": ["čelní sklo", "výměna čelního skla", "oprava kamínku"]},
            {"name": "STK a měření emisí", "slug": "stk-emise", "syn": ["STK", "emise", "technická kontrola"]},
            {"name": "Prodej automobilů a autobazary", "slug": "prodej-automobilu", "syn": ["autobazar", "prodej auta", "výkup aut"]},
            {"name": "Půjčovny vozidel", "slug": "pujcovny-vozidel", "syn": ["půjčovna aut", "pronájem auta", "půjčovna dodávek"]},
            {"name": "Motocykly a motoservisy", "slug": "motoservisy", "syn": ["motoservis", "oprava motorky", "motocykl"]},
            {"name": "Nákladní vozidla a servisy", "slug": "nakladni-vozidla", "syn": ["servis kamionů", "nákladní auto", "truck servis"]},
            {"name": "Odtahové služby a asistence", "slug": "odtahove-sluzby", "syn": ["odtah", "odtahovka", "asistence na cestě"]},
            {"name": "Náhradní díly a příslušenství", "slug": "nahradni-dily-auto", "syn": ["autodíly", "náhradní díly na auto"]},
        ],
    },
    {
        "name": "Stavebnictví a rekonstrukce", "slug": "stavebnictvi", "icon": "building", "legacy": "zednicke",
        "description": "Stavby a rekonstrukce od základů po střechu: stavební firmy a generální dodavatelé, novostavby, "
                       "rekonstrukce bytů a domů, zednické a betonářské práce, demolice, zemní práce, fasády a zateplení, "
                       "střechy, hydroizolace, ploty, dlažby, terasy i bazény. Popište stavbu a porovnejte nabídky ověřených firem.",
        "kw": ["stavba", "stavební práce", "rekonstrukce"],
        "children": [
            {"name": "Stavební firmy a generální dodavatelé", "slug": "stavebni-firmy", "syn": ["stavební firma", "generální dodavatel", "stavba na klíč"]},
            {"name": "Novostavby rodinných a bytových domů", "slug": "novostavby", "syn": ["stavba domu", "rodinný dům na klíč", "novostavba"]},
            {"name": "Rekonstrukce bytů a domů", "slug": "rekonstrukce-bytu-domu", "prof": ["rekonstrukce-bytu"], "featured": True,
             "syn": ["rekonstrukce bytu", "rekonstrukce koupelny", "rekonstrukce domu", "přestavba", "bytové jádro"],
             "children": [
                 {"name": "Rekonstrukce koupelny", "slug": "rekonstrukce-koupelny", "syn": ["koupelna", "nová koupelna"]},
                 {"name": "Rekonstrukce bytového jádra", "slug": "bytove-jadro", "syn": ["umakart", "bytové jádro"]},
                 {"name": "Rekonstrukce kuchyně", "slug": "rekonstrukce-kuchyne"},
             ]},
            {"name": "Hrubé stavby a zednické práce", "slug": "zednicke-prace", "prof": ["zednik"], "syn": ["zedník", "zdění", "omítky", "hrubá stavba", "příčky"]},
            {"name": "Betonářské a železobetonové konstrukce", "slug": "betonarske-prace", "syn": ["betonování", "železobeton", "betonář"]},
            {"name": "Demolice a bourací práce", "slug": "demolice", "syn": ["bourání", "demolice domu", "bourací práce"]},
            {"name": "Zemní a výkopové práce", "slug": "zemni-prace", "syn": ["výkopy", "bagr", "výkopové práce", "terénní úpravy"]},
            {"name": "Základy a základové desky", "slug": "zaklady", "syn": ["základová deska", "základy domu"]},
            {"name": "Fasády a zateplení budov", "slug": "fasady-zatepleni", "legacy": "fasady", "prof": ["fasadnik"],
             "syn": ["zateplení", "fasáda", "fasádník", "zateplení domu", "ETICS"], "featured": True},
            {"name": "Střechy, pokrývači a klempíři", "slug": "strechy", "legacy": "strechy", "prof": ["pokryvac", "klempir"], "featured": True,
             "syn": ["pokrývač", "klempíř", "střecha", "oprava střechy", "nová střecha", "okapy"],
             "children": [
                 {"name": "Pokrývačské práce", "slug": "pokryvacske-prace", "syn": ["pokrývač", "krytina", "tašky"]},
                 {"name": "Klempířské práce", "slug": "klempirske-prace", "syn": ["klempíř", "okapy", "oplechování", "svody"]},
                 {"name": "Ploché střechy", "slug": "ploche-strechy", "syn": ["plochá střecha", "hydroizolace střechy", "fólie"]},
             ]},
            {"name": "Tesařské konstrukce", "slug": "tesarske-konstrukce", "legacy": "tesarske", "prof": ["tesar"], "syn": ["krov", "tesař", "dřevěná konstrukce"]},
            {"name": "Komíny a kominické práce", "slug": "kominy", "syn": ["kominík", "komín", "revize komínu", "vložkování komínu"]},
            {"name": "Hydroizolace a sanace vlhkosti", "slug": "hydroizolace", "syn": ["vlhké zdivo", "sanace vlhkosti", "izolace spodní stavby", "podřezání zdiva"]},
            {"name": "Ploty, brány a oplocení", "slug": "ploty-brany", "syn": ["plot", "oplocení", "brána", "posuvná brána"]},
            {"name": "Zámkové dlažby a venkovní plochy", "slug": "zamkove-dlazby", "syn": ["dlažba", "zámková dlažba", "pokládka dlažby", "příjezdová cesta"]},
            {"name": "Asfaltování a komunikace", "slug": "asfaltovani", "syn": ["asfalt", "silnice", "komunikace"]},
            {"name": "Chodníky a parkoviště", "slug": "chodniky-parkoviste", "syn": ["chodník", "parkoviště"]},
            {"name": "Bazény, pergoly a terasy", "slug": "bazeny-pergoly-terasy", "syn": ["bazén", "pergola", "terasa", "dřevěná terasa", "zastřešení terasy"]},
        ],
    },
    {
        "name": "Řemeslné práce", "slug": "remeslne-prace", "icon": "hammer", "legacy": "jine",
        "description": "Řemeslníci pro domácnosti i firmy: instalatéři, elektrikáři, plynaři, topenáři, zámečníci, svářeči, "
                       "truhláři, tesaři, podlaháři, obkladači, malíři a natěrači, sádrokartonáři, sklenáři, čalouníci "
                       "i hodinoví manželé na drobné opravy. Poptávku pošleme řemeslníkům s ověřeným IČO z vašeho okolí.",
        "kw": ["řemeslník", "oprava", "montáž"],
        "children": [
            {"name": "Instalatéři a voda", "slug": "instalateri", "legacy": "instalace", "prof": ["instalater"], "featured": True,
             "syn": ["instalatér", "vodoinstalace", "kapající kohoutek", "ucpaný odpad", "výměna baterie", "bojler"]},
            {"name": "Elektrikáři", "slug": "elektrikari", "legacy": "elektro", "prof": ["elektrikar"], "featured": True,
             "syn": ["elektrikář", "elektrika", "zásuvka", "jistič", "světla", "elektroinstalace"]},
            {"name": "Plynaři", "slug": "plynari", "legacy": "instalace", "prof": ["plynar"], "syn": ["plynař", "plynový kotel", "revize plynu", "plynoinstalace"]},
            {"name": "Topenáři", "slug": "topenari", "legacy": "instalace", "prof": ["topenar"], "syn": ["topenář", "topení", "radiátory", "kotel", "podlahové topení"]},
            {"name": "Zámečníci", "slug": "zamecnici", "prof": ["zamecnik"], "syn": ["zámečník", "otevření dveří", "výměna zámku", "zabouchnuté dveře"]},
            {"name": "Svářeči", "slug": "svareci", "syn": ["svářeč", "svařování", "svaření"]},
            {"name": "Truhláři", "slug": "truhlari", "legacy": "tesarske", "prof": ["truhlar"], "syn": ["truhlář", "nábytek na míru", "kuchyňská linka"]},
            {"name": "Tesaři", "slug": "tesari", "legacy": "tesarske", "prof": ["tesar"], "syn": ["tesař", "krov", "pergola"]},
            {"name": "Podlaháři", "slug": "podlahari", "legacy": "podlahy", "prof": ["podlahar"], "syn": ["podlahář", "plovoucí podlaha", "vinyl", "broušení parket", "lino"]},
            {"name": "Obkladači", "slug": "obkladaci", "legacy": "obklady", "prof": ["obkladac"], "syn": ["obkladač", "obklady", "dlažba v koupelně", "pokládka dlaždic"]},
            {"name": "Malíři a natěrači", "slug": "maliri-naterace", "legacy": "malovani", "prof": ["malir", "naterac"], "featured": True,
             "syn": ["malíř", "natěrač", "malování", "výmalba", "vymalovat byt", "nátěr"],
             "fields": F_MALOVANI,
             "children": [
                 {"name": "Malování interiérů", "slug": "malovani-interieru", "syn": ["vymalování bytu", "malování pokoje"]},
                 {"name": "Natěračské práce", "slug": "naterace", "syn": ["nátěr oken", "nátěr plotu", "nátěr střechy", "natírání"]},
                 {"name": "Dekorativní stěrky a tapetování", "slug": "sterky-tapetovani", "syn": ["tapety", "stěrky", "benátský štuk"]},
             ]},
            {"name": "Sádrokartonáři", "slug": "sadrokartonari", "legacy": "zednicke", "prof": ["sadrokartonar"], "syn": ["sádrokarton", "SDK", "podhled", "příčka ze sádrokartonu"]},
            {"name": "Sklenáři", "slug": "sklenari", "syn": ["sklenář", "výměna skla", "zasklení", "skleněné zábradlí"]},
            {"name": "Čalouníci", "slug": "calounici", "syn": ["čalouník", "přečalounění", "čalounění sedačky"]},
            {"name": "Montážní a servisní práce", "slug": "montazni-prace", "syn": ["montáž", "montáž nábytku", "servis"]},
            {"name": "Hodinoví manželé", "slug": "hodinovy-manzel", "prof": ["hodinovy-manzel"], "syn": ["hodinový manžel", "drobné opravy", "údržbář"]},
            {"name": "Opravy domácností", "slug": "opravy-domacnosti", "syn": ["opravy v domácnosti", "drobné opravy"]},
        ],
    },
    {
        "name": "Čištění, úklid a údržba", "slug": "cisteni-uklid", "icon": "sparkles", "legacy": "uklid",
        "description": "Úklid domácností, kanceláří a bytových domů, průmyslový úklid, mytí oken, čištění koberců, fasád, "
                       "střech, dlažeb a fotovoltaiky, tlakové čištění, odstraňování graffiti, deratizace, výškové práce "
                       "i správa a údržba objektů. Jednorázově i pravidelně – zadejte rozsah a firmy vám pošlou cenu.",
        "kw": ["úklid", "čištění", "mytí", "uklízečka"],
        "children": [
            {"name": "Úklid domácností a bytů", "slug": "uklid-domacnosti", "prof": ["uklid"], "fields": F_UKLID, "featured": True,
             "syn": ["úklid bytu", "uklízečka", "pravidelný úklid", "generální úklid"],
             "children": [
                 {"name": "Úklid po stavbě a rekonstrukci", "slug": "uklid-po-stavbe", "syn": ["úklid po malování", "úklid po rekonstrukci", "postavební úklid"]},
                 {"name": "Úklid po stěhování", "slug": "uklid-po-stehovani"},
             ]},
            {"name": "Úklid kanceláří a komerčních prostor", "slug": "uklid-kancelari", "fields": F_UKLID, "syn": ["úklid kanceláře", "úklid firmy", "úklid obchodu"]},
            {"name": "Úklid bytových domů a SVJ", "slug": "uklid-bytovych-domu", "fields": F_UKLID, "syn": ["úklid společných prostor", "úklid SVJ", "úklid schodiště"]},
            {"name": "Průmyslový úklid", "slug": "prumyslovy-uklid", "syn": ["úklid hal", "úklid výroby"]},
            {"name": "Čištění a mytí fasád", "slug": "cisteni-fasad", "legacy": "cisteni", "prof": ["cisteni-strech-fasad-dlazby"], "fields": F_FASADA, "featured": True,
             "syn": ["mytí fasády", "čištění fasády", "zelená fasáda", "řasa na fasádě", "nátěr fasády proti řasám"]},
            {"name": "Čištění a renovace střech", "slug": "cisteni-strech", "legacy": "cisteni", "prof": ["cisteni-strech-fasad-dlazby", "renovace-exterieru"],
             "syn": ["mech na střeše", "čištění střechy", "nátěr střechy", "renovace střechy"]},
            {"name": "Čištění dlažeb a zpevněných ploch", "slug": "cisteni-dlazeb", "legacy": "cisteni", "prof": ["cisteni-strech-fasad-dlazby"],
             "syn": ["čištění dlažby", "čištění zámkové dlažby", "impregnace dlažby"]},
            {"name": "Čištění koberců a čalounění", "slug": "cisteni-kobercu", "syn": ["tepování", "tepování koberců", "čištění sedačky", "čištění matrace"]},
            {"name": "Mytí oken a výloh", "slug": "myti-oken", "syn": ["mytí oken", "umytí oken", "mytí výloh"]},
            {"name": "Čištění solárních panelů a fotovoltaiky", "slug": "cisteni-fotovoltaiky", "syn": ["mytí panelů", "čištění FVE", "čištění solárů"]},
            {"name": "Čištění kanalizací a potrubí", "slug": "cisteni-kanalizace", "syn": ["ucpaná kanalizace", "krtkování", "čištění odpadu", "kamera do potrubí"]},
            {"name": "Tlakové a vysokotlaké čištění", "slug": "tlakove-cisteni", "syn": ["wapka", "vysokotlaké mytí", "tlakové mytí"]},
            {"name": "Odstraňování graffiti", "slug": "odstranovani-graffiti", "syn": ["graffiti", "antigraffiti"]},
            {"name": "Dezinfekce, dezinsekce a deratizace", "slug": "ddd", "syn": ["deratizace", "dezinsekce", "štěnice", "švábi", "myši", "potkani"]},
            {"name": "Výškové práce", "slug": "vyskove-prace", "syn": ["horolezecké práce", "práce ve výškách", "lezci"]},
            {"name": "Správa a údržba objektů", "slug": "udrzba-objektu", "syn": ["údržba budov", "správce objektu"]},
            {"name": "Údržba společných prostor", "slug": "udrzba-spolecnych-prostor"},
            {"name": "Odvoz odpadu a vyklízení", "slug": "vyklizeni", "syn": ["vyklízení bytu", "odvoz nábytku", "kontejner", "vyklizení sklepa"]},
        ],
    },
    {
        "name": "Elektro a energetika", "slug": "elektro-energetika", "icon": "zap", "legacy": "elektro",
        "description": "Elektroinstalace a revize, fotovoltaické elektrárny, bateriová úložiště, tepelná čerpadla, klimatizace, "
                       "rekuperace, nabíjecí stanice pro elektromobily, hromosvody, záložní zdroje i energetické audity "
                       "a průmyslová energetika. Zadejte poptávku a nabídky pošlou certifikované firmy z vašeho kraje.",
        "kw": ["elektro", "energie", "úspora energie"],
        "children": [
            {"name": "Elektroinstalace a opravy", "slug": "elektroinstalace", "prof": ["elektrikar"], "syn": ["elektroinstalace", "elektrikář", "nové rozvody", "rozvaděč"]},
            {"name": "Revize elektroinstalací", "slug": "revize-elektro", "syn": ["revize elektro", "revizní technik", "revizní zpráva"]},
            {"name": "Fotovoltaické elektrárny", "slug": "fotovoltaika", "prof": ["fotovoltaika"], "featured": True,
             "syn": ["fotovoltaika", "FVE", "solární panely", "solární elektrárna", "panely na střechu"]},
            {"name": "Solární termické systémy", "slug": "solarni-ohrev", "syn": ["solární ohřev vody", "solární kolektory"]},
            {"name": "Tepelná čerpadla", "slug": "tepelna-cerpadla", "legacy": "instalace", "featured": True, "syn": ["tepelné čerpadlo", "TČ", "vzduch voda"]},
            {"name": "Klimatizace", "slug": "klimatizace", "syn": ["klimatizace", "klima", "split", "montáž klimatizace"]},
            {"name": "Vzduchotechnika a rekuperace", "slug": "vzduchotechnika", "syn": ["rekuperace", "VZT", "větrání"]},
            {"name": "Nabíjecí stanice pro elektromobily", "slug": "nabijeci-stanice", "syn": ["wallbox", "nabíječka elektromobilu", "nabíjecí stanice"]},
            {"name": "Energetické audity a poradenství", "slug": "energeticke-audity", "syn": ["energetický audit", "energetický poradce"]},
            {"name": "Hromosvody", "slug": "hromosvody", "syn": ["hromosvod", "bleskosvod", "revize hromosvodu"]},
            {"name": "Záložní zdroje a generátory", "slug": "zalozni-zdroje", "syn": ["UPS", "elektrocentrála", "generátor"]},
            {"name": "Bateriová úložiště", "slug": "bateriova-uloziste", "syn": ["baterie k FVE", "domácí baterie", "akumulace"]},
            {"name": "Průmyslová energetika", "slug": "prumyslova-energetika", "syn": ["trafostanice", "VN", "kompenzace"]},
        ],
    },
    {
        "name": "Strojírenství a průmysl", "slug": "strojirenstvi-prumysl", "icon": "factory", "legacy": "jine",
        "description": "Strojírenská výroba a kovovýroba na zakázku: CNC obrábění, soustružení, frézování, broušení, laserové "
                       "a plazmové řezání, ohýbání plechů, svařování, ocelové konstrukce, povrchové úpravy, práškové lakování, "
                       "galvanizace, automatizace a robotika i servis a údržba výrobních linek. Poptejte výrobu podle výkresu.",
        "kw": ["výroba", "strojírenství", "výkres", "zakázková výroba"],
        "children": [
            {"name": "Strojírenská výroba", "slug": "strojirenska-vyroba"},
            {"name": "CNC obrábění", "slug": "cnc-obrabeni", "syn": ["CNC", "obrábění", "kusová výroba"]},
            {"name": "Kovovýroba", "slug": "kovovyroba", "syn": ["kovovýroba", "zámečnická výroba", "zábradlí", "schodiště z oceli"]},
            {"name": "Soustružení a frézování", "slug": "soustruzeni-frezovani", "syn": ["soustružení", "frézování"]},
            {"name": "Broušení", "slug": "brouseni"},
            {"name": "Laserové a plazmové řezání", "slug": "laserove-rezani", "syn": ["laser", "řezání laserem", "plazma", "vodní paprsek"]},
            {"name": "Ohýbání plechů", "slug": "ohybani-plechu", "syn": ["ohraňování", "ohýbání"]},
            {"name": "Svařování a svařovací práce", "slug": "svarovani", "syn": ["svařování", "svářeč", "svařování hliníku", "TIG", "MIG"]},
            {"name": "Slévárny", "slug": "slevarny", "syn": ["odlitky", "slévárna"]},
            {"name": "Výroba ocelových konstrukcí", "slug": "ocelove-konstrukce", "syn": ["ocelová konstrukce", "ocelová hala", "přístřešek"]},
            {"name": "Povrchové úpravy", "slug": "povrchove-upravy", "syn": ["tryskání", "pískování", "zinkování"]},
            {"name": "Práškové lakování", "slug": "praskove-lakovani", "syn": ["komaxit", "práškové barvy"]},
            {"name": "Galvanizace", "slug": "galvanizace", "syn": ["galvanické zinkování", "chromování", "niklování"]},
            {"name": "Průmyslová automatizace a robotika", "slug": "automatizace-robotika", "syn": ["PLC", "robot", "automatizace výroby"]},
            {"name": "Výroba a montáž strojů", "slug": "vyroba-stroju", "syn": ["jednoúčelové stroje", "montáž strojů"]},
            {"name": "Servis průmyslových strojů", "slug": "servis-stroju", "syn": ["oprava strojů", "servis CNC"]},
            {"name": "Údržba výrobních linek", "slug": "udrzba-linek", "syn": ["údržba výroby", "preventivní údržba"]},
            {"name": "Průmyslové čištění", "slug": "prumyslove-cisteni", "syn": ["čištění strojů", "suchý led", "čištění nádrží"]},
        ],
    },
    {
        "name": "Doprava, logistika a skladování", "slug": "doprava-logistika", "icon": "truck", "legacy": "jine",
        "description": "Přeprava zboží i osob a logistické služby: nákladní, dodávková a mezinárodní doprava, stěhování, "
                       "kurýři, kontejnery, přeprava stavebních materiálů, jeřáby a manipulační technika, skladování "
                       "a zásobování. Zadejte trasu, termín a náklad – dopravci vám pošlou nabídku.",
        "kw": ["doprava", "přeprava", "převoz", "logistika"],
        "children": [
            {"name": "Nákladní doprava", "slug": "nakladni-doprava", "syn": ["kamion", "přeprava zboží", "paletová přeprava"]},
            {"name": "Mezinárodní a vnitrostátní doprava", "slug": "mezinarodni-doprava", "syn": ["mezinárodní přeprava", "spedice"]},
            {"name": "Dodávková doprava", "slug": "dodavkova-doprava", "syn": ["dodávka", "převoz dodávkou", "malý převoz"]},
            {"name": "Stěhovací služby", "slug": "stehovani", "featured": True, "syn": ["stěhování", "stěhováci", "stěhování bytu", "stěhování firmy", "stěhování klavíru"]},
            {"name": "Kurýrní a zásilkové služby", "slug": "kuryri", "syn": ["kurýr", "expresní doručení"]},
            {"name": "Přeprava osob a autobusová doprava", "slug": "preprava-osob", "syn": ["autobus", "minibus", "zájezdová doprava", "taxi"]},
            {"name": "Kontejnerová doprava", "slug": "kontejnery", "syn": ["kontejner na odpad", "přistavení kontejneru"]},
            {"name": "Přeprava stavebních materiálů", "slug": "preprava-materialu", "syn": ["dovoz písku", "dovoz štěrku", "sklápěčka"]},
            {"name": "Jeřábnické práce", "slug": "jerabnicke-prace", "syn": ["jeřáb", "autojeřáb", "hydraulická ruka"]},
            {"name": "Manipulační technika", "slug": "manipulacni-technika", "syn": ["vysokozdvižný vozík", "plošina", "pronájem plošiny"]},
            {"name": "Skladování", "slug": "skladovani", "syn": ["sklad", "pronájem skladu", "uskladnění"]},
            {"name": "Logistika a zásobování", "slug": "logistika", "syn": ["fulfillment", "zásobování"]},
        ],
    },
    {
        "name": "Dřevo, nábytek a interiéry", "slug": "drevo-nabytek-interiery", "icon": "armchair", "legacy": "tesarske",
        "description": "Nábytek a interiéry na míru: truhlářství, kuchyně, vestavěné skříně, čalounictví, dveře a okna, "
                       "dřevostavby, dřevěné podlahy, renovace nábytku, palety, zpracování dřeva i interiérový design. "
                       "Přiložte rozměry nebo nákres a porovnejte nabídky truhlářů a výrobců z vašeho kraje.",
        "kw": ["nábytek", "dřevo", "interiér", "na míru"],
        "children": [
            {"name": "Truhlářství", "slug": "truhlarstvi", "prof": ["truhlar"], "syn": ["truhlář", "truhlárna"]},
            {"name": "Výroba nábytku", "slug": "vyroba-nabytku", "syn": ["nábytek na míru", "výroba nábytku"]},
            {"name": "Kuchyně na míru", "slug": "kuchyne-na-miru", "featured": True, "syn": ["kuchyňská linka", "kuchyň na míru", "nová kuchyň"]},
            {"name": "Vestavěné skříně", "slug": "vestavene-skrine", "syn": ["vestavěná skříň", "šatní skříň", "posuvné dveře skříně"]},
            {"name": "Čalounictví", "slug": "calounictvi", "syn": ["čalouník", "přečalounění"]},
            {"name": "Výroba dveří a oken", "slug": "dvere-okna", "syn": ["okna", "dveře", "plastová okna", "eurookna", "výměna oken"]},
            {"name": "Dřevostavby", "slug": "drevostavby", "syn": ["dřevostavba", "montovaný dům", "srub"]},
            {"name": "Podlahy a dřevěné podlahy", "slug": "drevene-podlahy", "legacy": "podlahy", "syn": ["parkety", "masivní podlaha", "renovace parket"]},
            {"name": "Renovace nábytku", "slug": "renovace-nabytku", "syn": ["oprava nábytku", "renovace starožitností"]},
            {"name": "Palety a obaly", "slug": "palety-obaly", "syn": ["palety", "dřevěné obaly", "bedny"]},
            {"name": "Pily a zpracování dřeva", "slug": "zpracovani-dreva", "syn": ["pila", "řezivo", "hranoly"]},
            {"name": "Interiérový design", "slug": "interierovy-design", "syn": ["návrh interiéru", "bytový designér", "vizualizace interiéru"]},
        ],
    },
    {
        "name": "Zahrada a zemědělství", "slug": "zahrada-zemedelstvi", "icon": "trees", "legacy": "zahrada",
        "description": "Zahradnické služby od návrhu po údržbu: realizace zahrad, sekání trávy, kácení a ošetření stromů, "
                       "výsadba zeleně, zavlažovací systémy, odvoz bioodpadu, ale i zemědělské služby, lesnictví "
                       "a zemědělská technika. Popište pozemek a práce – zahradníci z okolí vám pošlou cenu.",
        "kw": ["zahrada", "pozemek", "zeleň"],
        "children": [
            {"name": "Zahradnické služby", "slug": "zahradnicke-sluzby", "prof": ["zahradnik"], "syn": ["zahradník", "zahradnické práce"]},
            {"name": "Realizace a návrhy zahrad", "slug": "realizace-zahrad", "syn": ["návrh zahrady", "zahradní architekt", "realizace zahrady"]},
            {"name": "Údržba zahrad", "slug": "udrzba-zahrad", "syn": ["údržba zahrady", "stříhání živého plotu", "prořez"]},
            {"name": "Sekání trávy", "slug": "sekani-travy", "featured": True, "syn": ["sekání trávníku", "posekat trávu", "mulčování"]},
            {"name": "Kácení stromů a arboristika", "slug": "kaceni-stromu", "syn": ["kácení", "arborista", "rizikové kácení", "frézování pařezů", "ořez stromů"]},
            {"name": "Výsadba stromů a zeleně", "slug": "vysadba", "syn": ["výsadba", "živý plot", "trávník", "pokládka trávníku"]},
            {"name": "Zavlažovací systémy", "slug": "zavlazovani", "syn": ["závlaha", "automatické zavlažování", "kapková závlaha"]},
            {"name": "Zemědělské služby", "slug": "zemedelske-sluzby", "syn": ["orba", "sklizeň", "lisování balíků"]},
            {"name": "Rostlinná a živočišná výroba", "slug": "rostlinna-zivocisna-vyroba"},
            {"name": "Lesnictví", "slug": "lesnictvi", "syn": ["těžba dřeva", "lesní práce", "výsadba lesa"]},
            {"name": "Zemědělská technika", "slug": "zemedelska-technika", "syn": ["traktor", "servis traktorů"]},
            {"name": "Odvoz bioodpadu", "slug": "odvoz-bioodpadu", "syn": ["odvoz větví", "štěpkování", "bioodpad"]},
        ],
    },
    {
        "name": "Reality a správa nemovitostí", "slug": "reality-sprava", "icon": "home", "legacy": "jine",
        "description": "Služby kolem nemovitostí: realitní kanceláře, prodej a pronájem, odhady, správa bytových domů a SVJ, "
                       "správa komerčních objektů, facility management, energetické průkazy, technické inspekce, "
                       "projektování, architektura a stavební dozor. Porovnejte nabídky odborníků na jednom místě.",
        "kw": ["nemovitost", "byt", "dům", "SVJ"],
        "children": [
            {"name": "Realitní kanceláře", "slug": "realitni-kancelare", "syn": ["realitka", "makléř", "realitní makléř"]},
            {"name": "Prodej a pronájem nemovitostí", "slug": "prodej-pronajem", "syn": ["prodej bytu", "pronájem bytu"]},
            {"name": "Odhady nemovitostí", "slug": "odhady", "syn": ["odhad ceny", "znalecký posudek", "odhadce"]},
            {"name": "Správa bytových domů a SVJ", "slug": "sprava-svj", "syn": ["správa SVJ", "správce domu", "družstvo"]},
            {"name": "Správa komerčních objektů", "slug": "sprava-komercnich-objektu"},
            {"name": "Facility management", "slug": "facility-management"},
            {"name": "Údržba nemovitostí", "slug": "udrzba-nemovitosti"},
            {"name": "Energetické průkazy budov", "slug": "energeticke-prukazy", "syn": ["PENB", "průkaz energetické náročnosti"]},
            {"name": "Technické inspekce budov", "slug": "technicke-inspekce", "syn": ["kontrola stavu domu", "prohlídka před koupí"]},
            {"name": "Projektování a architektura", "slug": "projektovani", "syn": ["architekt", "projektant", "projekt domu", "stavební povolení"]},
            {"name": "Stavební dozor", "slug": "stavebni-dozor", "syn": ["TDI", "technický dozor investora"]},
        ],
    },
    {
        "name": "IT, software a technologie", "slug": "it-software", "icon": "laptop", "legacy": "jine",
        "description": "Vývoj webů, e-shopů, mobilních aplikací a software na míru, AI a automatizace procesů, IT servis "
                       "a podpora, správa serverů a sítí, kybernetická bezpečnost, hosting a cloud, telekomunikace "
                       "i integrace systémů. Popište zadání a porovnejte nabídky vývojářů a IT firem.",
        "kw": ["IT", "software", "počítač", "web"],
        "children": [
            {"name": "Vývoj webových stránek", "slug": "weby", "fields": F_WEB, "featured": True, "syn": ["webové stránky", "tvorba webu", "web na míru", "WordPress"]},
            {"name": "Vývoj e-shopů", "slug": "eshopy", "fields": F_WEB, "syn": ["e-shop", "eshop", "Shoptet", "internetový obchod"]},
            {"name": "Vývoj mobilních aplikací", "slug": "mobilni-aplikace", "syn": ["aplikace", "Android", "iOS", "appka"]},
            {"name": "Vývoj softwaru", "slug": "vyvoj-softwaru", "syn": ["software na míru", "programátor", "informační systém"]},
            {"name": "AI a automatizace procesů", "slug": "ai-automatizace", "syn": ["umělá inteligence", "chatbot", "automatizace"]},
            {"name": "IT servis a podpora", "slug": "it-servis", "syn": ["správa IT", "IT podpora", "helpdesk"]},
            {"name": "Správa serverů a sítí", "slug": "servery-site", "syn": ["síť", "wifi", "server", "kabeláž"]},
            {"name": "Kybernetická bezpečnost", "slug": "kyberneticka-bezpecnost", "syn": ["NIS2", "penetrační test", "zabezpečení IT"]},
            {"name": "Datová centra", "slug": "datova-centra", "syn": ["housing", "serverovna"]},
            {"name": "Hosting a cloudové služby", "slug": "hosting-cloud", "syn": ["hosting", "cloud", "VPS"]},
            {"name": "Telekomunikace", "slug": "telekomunikace", "syn": ["telefonní ústředna", "internet", "optika"]},
            {"name": "Počítačový servis", "slug": "pocitacovy-servis", "syn": ["oprava počítače", "oprava notebooku", "záchrana dat"]},
            {"name": "Databáze a integrace systémů", "slug": "integrace-systemu", "syn": ["API", "propojení systémů", "ERP"]},
        ],
    },
    {
        "name": "Reklama, marketing a média", "slug": "reklama-marketing", "icon": "megaphone", "legacy": "jine",
        "description": "Marketing a propagace pro firmy: digitální marketing, SEO, PPC reklama, sociální sítě, grafický design, "
                       "logo a branding, tisk a polygrafie, reklamní předměty, polepy vozidel, foto a video produkce, "
                       "tvorba obsahu i billboardy. Zadejte, co potřebujete propagovat, a porovnejte nabídky agentur.",
        "kw": ["reklama", "marketing", "propagace"],
        "children": [
            {"name": "Digitální marketing", "slug": "digitalni-marketing", "syn": ["online marketing", "výkonnostní marketing"]},
            {"name": "SEO optimalizace", "slug": "seo", "syn": ["SEO", "optimalizace pro vyhledávače"]},
            {"name": "PPC reklama", "slug": "ppc", "syn": ["PPC", "Google Ads", "Sklik", "reklama na Facebooku"]},
            {"name": "Správa sociálních sítí", "slug": "socialni-site", "syn": ["Instagram", "Facebook", "sociální sítě", "TikTok"]},
            {"name": "Grafický design", "slug": "graficky-design", "syn": ["grafik", "grafika", "leták", "vizitky"]},
            {"name": "Tvorba loga a branding", "slug": "logo-branding", "syn": ["logo", "branding", "vizuální identita"]},
            {"name": "Tisk a polygrafie", "slug": "tisk", "syn": ["tiskárna", "tisk letáků", "tisk katalogů"]},
            {"name": "Reklamní agentury", "slug": "reklamni-agentury"},
            {"name": "Reklamní předměty", "slug": "reklamni-predmety", "syn": ["propisky s logem", "trička s potiskem", "dárky s logem"]},
            {"name": "Polepy vozidel", "slug": "polepy-vozidel", "syn": ["polep auta", "wrap", "reklama na auto"]},
            {"name": "Fotografické služby", "slug": "fotograficke-sluzby", "syn": ["produktové foto", "firemní fotograf"]},
            {"name": "Video produkce", "slug": "video-produkce", "syn": ["video", "natáčení", "reklamní video", "dron"]},
            {"name": "Tvorba obsahu", "slug": "tvorba-obsahu", "syn": ["copywriting", "texty na web", "články"]},
            {"name": "Billboardy a venkovní reklama", "slug": "venkovni-reklama", "syn": ["billboard", "světelná reklama", "reklamní cedule"]},
        ],
    },
    {
        "name": "Obchod, výroba a dodávky", "slug": "obchod-dodavky", "icon": "package", "legacy": "jine",
        "description": "Dodávky zboží a materiálu pro firmy i domácnosti: velkoobchod a maloobchod, stavební a elektroinstalační "
                       "materiál, hutní materiál, chemie, plasty, textil, obaly, sklo, výrobní komponenty, náhradní díly, "
                       "průmyslové vybavení, kancelářské potřeby i potraviny. Poptejte množství a porovnejte ceny dodavatelů.",
        "kw": ["dodávka", "zboží", "materiál", "velkoobchod"],
        "children": [
            {"name": "Velkoobchod a maloobchod", "slug": "velkoobchod"},
            {"name": "E-commerce a internetové obchody", "slug": "e-commerce"},
            {"name": "Stavební materiály", "slug": "stavebni-materialy", "syn": ["cihly", "cement", "beton", "izolace", "sádrokarton"]},
            {"name": "Elektroinstalační materiál", "slug": "elektromaterial", "syn": ["kabely", "jističe"]},
            {"name": "Hutní materiál", "slug": "hutni-material", "syn": ["ocel", "profily", "plechy", "trubky"]},
            {"name": "Chemické výrobky", "slug": "chemie"},
            {"name": "Plasty a pryž", "slug": "plasty-pryz", "syn": ["vstřikování plastů", "pryž", "plastové díly"]},
            {"name": "Textil a oděvy", "slug": "textil-dodavky"},
            {"name": "Papír a obaly", "slug": "papir-obaly", "syn": ["krabice", "kartony", "obalový materiál"]},
            {"name": "Sklo", "slug": "sklo"},
            {"name": "Výrobní komponenty", "slug": "vyrobni-komponenty"},
            {"name": "Náhradní díly", "slug": "nahradni-dily"},
            {"name": "Průmyslové vybavení", "slug": "prumyslove-vybaveni", "syn": ["regály", "dílenské vybavení"]},
            {"name": "Kancelářské potřeby", "slug": "kancelarske-potreby"},
            {"name": "Potraviny a nápoje", "slug": "potraviny-napoje"},
        ],
    },
    {
        "name": "Bezpečnost a ochrana", "slug": "bezpecnost-ochrana", "icon": "shield", "legacy": "elektro",
        "description": "Zabezpečení osob, domů a firem: bezpečnostní agentury a fyzická ostraha, kamerové systémy, alarmy, "
                       "přístupové systémy, požární ochrana a revize, BOZP, detekční systémy, bezpečnostní dveře a trezory. "
                       "Popište objekt a požadavky – nabídky pošlou firmy s oprávněním z vašeho kraje.",
        "kw": ["zabezpečení", "ochrana", "bezpečnost"],
        "children": [
            {"name": "Bezpečnostní agentury", "slug": "bezpecnostni-agentury", "legacy": "jine", "syn": ["SBS", "security"]},
            {"name": "Fyzická ostraha", "slug": "ostraha", "legacy": "jine", "syn": ["hlídání objektu", "vrátný", "ostraha akce"]},
            {"name": "Kamerové systémy", "slug": "kamerove-systemy", "syn": ["kamery", "CCTV", "kamerový systém", "IP kamery"]},
            {"name": "Alarmy a zabezpečení", "slug": "alarmy", "syn": ["alarm", "EZS", "zabezpečovací systém"]},
            {"name": "Přístupové systémy", "slug": "pristupove-systemy", "syn": ["docházka", "čipy", "ACS"]},
            {"name": "Požární ochrana a revize", "slug": "pozarni-ochrana", "legacy": "jine", "syn": ["revize hasicích přístrojů", "PO", "EPS", "hasicí přístroje"]},
            {"name": "BOZP", "slug": "bozp", "legacy": "jine", "syn": ["bezpečnost práce", "školení BOZP"]},
            {"name": "Detekční systémy", "slug": "detekcni-systemy", "syn": ["detektor plynu", "detekce kouře"]},
            {"name": "Bezpečnostní dveře", "slug": "bezpecnostni-dvere", "legacy": "jine", "syn": ["bezpečnostní dveře", "pancéřové dveře"]},
            {"name": "Trezory a zabezpečení objektů", "slug": "trezory", "legacy": "jine", "syn": ["trezor", "mříže", "bezpečnostní fólie"]},
        ],
    },
    {
        "name": "Zdravotnictví a péče", "slug": "zdravotnictvi-pece", "icon": "heart-pulse", "legacy": "jine",
        "description": "Zdravotní a sociální služby: lékařské ordinace, stomatologie, fyzioterapie a rehabilitace, laboratoře, "
                       "veterinární péče, domácí zdravotní a pečovatelská péče, zdravotnické vybavení a materiál. "
                       "Zadejte, co hledáte, a ozvou se vám poskytovatelé s registrací.",
        "kw": ["zdraví", "péče", "lékař"],
        "children": [
            {"name": "Lékařské ordinace", "slug": "lekarske-ordinace"},
            {"name": "Stomatologie", "slug": "stomatologie", "syn": ["zubař", "dentální hygiena", "zubní implantát"]},
            {"name": "Fyzioterapie a rehabilitace", "slug": "fyzioterapie", "syn": ["fyzioterapeut", "rehabilitace", "masáže"]},
            {"name": "Laboratorní služby", "slug": "laboratore", "syn": ["rozbor vody", "laboratoř"]},
            {"name": "Veterinární služby", "slug": "veterina", "syn": ["veterinář", "zvěrolékař"]},
            {"name": "Domácí zdravotní péče", "slug": "domaci-pece", "syn": ["home care", "zdravotní sestra domů"]},
            {"name": "Pečovatelské služby", "slug": "pecovatelske-sluzby", "syn": ["pečovatelka", "péče o seniory"]},
            {"name": "Zdravotnické vybavení", "slug": "zdravotnicke-vybaveni", "syn": ["polohovací postel", "vozík", "kompenzační pomůcky"]},
            {"name": "Zdravotnický materiál", "slug": "zdravotnicky-material"},
        ],
    },
    {
        "name": "Gastronomie a potravinářství", "slug": "gastronomie", "icon": "utensils", "legacy": "jine",
        "description": "Gastronomické služby a potravinářská výroba: catering na firemní i soukromé akce, restaurace, bistra, "
                       "kavárny, pekárny, cukrárny, řeznictví, rozvoz jídel, gastro vybavení a servis gastro zařízení. "
                       "Zadejte počet osob, termín a místo – nabídky pošlou provozovatelé z okolí.",
        "kw": ["jídlo", "gastro", "občerstvení"],
        "children": [
            {"name": "Restaurace a stravovací provozy", "slug": "restaurace", "syn": ["závodní jídelna", "stravování"]},
            {"name": "Catering", "slug": "catering", "featured": True, "syn": ["catering na svatbu", "firemní catering", "raut", "občerstvení na akci"]},
            {"name": "Bistra a kavárny", "slug": "bistra-kavarny"},
            {"name": "Výroba potravin", "slug": "vyroba-potravin"},
            {"name": "Pekárny a cukrárny", "slug": "pekarny-cukrarny", "syn": ["dort na zakázku", "zákusky", "svatební dort"]},
            {"name": "Řeznictví", "slug": "reznictvi", "syn": ["maso", "zabijačka", "grilovací maso"]},
            {"name": "Potravinářské provozy", "slug": "potravinarske-provozy"},
            {"name": "Rozvoz jídel", "slug": "rozvoz-jidel", "syn": ["rozvoz obědů", "krabičková dieta"]},
            {"name": "Gastro vybavení", "slug": "gastro-vybaveni", "syn": ["konvektomat", "nerezový nábytek", "gastro technika"]},
            {"name": "Servis gastro zařízení", "slug": "servis-gastro", "legacy": "elektro", "syn": ["servis konvektomatu", "oprava myčky", "chlazení"]},
        ],
    },
    {
        "name": "Cestování a volný čas", "slug": "cestovani-volny-cas", "icon": "plane", "legacy": "jine",
        "description": "Ubytování, cestování a akce: hotely, penziony a apartmány, cestovní kanceláře, průvodci, sportoviště, "
                       "fitness a osobní trenéři, organizace firemních i soukromých akcí a půjčovny vybavení. "
                       "Zadejte termín a počet osob a porovnejte nabídky.",
        "kw": ["cestování", "dovolená", "akce", "volný čas"],
        "children": [
            {"name": "Hotely a penziony", "slug": "hotely-penziony", "syn": ["ubytování pro skupinu", "hotel"]},
            {"name": "Apartmány a ubytování", "slug": "ubytovani", "syn": ["ubytování pro dělníky", "apartmán"]},
            {"name": "Cestovní kanceláře", "slug": "cestovni-kancelare", "syn": ["zájezd", "firemní výlet"]},
            {"name": "Průvodcovské služby", "slug": "pruvodci", "syn": ["průvodce"]},
            {"name": "Sportovní zařízení", "slug": "sportoviste", "syn": ["pronájem tělocvičny", "hřiště"]},
            {"name": "Fitness centra a trenéři", "slug": "fitness-treneri", "syn": ["osobní trenér", "fitness"]},
            {"name": "Organizace akcí a event management", "slug": "organizace-akci", "syn": ["firemní akce", "teambuilding", "svatba", "večírek"]},
            {"name": "Půjčovny vybavení", "slug": "pujcovny-vybaveni", "syn": ["půjčovna stanů", "půjčovna nářadí", "skákací hrad"]},
        ],
    },
    {
        "name": "Finance, právo a poradenství", "slug": "finance-pravo", "icon": "scale", "legacy": "jine",
        "description": "Odborné služby pro podnikatele i domácnosti: účetnictví a mzdy, daňové poradenství, advokáti a právní "
                       "služby, exekuce a insolvence, pojištění, finanční a podnikatelské poradenství, audity, "
                       "administrativa a překlady. Popište situaci a porovnejte nabídky odborníků.",
        "kw": ["účetní", "daně", "právník", "poradenství"],
        "children": [
            {"name": "Účetnictví", "slug": "ucetnictvi", "featured": True, "syn": ["účetní", "vedení účetnictví", "daňová evidence"]},
            {"name": "Daňové poradenství", "slug": "danove-poradenstvi", "syn": ["daňový poradce", "daňové přiznání", "DPH"]},
            {"name": "Mzdové účetnictví", "slug": "mzdove-ucetnictvi", "syn": ["mzdy", "mzdová účetní", "personalistika"]},
            {"name": "Právní služby a advokáti", "slug": "pravni-sluzby", "syn": ["advokát", "právník", "smlouva", "kupní smlouva"]},
            {"name": "Exekuce a insolvence", "slug": "exekuce-insolvence", "syn": ["oddlužení", "insolvence", "vymáhání pohledávek"]},
            {"name": "Pojištění", "slug": "pojisteni", "syn": ["pojištění firmy", "pojištění domu", "pojišťovací makléř"]},
            {"name": "Finanční poradenství", "slug": "financni-poradenstvi", "syn": ["hypotéka", "úvěr", "investice"]},
            {"name": "Podnikatelské poradenství", "slug": "podnikatelske-poradenstvi", "syn": ["dotace", "konzultant", "založení firmy"]},
            {"name": "Audity", "slug": "audity", "syn": ["auditor", "audit účetní závěrky"]},
            {"name": "Administrativní služby", "slug": "administrativa", "syn": ["virtuální kancelář", "sídlo firmy", "asistentka"]},
            {"name": "Překladatelství a tlumočení", "slug": "preklady", "syn": ["překlad", "tlumočník", "soudní překlad"]},
        ],
    },
    {
        "name": "Textil, oděvy a móda", "slug": "textil-odevy", "icon": "shirt", "legacy": "jine",
        "description": "Šití a péče o oděvy: krejčovství, šití na míru, opravy a úpravy oděvů, výroba oděvů a textilu, "
                       "prádelny a čistírny, výroba a opravy obuvi a pracovní oděvy s potiskem nebo výšivkou. "
                       "Zadejte, co potřebujete ušít nebo opravit, a porovnejte nabídky.",
        "kw": ["oděvy", "šití", "textil"],
        "children": [
            {"name": "Krejčovství", "slug": "krejcovstvi", "syn": ["krejčí", "krejčová"]},
            {"name": "Šití na míru", "slug": "siti-na-miru", "syn": ["oblek na míru", "šaty na míru"]},
            {"name": "Opravy oděvů", "slug": "opravy-odevu", "syn": ["zkrácení kalhot", "výměna zipu", "úprava oděvů"]},
            {"name": "Výroba oděvů", "slug": "vyroba-odevu"},
            {"name": "Textilní výroba", "slug": "textilni-vyroba"},
            {"name": "Praní a čištění oděvů", "slug": "cistirny", "syn": ["čistírna", "chemické čištění"]},
            {"name": "Prádelny", "slug": "pradelny", "syn": ["praní prádla", "prádelna pro hotely"]},
            {"name": "Výroba obuvi", "slug": "vyroba-obuvi"},
            {"name": "Opravy obuvi", "slug": "opravy-obuvi", "syn": ["švec", "oprava bot"]},
            {"name": "Pracovní oděvy", "slug": "pracovni-odevy", "syn": ["montérky", "potisk oblečení", "výšivka loga"]},
        ],
    },
    {
        "name": "Osobní a ostatní služby", "slug": "osobni-sluzby", "icon": "user", "legacy": "jine",
        "description": "Služby pro jednotlivce a rodiny: kadeřnictví, kosmetika, masáže a wellness, fotografové, svatební "
                       "služby, hlídání dětí, péče o seniory a domácí asistence, vyklízení, likvidace pozůstalostí, "
                       "pohřební služby a opravy spotřebičů a elektroniky. Poptejte službu a vyberte si z nabídek.",
        "kw": ["služby", "osobní služby"],
        "children": [
            {"name": "Kadeřnictví", "slug": "kadernictvi", "syn": ["kadeřnice", "účes na svatbu"]},
            {"name": "Kosmetika", "slug": "kosmetika", "syn": ["kosmetička", "líčení", "manikúra", "nehty"]},
            {"name": "Masáže a wellness", "slug": "masaze-wellness", "syn": ["masáž", "wellness"]},
            {"name": "Fotografové", "slug": "fotografove", "syn": ["fotograf", "svatební fotograf", "focení"]},
            {"name": "Svatební služby", "slug": "svatebni-sluzby", "syn": ["svatba", "svatební koordinátor", "výzdoba svatby", "DJ"]},
            {"name": "Hlídání dětí", "slug": "hlidani-deti", "syn": ["chůva", "babysitting"]},
            {"name": "Péče o seniory", "slug": "pece-o-seniory", "syn": ["senior", "pečovatelka", "doprovod seniora"]},
            {"name": "Domácí asistence", "slug": "domaci-asistence", "syn": ["asistence", "pomoc v domácnosti"]},
            {"name": "Odvoz odpadu a vyklízení", "slug": "odvoz-vyklizeni", "syn": ["vyklízení", "odvoz starého nábytku"]},
            {"name": "Likvidace pozůstalostí", "slug": "likvidace-pozustalosti", "syn": ["vyklizení bytu po zesnulém", "pozůstalost"]},
            {"name": "Pohřební služby", "slug": "pohrebni-sluzby", "syn": ["pohřeb", "pohřební ústav"]},
            {"name": "Opravy spotřebičů", "slug": "opravy-spotrebicu", "legacy": "elektro", "syn": ["oprava pračky", "oprava myčky", "oprava lednice", "servis spotřebičů"]},
            {"name": "Opravy elektroniky", "slug": "opravy-elektroniky", "legacy": "elektro", "syn": ["oprava televize", "oprava mobilu", "oprava notebooku"]},
        ],
    },
]


def build():
    rows = []
    prof_map = []

    def walk(item, parent_path, legacy_parent, sort):
        if isinstance(item, str):
            name, _, slug = item.partition("|")
            item = {"name": name, "slug": slug or None}
        name = item["name"]
        slug = item.get("slug") or slugify(name)
        assert re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", slug), slug
        path = f"{parent_path}/{slug}" if parent_path else slug
        legacy = item.get("legacy")
        row = {
            "path": path, "name": name, "sort_order": sort,
            "is_active": True, "is_featured": bool(item.get("featured")),
            "description": item.get("description"),
            "icon": item.get("icon"),
            "legacy_category": legacy if legacy and legacy != legacy_parent else None,
            "synonyms": sorted(set(item.get("syn", []))),
            "keywords": sorted(set(item.get("kw", []))),
            "fields": item.get("fields", []),
        }
        if not parent_path:  # hlavní obory: SEO texty
            row["seo_title"] = f"{name} – poptávky a ověření dodavatelé"
            row["seo_description"] = (item["description"][:150].rsplit(" ", 1)[0] + "…")
        rows.append(row)
        for p in item.get("prof", []):
            prof_map.append((path, p))
        for i, ch in enumerate(item.get("children", [])):
            walk(ch, path, legacy or legacy_parent, (i + 1) * 10)

    for i, o in enumerate(OBORY):
        assert len(o["description"]) >= 150, o["name"]
        walk(o, "", None, (i + 1) * 10)
    paths = [r["path"] for r in rows]
    assert len(paths) == len(set(paths)), "duplicitní cesta"
    return rows, prof_map


def q(v):
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, (list, dict)):
        return q(json.dumps(v, ensure_ascii=False)) + "::jsonb"
    return "'" + str(v).replace("'", "''") + "'"


def sql(rows, prof_map):
    # Data jako jeden kompaktní JSON a jeden načítací blok (soubor je pak malý a jde nahrát i přes API).
    slim = []
    for r in rows:
        x = {k: v for k, v in r.items() if v not in (None, [], {}, False) and k not in ("is_active",)}
        x["sort_order"] = r["sort_order"]
        slim.append(x)
    data = json.dumps(slim, ensure_ascii=False, separators=(",", ":")).replace("$", "\\u0024")
    out = [
        "-- iŘemeslo – výchozí naplnění katalogu oborů (vygenerováno: python3 db/catalog/katalog.py; neupravovat ručně).",
        "-- Přidá jen chybějící položky (podle cesty); nic nepřepisuje, takže úpravy z administrace zůstanou.",
        "",
        "do $seed$",
        "declare",
        "  r jsonb;",
        "  f jsonb;",
        "  v_id uuid;",
        "  v_parent uuid;",
        "begin",
        "  for r in select e from jsonb_array_elements($json$" + data + "$json$::jsonb) with ordinality t(e, n) order by n loop",
        "    continue when exists (select 1 from public.categories where path = r ->> 'path');",
        "    v_parent := (select id from public.categories where path = nullif(regexp_replace(r ->> 'path', '/?[^/]*$', ''), ''));",
        "    insert into public.categories (parent_id, name, slug, description, sort_order, is_featured, icon, seo_title, seo_description, legacy_category)",
        "    values (v_parent, r ->> 'name', regexp_replace(r ->> 'path', '^.*/', ''), r ->> 'description', (r ->> 'sort_order')::int,",
        "            coalesce((r ->> 'is_featured')::boolean, false), r ->> 'icon', r ->> 'seo_title', r ->> 'seo_description', r ->> 'legacy_category')",
        "    returning id into v_id;",
        "    insert into public.category_synonyms (category_id, synonym)",
        "      select v_id, x from jsonb_array_elements_text(coalesce(r -> 'synonyms', '[]')) x on conflict do nothing;",
        "    insert into public.category_keywords (category_id, keyword)",
        "      select v_id, x from jsonb_array_elements_text(coalesce(r -> 'keywords', '[]')) x on conflict do nothing;",
        "    for f in select * from jsonb_array_elements(coalesce(r -> 'fields', '[]')) loop",
        "      insert into public.category_form_fields (category_id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable)",
        "      values (v_id, f ->> 'key', f ->> 'label', f ->> 'type', f ->> 'placeholder', f ->> 'help', coalesce((f ->> 'required')::boolean, false),",
        "              coalesce((f ->> 'sort_order')::int, 0), coalesce(f -> 'options', '[]'), coalesce(f -> 'validation', '{}'),",
        "              case when jsonb_typeof(f -> 'show_if') = 'object' then f -> 'show_if' end, coalesce((f ->> 'repeatable')::boolean, false))",
        "      on conflict do nothing;",
        "    end loop;",
        "  end loop;",
        "end $seed$;",
        "",
    ]
    out.append("-- Vazba profesí (/remeslnici) na katalog – jen u existujících profesí.")
    for path, prof in prof_map:
        out.append(f"insert into public.category_professions (category_id, profession_slug) select c.id, p.slug from public.categories c, public.professions p "
                   f"where c.path = {q(path)} and p.slug = {q(prof)} on conflict do nothing;")
    out.append("")
    out.append("""-- Dosavadní výběr profesí firem → specializace v katalogu (kraje z nastavení upozornění).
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
""")
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    rows, prof_map = build()
    with open(os.path.join(HERE, "katalog.json"), "w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False, indent=1)
    with open(os.path.join(ROOT, "db", "migrations", "074_catalog_seed.sql"), "w", encoding="utf-8") as f:
        f.write(sql(rows, prof_map))
    print(f"{len(rows)} položek, {sum(1 for r in rows if '/' not in r['path'])} oborů, "
          f"{sum(len(r['synonyms']) for r in rows)} synonym, {sum(len(r['fields']) for r in rows)} polí, {len(prof_map)} vazeb profesí")
