// iŘemeslo – celkový test: projde aplikaci jako skutečný zákazník a řemeslník a ověří, že funkce fungují DOHROMADY.
//
// Spouští se proti produkční databázi se zkušebními účty, proto ve fázích (mezi nimi SQL přes Supabase):
//   node e2e/celek.mjs verejne <url>    – veřejné stránky (bez účtu; i po nasazení proti https://www.iremeslo.cz)
//   node e2e/celek.mjs priprava <url>   – registrace řemeslníka + firma, zadání poptávky → e2e/out/stav.json
//   → e2e/sql/priprava.sql (ověří e-mail účtu, poptávku označí jako ukázkovou = žádná upozornění firmám, nastaví známý token)
//   node e2e/celek.mjs testy <url>      – přihlášení, všechny stránky aplikace, zakázka → nabídka → přijetí odkazem
//                                         → faktura → zaplaceno → přehledy, SVJ (závada odkazem → oprava → revize → náklady, rozpočet, pozvánka do výboru),
//                                         potvrzení poptávky, předplatné, odhlášení
//   → e2e/sql/kontrola.sql (všechny e-maily z běhu Resend přijal: ověření účtu, poptávka, přijetí nabídky)
//   → e2e/sql/uklid.sql (smaže zkušební firmu, účet, poptávky, zkušební SVJ a firmu v adresáři)
//
// Výstup: řádek ✓/✗ za každý krok, na konci souhrn; při chybě snímek do e2e/out/. Kód 1 = něco selhalo.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const [, , phase, baseArg] = process.argv;
const base = (baseArg || "http://localhost:3155").replace(/\/$/, "");
const OUT = new URL("./out/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const STATE = OUT + "stav.json";
const PASSWORD = "ZkusebniHeslo2026";
const COMPANY = "TEST e2e (smazat)";

const results = [];
let browser;

/** Jeden krok testu: chyba se zapíše a test pokračuje dalším krokem (ať vidíme všechny problémy najednou). */
async function step(name, fn, page) {
  const t = Date.now();
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
    return true;
  } catch (e) {
    const msg = String(e?.message || e).split("\n")[0].slice(0, 300);
    results.push({ name, ok: false, msg });
    console.log(`✗ ${name}: ${msg}`);
    if (page) await page.screenshot({ path: `${OUT}${name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.png`, fullPage: true }).catch(() => {});
    return false;
  }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

/** Stránka se načetla bez chyby: HTTP < 400, žádná chybová stránka, žádná chyba v JavaScriptu, nic nepřetéká do strany. */
async function checkPage(page, path, errors, { width = 390 } = {}) {
  errors.length = 0;
  const res = await page.goto(base + path, { waitUntil: "networkidle", timeout: 90000 });
  const status = res?.status() ?? 0;
  expect(status > 0 && status < 400, `${path}: HTTP ${status}`);
  const body = await page.locator("body").innerText();
  expect(!/Něco se pokazilo|Application error|Internal Server Error|This page could not be found|Stránka nenalezena/i.test(body), `${path}: chybová stránka`);
  expect(errors.length === 0, `${path}: chyba v prohlížeči – ${errors[0]}`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow <= 1, `${path}: na šířce ${width} px přetéká o ${overflow} px`);
}

async function newPage(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...opts });
  // Lišta cookies by překrývala tlačítka – v testu ji odmítneme rovnou.
  await ctx.addInitScript(() => { try { localStorage.setItem("iremeslo-consent", JSON.stringify({ v: 1, analytics: false, marketing: false, ts: Date.now() })); } catch {} });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon|googletagmanager|net::ERR/i.test(m.text())) errors.push(m.text()); });
  return { ctx, page, errors };
}

async function login(page, email) {
  await page.goto(base + "/prihlaseni", { waitUntil: "networkidle", timeout: 90000 });
  await page.fill("input[type=email]", email);
  await page.fill("input[type=password]", PASSWORD);
  await Promise.all([page.waitForURL(/\/app/, { timeout: 60000 }), page.click("form button.btn-primary")]);
}

// ---------------------------------------------------------------------------------------------
async function verejne() {
  const { page, errors } = await newPage();
  await step("cookies: bez souhlasu žádný Google Tag Manager, po souhlasu jen GTM-NFNGHP3Q", async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const gtm = [];
    await ctx.route(/googletagmanager\.com/, (r) => { gtm.push(r.request().url()); return r.abort(); });
    const p = await ctx.newPage();
    await p.goto(base + "/", { waitUntil: "networkidle" });
    expect(gtm.length === 0, "GTM se načetl bez souhlasu s cookies");
    await p.getByRole("button", { name: "Přijmout vše" }).click();
    await p.waitForTimeout(1500);
    expect(gtm.some((u) => u.includes("GTM-NFNGHP3Q")), "po souhlasu se nenačetl GTM-NFNGHP3Q");
    expect(!gtm.some((u) => u.includes("GTM-TGP5XC9X")), "načítá se odebraný kontejner GTM-TGP5XC9X");
    await ctx.close();
  }, page);
  await step("databáze neusne: /api/zdravi dělá skutečný dotaz (bez mezipaměti) a denní plánovač ve vercel.json ji volá", async () => {
    const r = await fetch(base + "/api/zdravi", { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    expect(r.status === 200 && j.ok === true, `/api/zdravi vrací HTTP ${r.status} ${JSON.stringify(j)}`);
    expect(/no-store/.test(r.headers.get("cache-control") ?? ""), "/api/zdravi se ukládá do mezipaměti – dotaz by nedošel do databáze");
    for (const f of ["vercel.json", "apps/web/vercel.json"]) {
      const cfg = JSON.parse(readFileSync(new URL("../" + f, import.meta.url), "utf8"));
      expect(cfg.crons?.some((c) => c.path === "/api/zdravi"), `${f}: chybí denní plánovač /api/zdravi`);
    }
  });
  await step("noční záloha databáze: GitHub Actions, pg_dump 17, šifrováno AES256, nešifrovaný soubor se nenahrává", async () => {
    const wf = readFileSync(new URL("../.github/workflows/zaloha.yml", import.meta.url), "utf8");
    expect(/schedule:\s*\n\s*- cron:/.test(wf) && /workflow_dispatch/.test(wf), "záloha nemá noční plán nebo ruční spuštění");
    expect(/postgresql-client-17/.test(wf) && /pg_dump "\$SUPABASE_DB_URL"/.test(wf), "záloha nepoužívá pg_dump 17 se SUPABASE_DB_URL z tajných údajů");
    expect(/--symmetric --cipher-algo AES256/.test(wf) && /shred -u "\$SOUBOR"/.test(wf), "záloha se nešifruje nebo nešifrovaný soubor zůstává");
    expect(/path: \$\{\{ env\.SOUBOR \}\}\.gpg/.test(wf) && !/path: \$\{\{ env\.SOUBOR \}\}\s*$/m.test(wf), "nahrává se jiný než šifrovaný soubor");
    expect(/secrets\.BACKUP_PASSPHRASE/.test(wf) && !/echo[^\n]*\$(SUPABASE_DB_URL|BACKUP_PASSPHRASE)[^\n]*>>/.test(wf), "heslo zálohy není z tajných údajů nebo se vypisuje");
    for (const s of ["public", "app", "auth", "storage"]) expect(wf.includes(`--schema=${s}`), `záloha nezahrnuje schéma ${s}`);
  });
  await step("veřejný profil firmy: velké logo, titulní fotka, rychlé údaje; fotky na čitelné adrese /firma/IČO/foto/N, zvětšení na stránce", async () => {
    const { data: list } = await anonClient().rpc("company_profile_list");
    const ico = (list ?? []).map((x) => x.ico).find((i) => i !== "00000019");
    if (!ico) { console.log("    (žádný zveřejněný profil – přeskočeno)"); return; }
    await checkPage(page, `/firma/${ico}`, errors);
    expect(await page.getByTestId("profil-hlavicka").count() === 1 && await page.getByTestId("profil-udaje").count() === 1, "profil bez úvodní karty nebo rychlých údajů");
    const logo = page.getByTestId("profil-logo");
    const titulni = page.getByTestId("profil-titulni");
    if (await titulni.count() && await logo.count()) {
      const c = await titulni.boundingBox(), l = await logo.boundingBox(), h = await page.getByTestId("firma-nazev").boundingBox();
      expect(l.y >= c.y + c.height - 1 && h.y >= c.y + c.height - 1, "titulní fotka překrývá logo nebo název");
    }
    if (await logo.count()) {
      const box = await logo.boundingBox();
      expect(box && box.width >= 120, `logo je malé (${box?.width}px)`);
      const src = await logo.getAttribute("src");
      expect(new RegExp(`^/firma/${ico}/logo`).test(src ?? ""), `logo není na čitelné adrese: ${src}`);
      const r = await fetch(base + src);
      expect(r.ok && /^image\//.test(r.headers.get("content-type") ?? "") && /^inline/.test(r.headers.get("content-disposition") ?? ""), `logo: HTTP ${r.status} ${r.headers.get("content-disposition")}`);
    }
    const fotky = page.getByTestId("profil-foto");
    if (await fotky.count()) {
      const href = await fotky.first().getAttribute("href");
      expect(new RegExp(`^/firma/${ico}/foto/1`).test(href ?? ""), `fotka není na čitelné adrese: ${href}`);
      const r = await fetch(base + href);
      expect(r.ok && /^inline/.test(r.headers.get("content-disposition") ?? ""), `fotka se nabízí ke stažení nebo chybí: HTTP ${r.status}`);
      await fotky.first().click();
      await page.getByTestId("profil-lightbox-foto").waitFor({ timeout: 10000 });
      expect(/[?&]foto=1/.test(page.url()), "zvětšená fotka nemá odkaz ?foto=1");
      await page.keyboard.press("Escape");
    }
    expect((await fetch(base + `/firma/${ico}/foto/99`)).status === 404, "neexistující fotka nevrací 404");
  }, page);
  await step("adresář: skrytí firmy (námitka) přijímá jen platné IČO a běží s limitem proti hromadnému zneužití (113)", async () => {
    const { data, error } = await anonClient().rpc("hide_directory_firm", { p_ico: "abc" });
    expect(!error && data === false, `neplatné IČO: ${error?.message ?? data}`);
    const sql = readFileSync(new URL("../db/migrations/113_provoz_bezpecnost.sql", import.meta.url), "utf8");
    expect(/directory_hide_log/.test(sql) && /iremeslo-email-failures/.test(sql), "chybí limit skrytí nebo hlídání e-mailů");
  });
  await step("česká stránka 404 s navigací a e-mail info@iremeslo.cz v patičce i na /kontakt", async () => {
    const r = await page.goto(base + "/tahle-stranka-neexistuje-e2e", { waitUntil: "domcontentloaded" });
    expect(r.status() === 404, `neexistující adresa vrací HTTP ${r.status()}`);
    const t = await page.locator("body").innerText();
    expect(/Tuto stránku jsme nenašli/.test(t) && !/could not be found/i.test(t), "stránka 404 není česky");
    for (const href of ["/", "/poptavky/nova", "/obory", "/adresar"]) expect(await page.locator(`[data-testid=stranka-404] a[href='${href}']`).count() >= 1, `404 bez odkazu na ${href}`);
    expect(await page.locator("footer a[href='mailto:info@iremeslo.cz']").count() === 1, "v patičce chybí e-mail");
    await page.goto(base + "/kontakt", { waitUntil: "domcontentloaded" });
    expect(await page.locator("main a[href='mailto:info@iremeslo.cz']").count() >= 1, "na /kontakt chybí e-mail");
  }, page);
  await step("hledání „služba + místo“: z úvodu bez diakritiky a klávesnicí → výsledek → předvyplněná poptávka; události search_submit/search_empty_result", async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(base + "/", { waitUntil: "networkidle" });
    expect(await page.locator("[data-place=hlavicka] nav a[href='/hledat']").count() === 1, "v menu chybí Najít řemeslníka");
    await page.setViewportSize({ width: 390, height: 844 });
    // bez služby neodejde, ukáže chybu
    await page.locator("[data-testid=hledat-odeslat]").click();
    expect(await page.locator("#hledat-chyba").isVisible(), "hledání bez služby neukázalo chybu");
    await page.locator("#hledat-sluzba").fill("instalater");
    await page.locator("[role=listbox] [role=option]").first().waitFor({ timeout: 10000 });
    await page.locator("#hledat-sluzba").press("Enter");
    await page.locator("[data-testid=hledat-sluzba-vybrano]").waitFor({ timeout: 5000 });
    await page.locator("#hledat-misto").fill("plzen");
    await page.locator("#hledat-misto").press("Enter");
    await page.waitForURL(/\/hledat\?/, { timeout: 15000 });
    await page.locator("[data-testid=hledat-vysledek], [data-testid=hledat-prazdne]").first().waitFor({ timeout: 15000 });
    expect(/Plzeň/.test(await page.locator("h1").innerText()), "obec bez diakritiky se nepřevedla na Plzeň");
    expect(await page.locator("meta[name=robots][content*=noindex]").count() === 1, "výsledky hledání nemají noindex");
    const empty = await page.locator("[data-testid=hledat-prazdne]").count() === 1;
    const events = await page.evaluate(() => (window.dataLayer || []).map((e) => e && e.event).filter(Boolean));
    expect(events.includes("search_submit"), `chybí událost search_submit (${events})`);
    if (empty) expect(events.includes("search_empty_result"), "prázdný výsledek bez události search_empty_result");
    const href = await page.locator("[data-testid=hledat-poptat]").getAttribute("href");
    expect(/kraj=plzensky/.test(href) && /obec=Plze%C5%88/.test(href), `odkaz na poptávku bez místa: ${href}`);
    await page.locator("[data-testid=hledat-poptat]").click();
    await page.waitForURL(/\/poptavky\/nova/, { timeout: 15000 });
    await page.locator("[data-testid=category-vybrano]").waitFor({ timeout: 10000 });
    expect(await page.locator("#city").inputValue() === "Plzeň", "poptávka: obec nepředvyplněna");
    expect(await page.locator("#region").inputValue() === "plzensky", "poptávka: kraj nepředvyplněn");
    // PSČ → kraj; neznámá služba není slepá ulička
    await page.goto(base + "/hledat?sluzba=remeslne-prace&misto=60200", { waitUntil: "domcontentloaded" });
    // koncept poptávky z tohoto kroku nesmí ovlivnit další kroky – mazat až po odchodu z formuláře (ukládá se se zpožděním)
    await page.evaluate(() => localStorage.removeItem("iremeslo-poptavka-koncept"));
    const href2 = await page.locator("[data-testid=hledat-poptat]").getAttribute("href");
    expect(/psc=602\+00/.test(href2) && /kraj=jihomoravsky/.test(href2), `PSČ se nepřevedlo na kraj: ${href2}`);
    // firmy z registru ČSÚ/ARES pro obory mimo stavebnictví (autoservisy v Brně)
    await page.goto(base + "/hledat?sluzba=auto-moto/autoservisy&misto=Brno", { waitUntil: "domcontentloaded" });
    const reg = page.locator("[data-testid=hledat-registr]");
    expect(await reg.count() === 1, "na /hledat chybí firmy z registru (autoservisy Brno)");
    const regN = await reg.locator("[data-testid=registr-firma]").count();
    expect(regN >= 5 && regN <= 20, `firem z registru je ${regN}, čekáno 5–20`);
    expect(/Brno/.test(await reg.locator("[data-testid=registr-firma]").first().innerText()), "první firma z registru není z Brna");
    // zveřejněné profily firem z iRemeslo (114) jsou ve výsledcích nahoře – stejně jako je vrací databáze
    {
      const { data: cat } = await anonClient().from("categories").select("id").eq("path", "cisteni-uklid/cisteni-fasad").single();
      const { data: prof } = await anonClient().rpc("search_providers", { p_category: cat.id, p_region: "stredocesky", p_limit: 20 });
      expect(Array.isArray(prof), "search_providers nevrací seznam");
      await page.goto(base + "/hledat?sluzba=cisteni-uklid/cisteni-fasad&misto=Nymburk", { waitUntil: "domcontentloaded" });
      const shown = await page.locator("[data-testid=hledat-profil] a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
      expect(shown.join() === prof.map((f) => `/firma/${f.ico}`).join(), `hledání: profily na stránce (${shown.join()}) ≠ z databáze (${prof.map((f) => f.ico).join()})`);
      if (prof.length) expect(await page.locator("main [data-testid=hledat-profily]").evaluate((el) => {
        const r = document.querySelector("[data-testid=hledat-registr]");
        return !r || !!(el.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING);
      }), "hledání: zveřejněné profily nejsou nad firmami z registru");
      console.log(`  hledání: zveřejněných profilů ${prof.length}`);
      await page.goto(base + "/hledat?sluzba=auto-moto/autoservisy&misto=Brno", { waitUntil: "domcontentloaded" });
    }
    // motivace přidat firmu ručně: u seznamu z registru výzva „firmy přidané na iRemeslo jsou nahoře“ s odkazem na formulář
    expect(await reg.locator("[data-testid=hledat-prednost] a[href='/pridat-firmu']").count() === 1, "u firem z registru chybí výzva k přidání firmy (přednost ve výsledcích)");
    expect(/ares\.gov\.cz\/ekonomicke-subjekty\?ico=\d{8}/.test(await reg.locator("[data-testid=registr-firma] a[href*='ares.gov.cz']").first().getAttribute("href") ?? ""), "chybí odkaz IČO do ARES");
    // velký okres (dříve dotaz přes 3 s = limit anonymního návštěvníka → sekce chyběla) a celý kraj bez okresu
    for (const [q, what] of [["doprava-logistika/stehovani&misto=Plzeň", "stěhování Plzeň"], ["stavebnictvi&misto=Praha", "stavebnictví Praha"]]) {
      await page.goto(base + "/hledat?sluzba=" + q, { waitUntil: "domcontentloaded" });
      expect(await page.locator("[data-testid=registr-firma]").count() >= 5, `na /hledat chybí firmy z registru (${what})`);
    }
    await page.goto(base + "/hledat?sluzba=auto-moto/autoservisy&misto=Brno", { waitUntil: "domcontentloaded" });
    // Mapy.com jen s klíčem a vždy s uvedením zdroje
    const mapyN = await page.locator("[data-testid=hledat-mapy]").count();
    if (mapyN) expect(await page.locator("[data-testid=mapy-zdroj]").count() === 1 && await page.locator("[data-testid=mapy-firma]").count() > 0, "blok Mapy.com bez firem nebo bez uvedení zdroje");
    console.log(`  registr: ${regN} firem, Mapy.com: ${mapyN ? "zapnuto" : "bez klíče (vypnuto)"}`);
    await page.goto(base + "/hledat?sluzba=neexistuje-e2e", { waitUntil: "domcontentloaded" });
    expect(await page.locator("[data-testid=hledat-nezname]").count() === 1 && await page.locator("[data-testid=hledat-formular]").count() === 1, "neznámá služba bez nápovědy a formuláře");
  }, page);
  const xml = await (await fetch(base + "/sitemap.xml")).text();
  const fromSitemap = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  const paths = [...new Set(["/", "/poptavky", "/poptavky/nova", "/prihlaseni", "/prihlaseni/zapomenute-heslo", "/cenik", "/kontakt", ...fromSitemap])];
  for (const p of paths) await step(`veřejná stránka ${p}`, () => checkPage(page, p, errors), page);
  for (const p of ["/", "/pro-remeslniky", "/poptavky", "/cenik", "/app"]) await step(`počítač 1280 px ${p}`, async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await checkPage(page, p, errors, { width: 1280 });
    await page.setViewportSize({ width: 390, height: 844 });
  }, page);
  await step("SVJ: stránka /svj vede na registraci, /dum bez přihlášení vede na přihlášení", async () => {
    await checkPage(page, "/svj", errors);
    const a = page.locator("main a[href*='next=/dum/novy']").first();
    expect(await a.count() === 1, "na /svj chybí odkaz na založení SVJ");
    expect(await page.locator("[data-testid=svj-prihlaseni][href='/prihlaseni?next=/dum']").isVisible(), "na /svj chybí tlačítko Přihlásit se");
    await page.goto(base + "/dum/zavady", { waitUntil: "networkidle" });
    expect(/\/prihlaseni/.test(page.url()), `/dum bez přihlášení: ${page.url()}`);
  }, page);
  await step("„Přidat svoji firmu zdarma“: úvod (pod ověřením ARES), /firmy, /obory, /adresar – 7 výhod (i přednost ve vyhledávání) a formulář Přidat firmu", async () => {
    for (const path of ["/", "/firmy", "/obory", "/adresar"]) {
      await checkPage(page, path, errors);
      const box = page.getByTestId("pridat-firmu");
      expect(await box.count() === 1, `${path}: chybí blok Přidat svoji firmu`);
      const text = await box.innerText();
      for (const w of ["Na prvních místech ve vyhledávání", "Statistiky", "Poptávky zdarma", "logo a fotogalerie", "Odkaz na váš web", "Kontakt", "Reference"])
        expect(text.includes(w), `${path}: v bloku chybí „${w}“`);
      expect(await box.locator("a[href='/pridat-firmu']").count() === 1, `${path}: blok neodkazuje na formulář Přidat firmu`);
    }
    // na úvodu hned pod ověřením řemeslníka v ARES
    const order = await page.goto(base + "/", { waitUntil: "networkidle" }).then(() => page.evaluate(() => {
      const ares = document.querySelector("[data-testid=overit-ico-uvod]"), cta = document.querySelector("[data-testid=pridat-firmu]");
      return !!ares && !!cta && !!(ares.compareDocumentPosition(cta) & Node.DOCUMENT_POSITION_FOLLOWING);
    }));
    expect(order, "na úvodu má být blok pod ověřením v ARES");
  }, page);
  await step("ceník: balíček Firemní profil 0 Kč natrvalo se 7 výhodami (i přednost ve vyhledávání) a registrací, otázka v FAQ", async () => {
    await checkPage(page, "/cenik", errors);
    const box = page.getByTestId("cenik-zdarma");
    expect(await box.count() === 1, "v ceníku chybí balíček zdarma");
    const text = flat(await box.innerText());
    expect(/0\s*Kč/.test(text) && /zdarma natrvalo/.test(text), "balíček zdarma bez 0 Kč natrvalo");
    for (const w of ["Na prvních místech ve vyhledávání", "Statistiky", "Poptávky zdarma", "logo a fotogalerie", "Odkaz na váš web", "Kontakt", "Reference"])
      expect(text.includes(w), `v balíčku zdarma chybí „${w}“`);
    expect(await box.locator("a[href='/pridat-firmu']").count() === 1, "balíček zdarma neodkazuje na formulář Přidat firmu");
    const all = await page.locator("main").innerText();
    expect(all.includes("Je firemní profil opravdu zdarma?"), "v FAQ ceníku chybí otázka na profil zdarma");
    expect(!all.includes("po 30 dnech"), "v ceníku zůstalo „po 30 dnech“");
    // balíček zdarma je před placenými tarify
    const before = await page.evaluate(() => {
      const free = document.querySelector("[data-testid=cenik-zdarma]"), paid = document.getElementById("plan-start");
      return !!free && !!paid && !!(free.compareDocumentPosition(paid) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(before, "balíček zdarma má být nad placenými tarify");
    // obchodní podmínky: bezplatný profil natrvalo (čl. 3 odst. 4), nejen v ceníku
    await checkPage(page, "/obchodni-podminky", errors);
    const vop = flat(await page.getByTestId("vop-profil-zdarma").innerText().catch(() => ""));
    expect(/bezplatně a na dobu neurčitou/.test(vop) && /firemní profil/.test(vop) && /reagovat na ně nabídkou/.test(vop), "v obchodních podmínkách chybí bezplatný firemní profil");
    expect(/přednostně, před firmami převzatými z veřejných registrů/.test(flat(await page.getByTestId("vop-prednost").innerText().catch(() => ""))), "v obchodních podmínkách chybí přednost zveřejněných profilů ve vyhledávání");
    expect(/verze 1\.4/.test(await page.locator("article header").innerText()), "obchodní podmínky nemají novou verzi 1.4");
  }, page);
  await step("přidat firmu bez registrace: tlačítka vedou rovnou na formulář IČO + e-mail (bez hesla)", async () => {
    await checkPage(page, "/", errors);
    expect(await page.getByTestId("pridat-firmu").locator("a[href='/pridat-firmu']").count() === 1, "úvod: „Přidat firmu zdarma“ nevede na /pridat-firmu");
    expect(await page.getByTestId("paticka-pridat-firmu").getAttribute("href") === "/pridat-firmu", "v patičce chybí „Přidat firmu zdarma“");
    await checkPage(page, "/pridat-firmu", errors);
    const form = page.getByTestId("pridat-firmu-formular");
    expect(await form.count() === 1, "/pridat-firmu: chybí formulář");
    expect(await form.locator("#af-ico").count() === 1 && await form.locator("#af-email").count() === 1, "formulář nemá IČO a e-mail");
    expect(await form.locator("input[type=password]").count() === 0, "přidání firmy nemá chtít heslo");
    // zkušební IČO v ARES není: firma se nepřidá a žádný účet nevznikne
    await form.locator("#af-ico").fill("00000019");
    await page.getByTestId("pridat-firmu-chyba-ico").waitFor({ timeout: 30000 });
    expect(/nenašli/.test(await page.getByTestId("pridat-firmu-chyba-ico").innerText()), "neexistující IČO: chybí hláška z ARES");
    await form.locator("#af-email").fill("test-e2e-pridat-firmu@example.com");
    await form.locator("input[name=terms]").check();
    await form.locator("button:has-text('Přidat firmu zdarma')").click();
    await form.locator("[role=alert]:has-text('Nejdřív zadejte IČO')").waitFor({ timeout: 10000 });
    // z adresáře: IČO firmy je ve formuláři předvyplněné
    await page.goto(base + "/pridat-firmu?ico=00000019", { waitUntil: "networkidle" });
    expect(await page.locator("#af-ico").inputValue() === "00000019", "IČO z odkazu se nepředvyplnilo");
  }, page);
  await step("pilotní provoz: 3 měsíce zdarma na webu, nikde 30 dní zdarma", async () => {
    for (const p of ["/", "/cenik", "/pro-remeslniky", "/obchodni-podminky", "/prihlaseni?rezim=registrace"]) {
      await page.goto(base + p, { waitUntil: "networkidle" });
      const t = flat(await page.locator("body").innerText());
      expect(/3 měsíce/.test(t), `${p}: chybí 3 měsíce zdarma`);
      expect(!/30 dní zdarma|zkušební období v délce 30 dní/i.test(t), `${p}: zůstalo 30 dní zdarma`);
    }
    for (const p of ["/", "/cenik"]) {
      await page.goto(base + p, { waitUntil: "networkidle" });
      expect(/Pilotní provoz/.test(await page.locator("main").innerText()), `${p}: chybí „Pilotní provoz“`);
    }
  }, page);
  await step("úvodní stránka: jen skutečné poptávky (žádné ukázky), počet sedí s databází", async () => {
    await page.goto(base + "/", { waitUntil: "networkidle" });
    const { data: db } = await anonClient().rpc("list_inquiries", { p_limit: 1 });
    const real = db?.real_total ?? 0;
    expect(await page.locator("[data-testid=ukazky-poptavek]").count() === 0, "na úvodní stránce jsou ukázkové poptávky");
    const sec = await page.locator("section[aria-labelledby=poptavky]").innerText();
    expect(!/Ukázk/i.test(sec), "v bloku poptávek je ukázka");
    const rows = page.locator("[data-testid=nejnovejsi-poptavky] > li");
    const n = await rows.count();
    expect(n === Math.min(real, 15), `na úvodní stránce je ${n} poptávek, skutečných aktivních je ${real}`);
    if (real === 0) expect(await page.locator("[data-testid=poptavky-prazdne] a[href='/poptavky/nova']").count() === 1, "prázdný stav bez výzvy k poptávce");
    else expect(sec.includes(`Všechny poptávky (${real})`), `počítadlo poptávek nesedí s databází (${real})`);
    // obor je v řádku tučně (na telefonu); z jednoho oboru nejvýš 2, dokud je z čeho vybírat
    const cats = await page.locator("[data-testid=nejnovejsi-poptavky] > li [data-obor]").allInnerTexts();
    const counts = Object.values(cats.reduce((m, c) => ({ ...m, [c]: (m[c] ?? 0) + 1 }), {}));
    expect(counts.length === 0 || Math.max(...counts) <= 2 || counts.length * 2 < cats.length, `málo různých oborů (${cats.join(", ")})`);
  }, page);
  await step("prezentace: ukázky funkcí v záložkách (úvod i Pro řemeslníky), sekce a závěrečná výzva", async () => {
    for (const path of ["/", "/pro-remeslniky"]) {
      await page.goto(base + path, { waitUntil: "networkidle" });
      const box = page.locator("[data-testid=ukazka-funkci]");
      expect(await box.count() === 1, `${path}: chybí ukázky funkcí`);
      const tabs = box.locator("[role=tab]");
      expect(await tabs.count() === 5, `${path}: ${await tabs.count()} záložek místo 5`);
      const img = () => box.locator("[role=tabpanel] img").first().getAttribute("src");
      const first = await img();
      await tabs.nth(3).click();
      expect(await tabs.nth(3).getAttribute("aria-selected") === "true", `${path}: záložka se nevybrala`);
      const fourth = await img();
      expect(first && fourth && first !== fourth, `${path}: po kliknutí na záložku se nezměnil snímek`);
      await tabs.nth(3).focus();
      await page.keyboard.press("ArrowRight");
      expect(await tabs.nth(4).getAttribute("aria-selected") === "true", `${path}: šipka nepřepne na další záložku`);
      const broken = await box.locator("img").evaluateAll((xs) => xs.filter((x) => x.complete && x.naturalWidth === 0).length);
      expect(broken === 0, `${path}: nenačtený snímek v ukázkách`);
    }
    await page.goto(base + "/", { waitUntil: "networkidle" });
    expect(/spojuje lidi, kteří potřebují nějakou službu, s řemeslníky a firmami/.test(await page.locator("h1 + p").first().innerText()), "úvod: chybí koncepce produktu");
    expect(await page.locator("[data-testid=hero-foto] img").evaluate((i) => i.complete && i.naturalWidth > 0), "úvod: nenačetla se fotka řemeslníka");
    const koncept = await page.locator("[data-testid=koncept] li h3").allInnerTexts();
    expect(koncept.join("|") === "AI čtení účtenek|AI účetní|Převod z jiných programů a export", `úvod: přednosti ${koncept.join(", ")}`);
    await page.goto(base + "/pro-remeslniky", { waitUntil: "networkidle" });
    for (const id of ["hero-zarizeni", "novinka", "mene-psani", "prechod", "zarizeni", "zaver"])
      expect(await page.locator(`[data-testid=${id}]`).count() === 1, `/pro-remeslniky: chybí sekce ${id}`);
    expect(/Více zakázek\.\s*Méně papírů\./.test(await page.locator("h1").innerText()), "/pro-remeslniky: nadpis");
    const hrefs = await page.locator("[data-testid=novinka], [data-testid=zaver] a").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? a.querySelector("a")?.getAttribute("href")));
    expect(hrefs.includes("/funkce#nabidky") && hrefs.includes("/prihlaseni?rezim=registrace"), `/pro-remeslniky: odkazy ${hrefs.join(", ")}`);
  }, page);
  await step("ověření řemeslníka podle IČO: z úvodu, výsledek z ARES, neplatné IČO, bez indexace výsledků", async () => {
    await page.goto(base + "/", { waitUntil: "networkidle" });
    await page.locator("[data-testid=overit-ico-uvod] input").fill("00006947");
    await Promise.all([page.waitForURL(/\/overit-ico\?ico=00006947/, { timeout: 30000 }), page.locator("[data-testid=overit-ico-uvod] button").click()]);
    await page.waitForLoadState("networkidle");
    const out = page.locator("[data-testid=ico-vysledek], [data-testid=ico-chyba]");
    expect(await out.count() === 1, "po ověření se neukázal výsledek ani chyba");
    const txt = await out.innerText();
    if (/ARES .*neodpovídá/.test(txt)) console.log("  (ARES neodpověděl – výsledek nelze zkontrolovat)");
    else {
      expect(await page.locator("[data-testid=ico-vysledek]").count() === 1, `IČO 00006947: ${txt.slice(0, 120)}`);
      expect(/Ministerstvo financí/.test(txt) && /Plátce DPH/.test(txt) && /Existuje/.test(txt), `IČO 00006947: ${txt.slice(0, 200)}`);
    }
    expect(/noindex/.test(await page.locator("meta[name=robots]").getAttribute("content") ?? ""), "výsledek ověření IČO se nesmí indexovat");
    // firma se záznamem v insolvenčním rejstříku (ARES: stavZdrojeIr = AKTIVNI)
    await page.goto(base + "/overit-ico?ico=08246769", { waitUntil: "networkidle" });
    if (await page.locator("[data-testid=ico-vysledek]").count())
      expect(await page.locator("[data-testid=ico-insolvence]").count() === 1, "IČO 08246769: chybí upozornění na insolvenci");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(base + "/", { waitUntil: "networkidle" });
    expect(await page.locator("header nav[aria-label=Web] a[href='/overit-ico']").count() === 1, "v horním menu chybí Ověřit IČO");
    await page.setViewportSize({ width: 390, height: 844 });
    await checkPage(page, "/overit-ico?ico=12345678", errors);
    expect(/není platné/.test(await page.locator("[data-testid=ico-chyba]").innerText()), "neplatné IČO: chybí chyba");
    await checkPage(page, "/overit-ico", errors);
    expect(await page.locator("meta[name=robots]").count() === 0 || !/noindex/.test(await page.locator("meta[name=robots]").getAttribute("content")), "/overit-ico se má indexovat");
  }, page);
  await step("adresář řemeslníků: okresy, stránkování, stránka firmy, 404, sitemap a robots", async () => {
    await checkPage(page, "/adresar", errors);
    expect(await page.locator("[data-testid=adresar-okresy] a").count() === 77 && await page.locator("[data-testid=adresar-okresy] h3").count() === 14, "adresář: čekám 14 krajů a 77 okresů");
    await checkPage(page, "/adresar/praha?strana=500", errors);
    expect((await page.locator("h1").innerText()).includes("v Praze"), "okres Praha: nadpis");
    await checkPage(page, "/adresar/brno-mesto?strana=2", errors);
    const links = await page.locator("[data-testid=adresar-seznam] a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    // strana = rozsah pořadí; skryté firmy (likvidace, námitka) v ní chybí, proto může být o pár méně než 100
    expect(links.length >= 85 && links.length <= 100 && links.every((h) => /^\/firma\/\d{8}$/.test(h)), `seznam okresu: ${links.length} odkazů`);
    expect(await page.locator("link[rel=canonical]").getAttribute("href") === "https://www.iremeslo.cz/adresar/brno-mesto?strana=2", "canonical strany 2");
    await checkPage(page, links[0], errors);
    expect((await page.locator("[data-testid=firma-nazev]").innerText()).length > 2, "stránka firmy bez názvu");
    expect(await page.locator("[data-testid=ico-vysledek], [data-testid=firma-zakladni]").count() === 1, "stránka firmy bez ověření i bez základních údajů");
    expect(await page.locator("meta[name=robots]").count() === 0 || !/noindex/.test(await page.locator("meta[name=robots]").getAttribute("content")), "stránka firmy se má indexovat");
    expect(await page.locator("link[rel=canonical]").getAttribute("href") === "https://www.iremeslo.cz" + links[0], "canonical stránky firmy");
    expect(await page.locator("[data-testid=firma-skryt]").count() === 1 && await page.locator("[data-testid=firma-prevzit]").count() === 1, "chybí Skrýt stránku / Je to vaše firma");
    expect(/Adres[aá]ř|HomeAndConstructionBusiness/.test(await page.locator("script[type='application/ld+json']").first().innerHTML()), "chybí strukturovaná data");
    expect((await fetch(base + "/firma/99999999")).status === 404 && (await fetch(base + "/adresar/nic")).status === 404, "neznámé IČO / okres má být 404");
    const robots = await (await fetch(base + "/robots.txt")).text();
    expect(/Sitemap: \S+\/sitemap-firmy\.xml/.test(robots), "robots.txt neodkazuje na souhrnný soubor map firem");
    const idx = await fetch(base + "/sitemap-firmy.xml");
    const idxXml = await idx.text();
    expect(idx.status === 200 && /<sitemapindex/.test(idxXml), "souhrnný soubor map firem /sitemap-firmy.xml nejde načíst");
    const maps = idxXml.match(/firma\/sitemap\/[a-z0-9-]+\.xml/g) ?? [];
    expect(maps.includes("firma/sitemap/praha-1.xml"), "sitemap-firmy.xml: Praha má mít víc map (přes 45 000 firem)");
    const xml = await (await fetch(base + "/firma/sitemap/praha-0.xml")).text();
    expect((xml.match(/<loc>[^<]*\/firma\/\d{8}<\/loc>/g) ?? []).length > 44000, "mapa webu praha-0 má málo adres");
    expect(maps.length >= 78, `sitemap-firmy.xml: map adresáře ${maps.length} (čekám ≥ 78 pro 77 okresů ČR)`);
    expect((await fetch(base + "/" + maps[maps.length - 1])).status === 200, "poslední mapa adresáře nejde načíst");
    await page.goto(base + "/", { waitUntil: "networkidle" });
    expect(await page.locator("footer a[href='/adresar']").count() === 1, "patička bez odkazu na adresář");
  }, page);
  await step("adresář: čísla jako data z registru, bez firem v likvidaci, filtr oboru a hledání v okrese", async () => {
    await checkPage(page, "/adresar", errors);
    const head = await page.locator("p:has([data-testid=adresar-registr])").innerText();
    expect(/veřejného registru/.test(head) && /nejde o řemeslníky registrované na iRemeslo/.test(head), "číslo adresáře není označené jako data z registru");
    for (const path of ["/adresar/praha", "/adresar/praha?strana=2", "/adresar/brno-mesto"]) {
      await checkPage(page, path, errors);
      const names = await page.locator("[data-testid=adresar-seznam] li").allInnerTexts();
      expect(names.length > 0 && !names.some((n) => /v\s*likvidaci|v\s*konkurzu|v\s*insolvenci/i.test(n)), `${path}: v seznamu je firma v likvidaci`);
    }
    // filtr oboru: výsledky jen z oboru, adresa nese filtr, stránka hledání se neindexuje (Praha: víc než 100 výsledků)
    await checkPage(page, "/adresar/praha", errors);
    await page.selectOption("[data-testid=adresar-filtr] select[name=obor]", "4321");
    await Promise.all([page.waitForURL(/obor=4321/, { timeout: 30000 }), page.click("[data-testid=adresar-filtr] button[type=submit]")]);
    const rows = await page.locator("[data-testid=adresar-seznam] li").allInnerTexts();
    expect(rows.length > 10 && rows.every((r) => r.includes("Elektroinstalace")), `filtr oboru: ${rows.length} řádků, ne všechny Elektroinstalace`);
    expect(/noindex/.test(await page.locator("meta[name=robots]").getAttribute("content") ?? ""), "stránka s filtrem se má neindexovat");
    expect(await page.locator("a[rel=next]").getAttribute("href").then((h) => /obor=4321/.test(h ?? "") && /strana=2/.test(h ?? "")), "další strana ztratila filtr");
    // hledání podle názvu v rámci oboru i podle IČO
    await page.fill("[data-testid=adresar-filtr] input[name=q]", "elektro");
    await Promise.all([page.waitForURL(/q=elektro/, { timeout: 30000 }), page.click("[data-testid=adresar-filtr] button[type=submit]")]);
    // seznam se po změně adresy ještě překresluje – počkat na výsledky hledání
    await page.waitForFunction(() => { const li = [...document.querySelectorAll("[data-testid=adresar-seznam] li")]; return li.length > 0 && li.every((x) => /elektro/i.test(x.textContent ?? "")); }, null, { timeout: 30000 }).catch(() => {});
    const hits = await page.locator("[data-testid=adresar-seznam] li").allInnerTexts();
    expect(hits.length > 0 && hits.every((r) => /elektro/i.test(r)), `hledání názvu: ${hits.length} výsledků, ne všechny obsahují „elektro“`);
    const ico = (await page.locator("[data-testid=adresar-seznam] a").first().getAttribute("href")).split("/").pop();
    await checkPage(page, `/adresar/praha?q=${ico}`, errors);
    const byIco = await page.locator("[data-testid=adresar-seznam] a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(byIco.length === 1 && byIco[0].endsWith(ico), "hledání podle IČO nenašlo právě tu firmu");
    await checkPage(page, "/adresar/praha?q=zzzz-nic-e2e", errors);
    expect(await page.locator("[data-testid=adresar-nic] a[href='/poptavky/nova']").count() === 1, "prázdný výsledek bez výzvy k poptávce");
  }, page);
  await step("Ověřit IČO: hledání podle názvu a obce, příliš obecný dotaz", async () => {
    await page.goto(base + "/overit-ico", { waitUntil: "networkidle" });
    await page.fill("#ico", "elektro novák");
    await Promise.all([page.waitForURL(/\/overit-ico\?ico=elektro/, { timeout: 30000 }), page.locator("main form button[type=submit]").first().click()]);
    await page.waitForLoadState("networkidle");
    const out = page.locator("[data-testid=ico-hledani], [data-testid=ico-chyba]");
    expect(await out.count() === 1, "hledání podle názvu: žádný výsledek ani chyba");
    if (/neodpovídá/.test(await out.innerText())) console.log("  (ARES neodpověděl – hledání nelze zkontrolovat)");
    else expect(await page.locator("[data-testid=ico-hledani] a[href^='/overit-ico?ico=']").count() >= 1, "hledání „elektro novák“ nic nenašlo");
    await page.goto(base + "/overit-ico?ico=stav", { waitUntil: "networkidle" });
    const t = await page.locator("[data-testid=ico-chyba]").innerText();
    expect(/Upřesněte|neodpovídá/.test(t), `příliš obecný dotaz: ${t.slice(0, 100)}`);
    await page.goto(base + "/overit-ico?ico=instalat%C3%A9rstv%C3%AD&obec=Brno", { waitUntil: "networkidle" });
    expect(await page.locator("#obec").inputValue() === "Brno", "obec se nepředvyplnila");
  }, page);
  await step("nepřihlášený vidí v hlavičce Zadat poptávku, ne Do aplikace", async () => {
    await page.goto(base + "/poptavky", { waitUntil: "networkidle" });
    expect(await visible(page, "header a", /^Zadat poptávku$/).count() === 1, "chybí Zadat poptávku");
    expect(await page.locator("header a[href='/app']").count() === 0, "nepřihlášenému se ukazuje Do aplikace");
  }, page);
  await step("poptávky mají čitelné adresy (seznam i sitemap)", async () => {
    await page.goto(base + "/poptavky", { waitUntil: "networkidle" });
    // karty poptávek (odkazy na obory a kraje v navigaci nejsou detail)
    const hrefs = await page.locator("main a[href^='/poptavky/']:not(nav a)").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    const detail = hrefs.filter((h) => !/^\/poptavky\/(nova|odeslano|sprava)/.test(h) && h !== "/poptavky/");
    expect(detail.length > 0, "v seznamu nejsou poptávky");
    const bad = detail.filter((h) => !/^\/poptavky\/[a-z0-9-]+-[0-9a-f]{8,16}$/.test(h) || /[0-9a-f]{8}-[0-9a-f]{4}-/.test(h));
    expect(bad.length === 0, `odkazy bez čitelné adresy: ${bad.slice(0, 3).join(", ")}`);
    const xml = await (await fetch(base + "/sitemap.xml")).text();
    expect(!/\/poptavky\/[0-9a-f]{8}-[0-9a-f]{4}-/.test(xml), "sitemap obsahuje staré adresy s ID");
  }, page);
  await step("seznam podle oboru a kraje: čitelné adresy, přesměrování filtrů, nadpis, sitemap", async () => {
    const r = await fetch(`${base}/poptavky?kategorie=zednicke&kraj=stredocesky`, { redirect: "manual" });
    expect([301, 308].includes(r.status) && new URL(r.headers.get("location"), base).pathname === "/poptavky/zednicke-prace-a-rekonstrukce/stredocesky-kraj",
      `filtr → ${r.status} ${r.headers.get("location")}`);
    const r2 = await fetch(`${base}/poptavky?kraj=praha&strana=2`, { redirect: "manual" });
    expect(new URL(r2.headers.get("location") ?? "/", base).href.endsWith("/poptavky/kraj/praha?strana=2"), `kraj + strana → ${r2.headers.get("location")}`);
    for (const [path, h1] of [["/poptavky/zednicke-prace-a-rekonstrukce/stredocesky-kraj", "Zednické práce a rekonstrukce – Středočeský kraj"],
      ["/poptavky/kraj/jihomoravsky-kraj", "Jihomoravský kraj"], ["/poptavky/malovani-a-nateracstvi", "Malování a natěračství"]]) {
      await checkPage(page, path, errors);
      expect((await page.locator("h1").innerText()).includes(h1), `${path}: nadpis ${await page.locator("h1").innerText()}`);
      expect(await page.locator("link[rel=canonical]").getAttribute("href") === `https://www.iremeslo.cz${path}`, `${path}: canonical`);
    }
    expect((await fetch(`${base}/poptavky/nesmysl/stredocesky-kraj`)).status === 404, "neznámý obor má být 404");
    expect((await fetch(`${base}/poptavky/malovani-a-nateracstvi/nesmysl`)).status === 404, "neznámý kraj má být 404");
    // mapa krajů: 14 odkazů, klik vede na stránku kraje a ten je na mapě zvýrazněný
    // (vlastní okno: přednačítání odkazů v seznamu by na lokálním serveru s HTTP/1.1 blokovalo spojení dalším krokům)
    const mp = await newPage();
    try {
      await mp.page.goto(base + "/poptavky", { waitUntil: "load" });
      const mapa = mp.page.locator("[data-testid=mapa-kraju-odkazy]");
      expect(await mapa.locator("a").count() === 14, `mapa krajů: ${await mapa.locator("a").count()} odkazů místo 14`);
      await mapa.locator("a[aria-label='Jihomoravský']").click();
      await mp.page.waitForURL(/\/poptavky\/kraj\/jihomoravsky-kraj/, { timeout: 15000 });
      expect(await mp.page.locator("[data-testid=mapa-kraju-odkazy] a[aria-current=page]").getAttribute("aria-label") === "Jihomoravský", "vybraný kraj není na mapě zvýrazněný");
      expect(mp.errors.length === 0, `mapa krajů: chyba v prohlížeči – ${mp.errors[0]}`);
    } finally { await mp.ctx.close(); }
    const xml = await (await fetch(base + "/sitemap.xml")).text();
    // stránky oboru/kraje jsou v sitemapě jen tam, kde je aspoň jedna aktivní skutečná poptávka (bez poptávek tam nemají být)
    const { data: aktivni, error: aErr } = await anonClient().rpc("list_inquiries", { p_limit: 1 });
    expect(!aErr && Array.isArray(aktivni?.items), `list_inquiries: ${aErr?.message ?? "neočekávaný tvar odpovědi"}`);
    const jsou = aktivni.items.length > 0;
    const maKraje = /\/poptavky\/[a-z-]+\/[a-z-]+-kraj</.test(xml) || /\/poptavky\/kraj\/[a-z-]+</.test(xml);
    expect(jsou ? maKraje : !maKraje, jsou ? "v sitemapě nejsou stránky oborů a krajů" : "v sitemapě jsou stránky oborů a krajů, i když není žádná poptávka");
  }, page);
  await step("katalog oborů: stránky /obory, drobečky, canonical, noindex, API a hledání s překlepem", () => katalog(page, errors), page);
  await step("formulář poptávky: kroky bez předčasných chyb a s kontrolou při odeslání", () => inquiryFormChecks(page), page);
}

/** Katalog oborů: veřejné stránky (SEO), API a předvyplnění poptávky ze stránky služby. Administrace jen pro provozovatele. */
async function katalog(page, errors) {
  await checkPage(page, "/obory", errors);
  expect(await page.locator("[data-testid=obory-seznam] > li").count() >= 10, "na /obory chybí hlavní obory");
  // IR-04/05: místo ikon žádná anglická slova; obory mimo řemesla a SVJ nejsou na webu ani v mapě stránek
  const heads = await page.locator("[data-testid=obory-seznam] > li h2").allInnerTexts();
  const iconWords = /^(car|building|hammer|sparkles|zap|factory|truck|armchair|trees|home|laptop|megaphone|package|shield|heart-pulse|utensils|plane|scale|shirt|user)\b/;
  expect(!heads.some((h) => iconWords.test(h.trim())), `na /obory jsou anglické názvy ikon: ${heads.filter((h) => iconWords.test(h.trim())).join(", ")}`);
  for (const hid of ["IT, software", "Reklama, marketing", "Zdravotnictví", "Finance, právo", "Gastronomie"]) expect(!heads.some((h) => h.includes(hid)), `na /obory je neřemeslný obor „${hid}“`);
  for (const keep of ["Stavebnictví", "Řemeslné práce", "Auto-moto"]) expect(heads.some((h) => h.includes(keep)), `na /obory chybí obor „${keep}“`);
  expect((await fetch(`${base}/obory/it-software`)).status === 404, "skrytý obor IT má být 404");
  const smapObory = await (await fetch(base + "/sitemap.xml")).text();
  expect(!/\/obory\/(it-software|reklama-marketing|finance-pravo|zdravotnictvi-pece|osobni-sluzby)/.test(smapObory), "skrytý obor je v sitemap.xml");
  await checkPage(page, "/obory/remeslne-prace/instalateri", errors);
  const intro = await page.locator("main").innerText();
  expect(!/Potřebujete instalatéři/i.test(intro) && intro.includes("„Instalatéři a voda“"), "text oboru nesprávně skloňuje název („Potřebujete instalatéři a voda?“)");
  await checkPage(page, "/obory", errors);
  const dsg = "/obory/auto-moto/autoservisy/automaticke-prevodovky/oprava-dsg";
  await checkPage(page, dsg, errors);
  expect(/DSG/.test(await page.locator("h1").innerText()), "stránka služby: nadpis");
  expect(await page.locator("[data-testid=drobecky] a").count() >= 4, "stránka služby: drobečková navigace");
  expect(await page.locator("link[rel=canonical]").getAttribute("href") === `https://www.iremeslo.cz${dsg}`, "stránka služby: canonical");
  const ld = await page.locator("script[type='application/ld+json']").allInnerTexts();
  expect(ld.some((x) => x.includes("BreadcrumbList") && x.includes("oprava-dsg")), "stránka služby: strukturovaná data drobečků");
  await checkPage(page, "/obory/auto-moto", errors);
  expect(await page.locator("meta[name=robots][content*=noindex]").count() === 0, "hlavní obor nemá mít noindex");
  expect(await page.locator("[data-testid=podkategorie] > li").count() >= 10, "hlavní obor: podkategorie");
  // tenká stránka (bez popisu, podkategorií, firem a poptávek) má noindex
  await checkPage(page, "/obory/auto-moto/autoservisy/automaticke-prevodovky/oprava-powershift", errors);
  expect(await page.locator("meta[name=robots][content*=noindex]").count() === 1, "tenká stránka služby nemá noindex");
  expect((await fetch(`${base}/obory/neexistuje-xyz`)).status === 404, "neznámý obor má být 404");
  // katalog podle zadání: Auto-moto › Autoservisy › Automatické převodovky › služby 4. úrovně; stará adresa = trvalé přesměrování
  const moved = await fetch(`${base}/obory/auto-moto/automaticke-prevodovky/oprava-dsg`, { redirect: "manual" });
  expect([301, 308].includes(moved.status) && (moved.headers.get("location") || "").endsWith(dsg), `stará adresa převodovek: HTTP ${moved.status} → ${moved.headers.get("location")}`);
  await checkPage(page, "/obory/auto-moto/autoservisy/automaticke-prevodovky", errors);
  const sub = await page.locator("main").innerText();
  for (const t of ["Repase převodovek", "Diagnostika převodovek", "DSG"]) expect(sub.includes(t), `automatické převodovky: chybí služba „${t}“`);
  // dřívější stránky „profesí“ jsou pryč – trvalé přesměrování na obory, žádný odkaz na ně
  const prof = await fetch(`${base}/remeslnici/malir`, { redirect: "manual" });
  expect([301, 308].includes(prof.status) && (prof.headers.get("location") || "").endsWith("/obory/remeslne-prace/maliri-naterace"), `/remeslnici/malir: HTTP ${prof.status} → ${prof.headers.get("location")}`);
  const profIdx = await fetch(`${base}/remeslnici`, { redirect: "manual" });
  expect([301, 308].includes(profIdx.status) && (profIdx.headers.get("location") || "").endsWith("/obory"), `/remeslnici: HTTP ${profIdx.status}`);
  expect(!(await page.content()).includes('href="/remeslnici'), "na webu zůstal odkaz na /remeslnici");
  // zrušený obor poptávek „Průmysl a služby pro firmy“ (migrace 078) → seznam poptávek
  const prum = await fetch(`${base}/poptavky/prumysl-a-sluzby-pro-firmy/praha`, { redirect: "manual" });
  expect([301, 308].includes(prum.status) && (prum.headers.get("location") || "").endsWith("/poptavky"), `/poptavky/prumysl…: HTTP ${prum.status} → ${prum.headers.get("location")}`);
  const xml = await (await fetch(base + "/sitemap.xml")).text();
  expect(xml.includes("/obory/auto-moto<") && !xml.includes("/obory/auto-moto/autoservisy/automaticke-prevodovky/oprava-powershift<"), "sitemap: hlavní obory ano, tenké stránky ne");
  // poptávka ze stránky služby: služba předvybraná, pole podle služby
  // „load“, ne „networkidle“: přednačítání odkazů umí na lokálním serveru (HTTP/1.1) držet spojení otevřená
  await page.goto(base + dsg, { waitUntil: "load" });
  await Promise.all([page.waitForURL(/\/poptavky\/nova\?sluzba=/), page.click("[data-testid=obor-poptat]")]);
  await page.locator("[data-testid=category-vybrano]").waitFor({ timeout: 15000 });
  expect(/DSG/.test(await page.locator("[data-testid=category-vybrano]").innerText()), "poptávka ze stránky služby: služba není předvybraná");
  await page.locator("#f-typ_prevodovky").waitFor({ timeout: 15000 });
  await page.evaluate(() => localStorage.removeItem("iremeslo-poptavka-koncept"));
  // API
  const j = async (u, init) => { const r = await fetch(base + u, init); expect(r.ok, `${u}: HTTP ${r.status}`); return r.json(); };
  const flat = await j("/api/categories");
  // po vypnutí oborů mimo řemesla a SVJ (migrace 096) je jich kolem 190
  expect(flat.length >= 150 && !flat.some((c) => String(c.path ?? "").startsWith("it-software")), `/api/categories: ${flat.length} položek nebo obsahuje skrytý obor`);
  const tree = await j("/api/categories/tree");
  expect(tree.length >= 10 && tree.some((t) => t.children?.length), "/api/categories/tree bez stromu");
  const hits = await j(`/api/categories/search?q=${encodeURIComponent("prevodofka dsg")}`);
  expect(hits[0]?.path === "auto-moto/autoservisy/automaticke-prevodovky/oprava-dsg", `hledání s překlepem: ${hits[0]?.path}`);
  // víceslovný dotaz se slovem ze synonym: „nový plot“ → Ploty, brány (ne „živý plot“ z výsadby zeleně)
  const plot = await j(`/api/categories/search?q=${encodeURIComponent("nový plot")}`);
  expect(/ploty-brany$/.test(plot[0]?.path || ""), `hledání „nový plot“: ${plot[0]?.path}`);
  const node = await j("/api/categories/auto-moto/autoservisy/automaticke-prevodovky");
  expect(node.children?.length >= 3, "/api/categories/:slug bez podkategorií");
  const id = flat.find((c) => c.path === "auto-moto/autoservisy/automaticke-prevodovky/oprava-dsg")?.id;
  const form = await j(`/api/categories/${id}/form`);
  expect(form.some((f) => f.key === "typ_prevodovky" && f.required) && form.some((f) => f.key === "znacka"), "formulář služby: vlastní i zděděná pole");
  expect(form.slice(0, 3).map((f) => f.key).join(",") === "znacka,model_rok,typ_prevodovky", `formulář služby: pořadí polí ${form.slice(0, 3).map((f) => f.key)}`);
  const kids = await j(`/api/categories/${node.id}/children`);
  expect(kids.length === node.children.length, "/api/categories/:id/children");
  const cls = await j("/api/categories/classify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "potřebuju umýt zelenou fasádu domu" }) });
  expect(cls[0]?.path?.startsWith("cisteni-uklid/cisteni-fasad") && cls[0].confidence > 0, `rozpoznání oboru: ${cls[0]?.path}`);
  // administrace katalogu a zápis přes API jen pro provozovatele
  expect((await fetch(`${base}/api/admin/categories`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Hack" }) })).status >= 400, "anonym nesmí zakládat kategorie");
  expect((await fetch(`${base}/ssh/katalog`, { redirect: "manual" })).status !== 200, "/ssh/katalog bez přihlášení");
  expect((await fetch(`${base}/api/ucetni/chat`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages: [{ role: "user", content: "Ahoj" }] }) })).status === 401, "AI účetní bez přihlášení má vrátit 401");
  for (const p of ["/ssh/katalog/formulare", "/ssh/katalog/nova?typ=pod", "/ssh/katalog/export?format=csv", "/ssh/mapy"]) {
    expect((await fetch(`${base}${p}`, { redirect: "manual" })).status !== 200, `${p} bez přihlášení`);
  }
}

/** Formulář poptávky: Pokračovat nesmí nic odeslat, na kroku Kontakt nejsou chyby, Odeslat bez kontaktu chyby ukáže. */
async function inquiryFormChecks(page) {
  await page.goto(base + "/poptavky/nova", { waitUntil: "networkidle" });
  await page.click("text=Pokračovat");
  expect(await page.locator("form [role=alert]").count() > 0, "prázdný 1. krok má ukázat chyby");
  expect(await page.locator("#budget_max[aria-invalid=true]").count() === 1, "bez orientační ceny se nemá jít dál");
  expect(await page.locator("#category[aria-invalid=true]").count() === 1, "bez vybrané služby se nemá jít dál");
  // katalog: návrh oboru podle názvu, našeptávač s překlepem, procházení oborů, pole podle služby
  await page.fill("#title", "Cuká automatická převodovka DSG");
  await page.locator("#title").blur();
  await page.locator("[data-testid=navrh-oboru]").waitFor({ timeout: 15000 });
  expect(/DSG/.test(await page.locator("[data-testid=navrh-oboru]").innerText()), "návrh oboru nenabízí opravu DSG");
  await page.locator("[data-testid=navrh-oboru] button", { hasText: "DSG" }).first().click();
  await page.locator("[data-testid=category-vybrano]").waitFor({ timeout: 10000 });
  await page.locator("#f-typ_prevodovky").waitFor({ timeout: 15000 });
  await page.click("[data-testid=category-vybrano] button:has-text('Změnit')");
  await page.fill("#category", "prevodofka");
  await page.locator("[role=option]", { hasText: /převodovk/i }).first().waitFor({ timeout: 15000 });
  await page.fill("#category", "");
  expect(await page.locator("button:has-text('Vybrat ze seznamu oborů'), [data-testid=prochazeni-oboru]").count() === 0, "výběr ze seznamu oborů má být odstraněný");
  await page.fill("#title", "");
  // „do“ pod „od“ → chyba; pevný rozpočet = jedno pole
  await fillInquiryStep1(page, "Kontrola formuláře – test");
  await page.fill("#budget_max", "30 000");
  await page.click("text=Pokračovat");
  expect(/nesmí být nižší/.test(await page.locator("#budget_max-chyba").innerText().catch(() => "")), "rozpočet do < od nehlásí chybu");
  await page.locator("label:has(input[name=budget_kind][value=fixed])").click();
  expect(await page.locator("#budget_min").count() === 0, "u pevného rozpočtu má být jen jedna částka");
  await page.fill("#budget_max", "55 000");
  // „Nevím“: bez částky, s vysvětlením, že cenu navrhnou řemeslníci
  await page.locator("label:has(input[name=budget_kind][value=none])").click();
  expect(await page.locator("#budget_min, #budget_max").count() === 0 && await page.locator("[data-testid=rozpocet-nevim]").count() === 1, "volba „Nevím“ u ceny: pole nebo vysvětlení");
  await page.locator("label:has(input[name=budget_kind][value=range])").click();
  await page.fill("#budget_min", "40 000");
  await page.fill("#budget_max", "60 000");
  await page.click("text=Pokračovat");
  await page.fill("#city", "Brno");
  await page.fill("#zip", "602 00");
  const fm = page.locator("[data-testid=mapa-kraju-poptavka]");
  expect(await fm.locator("[data-region=jihomoravsky]").getAttribute("aria-checked") === "true", "PSČ 602 00 nevybralo Jihomoravský kraj na mapě");
  await fm.locator("[data-region=vysocina]").click();
  expect(await page.locator("#region").inputValue() === "vysocina", "klik do mapy nezměnil kraj");
  await fm.locator("[data-region=praha]").focus();
  await page.keyboard.press("Enter");
  expect(await page.locator("#region").inputValue() === "praha", "kraj nejde vybrat klávesnicí");
  expect(await fm.locator("[aria-checked=true]").count() === 1, "v poptávce má být vybraný jen jeden kraj");
  await fm.locator("[data-region=jihomoravsky]").click();
  await page.click("text=Pokračovat");
  await page.waitForTimeout(400);
  const early = await page.locator("form [role=alert]").allInnerTexts();
  expect(early.filter(Boolean).length === 0, `na kroku Kontakt hned chyby: ${early.join(" | ")}`);
  await page.click("button:has-text('Odeslat poptávku')");
  await page.waitForTimeout(400);
  expect(await page.locator("#contact_name[aria-invalid=true]").count() === 1, "odeslání bez kontaktu má ukázat chybu u jména");
  expect(new URL(page.url()).pathname === "/poptavky/nova", "bez kontaktu se nesmí odeslat");
  await page.evaluate(() => localStorage.removeItem("iremeslo-poptavka-koncept"));
}
async function fillInquiryStep1(page, title) {
  // služba z katalogu: bez diakritiky, výběr z našeptávače; pak pole podle služby (opakovatelné místnosti)
  if (!(await page.locator("[data-testid=category-vybrano]").count())) {
    await page.fill("#category", "vymalovani bytu");
    await page.locator("[role=option]", { hasText: "Malování interiérů" }).first().click({ timeout: 15000 });
  }
  await page.locator("[data-testid=category-vybrano]").waitFor({ timeout: 10000 });
  await page.locator("#f-mistnosti").waitFor({ timeout: 15000 });
  await page.fill("#f-mistnosti", "obývák 45 m²");
  await page.click("[data-testid=pole-sluzby] button:has-text('Přidat další')");
  await page.fill("#f-mistnosti-1", "ložnice 30 m²");
  await page.selectOption("#f-stav", "Dobrý");
  await page.fill("#title", title);
  await page.fill("#quantity", "65");
  await page.selectOption("#unit", { index: 1 });
  await page.fill("#budget_min", "40 000");
  await page.fill("#budget_max", "60 000");
  await page.fill("#description", "Vymalování bytu 2+kk, stěny i stropy dvakrát bílou, byt je prázdný. TEST e2e – nereagujte.");
}

// ---------------------------------------------------------------------------------------------
async function priprava() {
  const run = Date.now().toString(36);
  // Testovací adresy Resendu: e-mail se opravdu odešle (ověříme ho), ale nikomu nepřijde.
  const email = `delivered+e2e-r-${run}@resend.dev`;
  const inquiryEmail = `delivered+e2e-${run}@resend.dev`;
  const inquiryTitle = `test e2e ${run} Vymalování bytu`; // malé písmeno: web ho zvětší
  const { page } = await newPage();

  // Přidat firmu bez registrace (migrace 112): účet založí databáze s náhodným heslem z prohlížeče, na e-mail přijde
  // „Firma je přidaná“ s odkazem Nastavit heslo (kontrola.sql: druh firma_pridana). Celý formulář se zkušebním IČO
  // projít nejde (v ARES není a skutečné IČO cizí firmy použít nesmíme) – formulář ověřuje fáze verejne.
  await step("přidat firmu: účet se založí automaticky a s heslem z prohlížeče jde přihlásit", async () => {
    const sb = anonClient();
    const addEmail = `delivered+e2e-${run}-pridat@resend.dev`, pw = `Auto-${run}-${Math.random().toString(36).slice(2)}`;
    const { error } = await sb.rpc("signup_add_firm", { p_email: addEmail, p_password: pw });
    if (error) throw error;
    const again = await sb.rpc("signup_add_firm", { p_email: addEmail, p_password: pw });
    expect(again.error && /registrovaný/.test(again.error.message), "stejný e-mail jde přidat dvakrát");
    const { data, error: le } = await sb.auth.signInWithPassword({ email: addEmail, password: pw });
    if (le) throw le;
    expect(data.user?.user_metadata?.auto_account === true, "účet není označený jako automatický");
  });
  await step("registrace řemeslníka", async () => {
    await page.goto(base + "/prihlaseni?rezim=registrace", { waitUntil: "networkidle", timeout: 90000 });
    await page.fill("#email", email);
    await page.fill("#password", PASSWORD);
    await page.check("input[name=terms]");
    await Promise.all([page.waitForURL(/registrace-firmy/, { timeout: 60000 }), page.click("button:has-text('Vytvořit účet zdarma')")]);
    // SVJ na zadání IČO firmy nepatří: odkaz k založení společenství podle adresy domu
    expect(await page.locator("[data-testid=registrace-svj] a[href='/dum/novy']").isVisible(), "na zadání IČO chybí odkaz pro SVJ (založení podle adresy)");
  }, page);
  await step("založení firmy: vymyšlené IČO formulář odmítne", async () => {
    await page.fill("#ico", "00000019");
    await page.fill("#name", COMPANY);
    await page.fill("#street", "Polní 8");
    await page.fill("#city", "Brno");
    await page.fill("#zip", "602 00");
    await page.click("button:has-text('Založit firmu')");
    await page.waitForSelector("text=v ARES nenašli", { timeout: 30000 });
    expect(/registrace-firmy/.test(page.url()), "s vymyšleným IČO se firma nesmí založit");
  }, page);
  // Skutečné IČO cizí firmy v testu použít nesmíme (spotřebovalo by jí zkušební období), proto firmu se zkušebním
  // IČO založíme stejnou funkcí databáze jako formulář, jen bez kontroly v ARES.
  await step("založení firmy (zkušební IČO)", async () => {
    const { createClient } = require("@supabase/supabase-js");
    const cfg = readFileSync(new URL("../apps/web/src/lib/supabase/config.ts", import.meta.url), "utf8");
    const url = cfg.match(/SUPABASE_URL = [^"]*"([^"]+)"/)[1], key = cfg.match(/SUPABASE_KEY = [^"]*"([^"]+)"/)[1];
    const sb = createClient(url, key, { auth: { persistSession: false } });
    const { error: le } = await sb.auth.signInWithPassword({ email, password: PASSWORD });
    if (le) throw le;
    const { error } = await sb.rpc("register_company", { p_name: COMPANY, p_ico: "00000019", p_dic: null, p_street: "Polní 8",
      p_city: "Brno", p_zip: "602 00", p_vat_payer: false });
    if (error) throw error;
    await page.goto(base + "/app", { waitUntil: "networkidle" });
    expect(/\/app$/.test(page.url()), `po založení firmy se neotevřela aplikace (${page.url()})`);
  }, page);

  const { page: z } = await newPage();
  await step("zákazník zadá poptávku (3 kroky)", async () => {
    await z.goto(base + "/poptavky/nova", { waitUntil: "networkidle" });
    await fillInquiryStep1(z, inquiryTitle);
    // Dvě fotky nahrát, jednu odebrat – zůstane jedna (zobrazí se po zveřejnění).
    await z.getByLabel("Vybrat fotky").setInputFiles([await pngFile(z, "fasada-1.png"), await pngFile(z, "fasada-2.png")]);
    await z.waitForFunction(() => document.querySelectorAll("img[src^='blob:']").length === 2 && !document.body.innerText.includes("Nahrávám"), null, { timeout: 60000 });
    await z.locator("button[aria-label='Odebrat fotku']").first().click();
    await z.waitForFunction(() => document.querySelectorAll("img[src^='blob:']").length === 1, null, { timeout: 30000 });
    await z.click("text=Pokračovat");
    await z.fill("#city", "Brno");
    await z.fill("#zip", "602 00");
    await z.click("text=Pokračovat");
    await z.fill("#contact_name", "Jana Testová");
    await z.fill("#contact_phone", "777 123 456");
    await z.fill("#contact_email", inquiryEmail);
    await z.check("input[name=consent]");
    await z.waitForTimeout(3200); // ochrana proti robotům odmítne odeslání do 3 s
    await Promise.all([z.waitForURL(/odeslano/, { timeout: 90000 }), z.click("button:has-text('Odeslat poptávku')")]);
    await z.waitForSelector(`text=${inquiryEmail}`, { timeout: 15000 }).catch(() => {});
    const t = await z.locator("main").innerText();
    expect(t.replace(/\s/g, "").includes(inquiryEmail), "potvrzovací stránka neukazuje e-mail");
    expect(t.includes("objeví až po potvrzení"), "chybí upozornění, že se poptávka zveřejní po potvrzení");
  }, z);

  // Zkušební pracovník (účet bez vlastní firmy). Do firmy ho přidá e2e/sql/priprava.sql – jako by přijal pozvánku.
  const workerEmail = `delivered+e2e-w-${run}@resend.dev`;
  const { page: w } = await newPage();
  await step("registrace pracovníka (účet pro pozvánku do firmy)", async () => {
    await w.goto(base + "/prihlaseni?rezim=registrace", { waitUntil: "networkidle", timeout: 90000 });
    await w.fill("#email", workerEmail);
    await w.fill("#password", PASSWORD);
    await w.check("input[name=terms]");
    await Promise.all([w.waitForURL(/registrace-firmy/, { timeout: 60000 }), w.click("button:has-text('Vytvořit účet zdarma')")]);
  }, w);

  const token = createHash("sha256").update(run).digest("hex");
  writeFileSync(STATE, JSON.stringify({ run, email, workerEmail, inquiryEmail, inquiryTitle, token }, null, 2));
  console.log(`\nDalší krok: spusťte e2e/sql/priprava.sql s run='${run}' a token='${token}'.`);
}

// ---------------------------------------------------------------------------------------------
async function testy() {
  const st = JSON.parse(readFileSync(STATE, "utf8"));
  const { page, errors } = await newPage({ acceptDownloads: true });

  await step("přihlášení", () => login(page, st.email), page);

  const appPaths = ["/app", "/app/zakazky", "/app/zakazky/nova", "/app/zpravy", "/app/nabidky", "/app/doklady", "/app/faktury", "/app/faktury/rychla",
    "/app/faktury/export", "/app/faktury/import", "/app/zakaznici", "/app/zakaznici/import-export", "/app/kalendar", "/app/vydaje",
    "/app/vydaje/novy", "/app/vydaje/hromadne", "/app/vydaje/souhrn", "/app/pokladna", "/app/sklad", "/app/stroje", "/app/zamestnanci", "/app/ziskovost", "/app/ucetni", "/app/ucetni/dotazy", "/app/cenik",
    "/app/hledat?q=test", "/app/nastaveni", "/app/nastaveni/faktura", "/app/predplatne", "/app/listiny/nova?typ=prijmovy-doklad", "/app/moje-zakazky", "/app/hodnoceni", "/app/eet", "/app/nastaveni/eet"];
  for (const p of appPaths) await step(`stránka aplikace ${p}`, () => checkPage(page, p, errors), page);

  await step("menu → Veřejné poptávky: zůstane přihlášený a vrátí se do aplikace", async () => {
    await page.goto(base + "/app", { waitUntil: "networkidle" });
    await page.click("button[aria-label='Otevřít menu']");
    await Promise.all([page.waitForURL(/\/poptavky$/, { timeout: 30000 }), visible(page, "a", /^Veřejné poptávky$/).click()]);
    await page.waitForSelector("header a[href='/app']:visible", { timeout: 15000 });
    expect(!(await visible(page, "header a", /^Přihlášení$/).count()), "přihlášenému web ukazuje „Přihlášení“");
    await Promise.all([page.waitForURL(/\/app$/, { timeout: 30000 }), page.click("header a[href='/app']:visible")]);
  }, page);

  let jobUrl = "";
  await step("nová zakázka s automatickým ukládáním konceptu", async () => {
    await page.goto(base + "/app/zakazky/nova", { waitUntil: "networkidle" });
    await page.fill("#title", "Výmalba bytu – test e2e");
    await page.fill("#nc-name", "Jan Zákazník");
    await page.fill("#nc-email", `delivered+e2e-${st.run}-nabidka@resend.dev`);
    await page.fill("input[aria-label='Popis práce']", "Výmalba stěn a stropů 2×");
    const nums = page.locator("input[inputmode=decimal]");
    await nums.nth(0).fill("120");
    await nums.nth(1).fill("48");
    await page.waitForTimeout(1500);
    const draft = await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("iremeslo-job-draft:")));
    expect(draft, "rozepsaná zakázka se neuložila do konceptu");
    // Na telefonu je ukládání ve spodní liště („Uložit“), na počítači v souhrnu („Uložit zakázku“).
    await Promise.all([page.waitForURL(/\/app\/zakazky\/[0-9a-f-]{36}$/, { timeout: 60000 }), visible(page, "button", /^Uložit( zakázku)?$/).click()]);
    jobUrl = page.url();
    expect(await page.locator("select[aria-label='Stav zakázky']").count() === 0, "ve formuláři zakázky je zase ruční výběr stavu");
    const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("iremeslo-job-draft:")).length);
    expect(left === 0, "koncept zůstal i po uložení zakázky");
    // „Hotovo“ u zakázky bez souhlasu zákazníka se nejdřív zeptá; po zrušení se stav nezmění
    let asked = "";
    page.once("dialog", (dlg) => { asked = dlg.message(); dlg.dismiss(); });
    await page.click("button:has-text('✓ Hotovo')");
    await page.waitForTimeout(800);
    expect(/neschválil/.test(asked), "Hotovo u neschválené zakázky se nezeptalo");
    expect(!(await page.locator("button:has-text('Vrátit mezi rozpracované')").count()), "Hotovo po zrušení dotazu zakázku dokončilo");
  }, page);

  let quoteUrl = "";
  let quoteDoc = "";
  await step("Poslat ke schválení ze zakázky: uloží, vystaví a pošle e-mailem (bez ceny v e-mailu)", async () => {
    expect(jobUrl, "chybí zakázka");
    await page.goto(jobUrl, { waitUntil: "networkidle" });
    const box = page.getByTestId("poslat-ke-schvaleni");
    // e-mail zadaný u nového zákazníka se předvyplní
    expect((await box.locator("#approval-email").inputValue()) === `delivered+e2e-${st.run}-nabidka@resend.dev`, `e-mail zákazníka se nepředvyplnil: ${await box.locator("#approval-email").inputValue()}`);
    // s vyplněným e-mailem nesmí formulář tvrdit „Nemám e-mail“ (hlášení majitele)
    expect(await box.getByText(/Nemám e-mail/).count() === 0 && await box.getByText(/Nebo jen vytvořit odkaz/).count() === 1, "u vyplněného e-mailu stojí „Nemám e-mail“");
    expect(!/SMS|WhatsApp/.test(await box.innerText()), "formulář slibuje SMS/WhatsApp, které aplikace neposílá");
    await page.fill("input[aria-label='Popis práce']", "Výmalba stěn a stropů 2× (bílá)"); // neuložená změna se uloží sama
    await Promise.all([page.waitForURL(/\/app\/doklady\/[0-9a-f-]{36}\?odeslano=1/, { timeout: 60000 }), box.getByRole("button", { name: "Poslat ke schválení" }).click()]);
    quoteDoc = new URL(page.url()).pathname;
    await page.getByTestId("nabidka-odeslana").waitFor({ timeout: 15000 });
    expect(/bílá/.test(await page.locator("body").innerText()), "neuložená změna zakázky se do nabídky nepropsala");
    await pdfDownload(page);
  }, page);
  await step("opakované odeslání beze změny nevystaví novou nabídku", async () => {
    await page.goto(jobUrl, { waitUntil: "networkidle" });
    const box = page.getByTestId("poslat-ke-schvaleni");
    expect(/upravenou/.test(await box.innerText()), "po odeslání má blok nabízet poslání upravené nabídky");
    await Promise.all([page.waitForURL(/\/app\/doklady\/[0-9a-f-]{36}\?odeslano=1/, { timeout: 60000 }), box.getByRole("button", { name: "Poslat ke schválení" }).click()]);
    expect(new URL(page.url()).pathname === quoteDoc, `beze změny vznikla nová nabídka: ${page.url()}`);
  }, page);
  await step("automatická připomínka nabídky: plán, vypnout, zapnout", async () => {
    await page.reload({ waitUntil: "networkidle" });
    const box = page.getByTestId("pripominka-nabidky");
    expect(/pošleme mu připomínku \d+\. \d+\./.test(await box.innerText()), `chybí plán připomínky: ${await box.innerText()}`);
    await box.getByRole("button", { name: "Nepřipomínat" }).click();
    await page.waitForFunction(() => /vypnuté/.test(document.querySelector("[data-testid=pripominka-nabidky]")?.textContent ?? ""), null, { timeout: 30000 });
    await box.getByRole("button", { name: "Zapnout připomínky" }).click();
    await page.waitForFunction(() => /pošleme mu připomínku/.test(document.querySelector("[data-testid=pripominka-nabidky]")?.textContent ?? ""), null, { timeout: 30000 });
  }, page);
  await step("odkaz na nabídku bez e-mailu (pošle ho řemeslník sám)", async () => {
    await visible(page, "button", /^Poslat znovu$/).click();
    await page.click("button:has-text('Jen vytvořit odkaz')");
    await page.waitForSelector("#quote-url", { timeout: 30000 });
    quoteUrl = await page.inputValue("#quote-url");
    expect(!/SMS|WhatsApp/.test(await page.locator("main").innerText()), "stránka nabídky slibuje SMS/WhatsApp");
    expect(/\/nabidka\/[0-9a-f]+/.test(quoteUrl), `divný odkaz: ${quoteUrl}`);
  }, page);
  await step("zákazník nabídku přijme odkazem (bez přihlášení)", async () => {
    expect(quoteUrl, "chybí odkaz");
    const { page: z, errors: ze } = await newPage();
    const path = new URL(quoteUrl).pathname;
    await checkPage(z, path, ze);
    // dotaz k nabídce (termín, cena, rozsah…) – firmě přijde e-mail, přijmout jde i potom
    await z.click("[data-testid=dotaz-otevrit]");
    await z.selectOption("#q-topic", "realizace");
    await z.fill("#q-question", "Kdy můžete začít a jak dlouho práce potrvá?");
    await z.fill("#q-phone", "777 123 456");
    await z.click("[data-testid=dotaz-odeslat]");
    await z.locator("[data-testid=dotaz-odeslan]").waitFor({ timeout: 30000 });
    await z.click("button:has-text('Přijmout nabídku')");
    await z.fill("#q-name", "Jan Zákazník");
    await z.click("button:has-text('Potvrdit přijetí')");
    await z.waitForFunction(() => /přijat/i.test(document.body.innerText) && !document.querySelector("#q-name"), null, { timeout: 30000 });
    await z.context().close();
  }, page);
  await step("zakázka se po přijetí přepne na odsouhlaseno", async () => {
    // stav se mění sám a je vidět v seznamu zakázek (ruční výběr stavu ve formuláři není)
    await page.goto(base + "/app/zakazky", { waitUntil: "networkidle" });
    const row = page.locator(`a[href="${new URL(jobUrl).pathname}"]`).first();
    expect(/schválen|odsouhlasen/i.test(await row.innerText()), `stav zakázky se nezměnil: ${(await row.innerText()).replace(/\s+/g, " ")}`);
  }, page);
  await step("menu Cenové nabídky: přehled se stavem od zákazníka", async () => {
    await checkPage(page, "/app/cenove-nabidky", errors);
    expect(await page.locator("a[href='/app/cenove-nabidky']").count() > 0, "v menu chybí Cenové nabídky");
    const row = page.locator(`[data-testid=cenove-nabidky] a[href="${quoteDoc}"]`);
    expect(/Přijata zákazníkem/.test(await row.innerText()), `nabídka v přehledu nemá stav přijetí: ${(await row.innerText()).replace(/\s+/g, " ")}`);
  }, page);
  await step("přijatou nabídku jde upravit (odkaz do zakázky)", async () => {
    await page.goto(base + quoteDoc, { waitUntil: "networkidle" });
    const q = await page.locator("[data-testid=dotazy-k-nabidce]").innerText();
    expect(/Kdy můžete začít/.test(q) && /termín a realizace/.test(q) && /777 123 456/.test(q), `firma nevidí dotaz zákazníka: ${q.slice(0, 300)}`);
    await Promise.all([page.waitForURL(/\/app\/zakazky\/[0-9a-f-]{36}/, { timeout: 30000 }), page.getByTestId("upravit-nabidku").click()]);
    expect(/upravenou nabídku/.test(await page.getByTestId("poslat-ke-schvaleni").innerText()), "u zakázky chybí poslání upravené nabídky");
  }, page);

  await step("nabídka: ruční zápis odmítnutí a přijetí (zákazník odpověděl telefonem)", async () => {
    const path = new URL(jobUrl).pathname;
    const row = async () => (await page.locator(`a[href="${path}"]`).first().innerText()).replace(/\s+/g, " ");
    for (const [value, job] of [["rejected", /Zamítnuto/], ["accepted", /Schváleno/]]) {
      await page.goto(base + quoteDoc, { waitUntil: "networkidle" });
      const sel = page.locator("[data-testid=listina-stav]");
      await sel.selectOption(value);
      await page.waitForFunction(() => !document.querySelector("[data-testid=listina-stav]")?.disabled, null, { timeout: 30000 });
      expect(!(await page.locator("[data-testid=sprava-listiny] [role=alert]").count()), `stav nabídky ${value}: ${await page.locator("[data-testid=sprava-listiny]").innerText()}`);
      await page.goto(base + quoteDoc, { waitUntil: "networkidle" });
      expect(await sel.inputValue() === value, `stav nabídky se neuložil: ${await sel.inputValue()}`);
      await page.goto(base + "/app/zakazky", { waitUntil: "networkidle" });
      expect(job.test(await row()), `zakázka po ručním stavu nabídky ${value}: ${await row()}`);
    }
  }, page);

  await step("tlačítko Hotovo: dokončí zakázku, uložení formuláře stav nepřepíše, jde vrátit", async () => {
    const path = new URL(jobUrl).pathname;
    const badge = async () => (await page.locator(`a[href="${path}"]`).first().innerText()).replace(/\s+/g, " ");
    await page.goto(jobUrl, { waitUntil: "networkidle" });
    await page.click("button:has-text('✓ Hotovo')");
    await page.waitForSelector("[role=status]:has-text('Dokončeno')", { timeout: 30000 });
    // uložení zakázky (formulář má načtený starší stav) nesmí stav vrátit zpět
    await page.fill("#title", "Výmalba bytu – test e2e");
    await visible(page, "button", /^Uložit( zakázku)?$/).click();
    await page.waitForSelector("[role=status]:visible:has-text('Uloženo')", { timeout: 30000 });
    await page.goto(base + "/app/zakazky", { waitUntil: "networkidle" });
    expect(/Dokončeno/.test(await badge()), `po uložení formuláře není zakázka dokončená: ${await badge()}`);
    await page.goto(jobUrl, { waitUntil: "networkidle" });
    await page.click("button:has-text('Vrátit mezi rozpracované')");
    await page.waitForSelector("button:has-text('✓ Hotovo')", { timeout: 30000 });
    await page.goto(base + "/app/zakazky", { waitUntil: "networkidle" });
    expect(/Schváleno/.test(await badge()), `po vrácení: ${await badge()}`);
    await page.goto(jobUrl, { waitUntil: "networkidle" });
    await page.click("button:has-text('✓ Hotovo')");
    await page.waitForSelector("[role=status]:has-text('Dokončeno')", { timeout: 30000 });
  }, page);

  await step("faktura ze zakázky + PDF + zaplaceno", async () => {
    await page.goto(jobUrl, { waitUntil: "networkidle" });
    await Promise.all([page.waitForURL(/doklady\/nova/), visible(page, "a", /^Vystavit fakturu$/).click()]);
    await Promise.all([page.waitForURL(/\/app\/doklady\/[0-9a-f-]{36}$/, { timeout: 60000 }), visible(page, "button", /^Vystavit fakturu$/).click()]);
    await pdfDownload(page);
    await visible(page, "button", /^Zaplaceno/).click();
    await page.waitForFunction(() => !document.querySelector("#paid-on"), null, { timeout: 30000 });
    await page.goto(jobUrl, { waitUntil: "networkidle" });
    expect(await page.locator("button:has-text('✓ Hotovo'), button:has-text('Vrátit mezi rozpracované')").count() === 0, "u zaplacené zakázky má Hotovo zmizet");
  }, page);
  await step("faktura v seznamu, ziskovost a přehled", async () => {
    await checkPage(page, "/app/faktury", errors);
    expect((await page.locator("main").innerText()).includes("Jan Zákazník"), "faktura chybí v seznamu");
    await checkPage(page, "/app/ziskovost", errors);
    await checkPage(page, "/app", errors);
  }, page);

  // Jedinečná značka každého spuštění – test jde pouštět opakovaně na stejném zkušebním účtu.
  const tag = Date.now().toString(36);
  await moduly(page, errors, jobUrl, tag);
  await soubory(page, jobUrl, st, tag, errors);
  // Znovu všechny stránky, teď s daty (dlouhé částky, seznamy) – prázdné stránky chybu rozložení často skryjí.
  for (const p of appPaths) await step(`stránka s daty ${p}`, () => checkPage(page, p, errors), page);
  // detail zakázky s daty (doklady, fotky, účtenky) – na telefonu nesmí přetékat
  await step("stránka s daty: detail zakázky", () => checkPage(page, new URL(jobUrl).pathname, errors), page);

  await step("účtenka přidaná ze zakázky se započte do nákladů zakázky a ziskovosti", async () => {
    const jobId = new URL(jobUrl).pathname.split("/").pop();
    await page.goto(jobUrl, { waitUntil: "networkidle" });
    const sec = page.locator("section[aria-labelledby=uctenky-zakazky]");
    await sec.waitFor({ timeout: 15000 });
    await Promise.all([page.waitForURL(/\/app\/vydaje\/novy\?zakazka=/, { timeout: 30000 }), sec.locator("a:has-text('+ Účtenka k zakázce')").click()]);
    expect(await page.inputValue("#e-job") === jobId, "zakázka se u účtenky nepředvyplnila");
    await page.fill("#e-supplier", `Účtenka zakázky ${tag}`);
    await page.fill("#e-total", "1210");
    await Promise.all([page.waitForURL((u) => u.pathname === new URL(jobUrl).pathname, { timeout: 30000 }), visible(page, "button", /^Uložit výdaj$/).click()]);
    const text = (await sec.innerText()).replace(/\s+/g, " ");
    expect(text.includes(`Účtenka zakázky ${tag}`) && /1\s?210,00 Kč/.test(text), `sekce účtenek: ${text.slice(0, 200)}`);
    await checkPage(page, "/app/ziskovost", errors);
    const row = (await page.locator("section[aria-labelledby=naklady] dl > div", { hasText: "Účtenky k zakázkám" }).innerText()).replace(/\s+/g, " ");
    expect(/Účtenky k zakázkám/.test(row) && !/Účtenky k zakázkám 0,00/.test(row), `ziskovost bez účtenek: ${row.slice(0, 120)}`);
  }, page);

  await step("adresář: zkušební firma jde skrýt (námitka) a pak je 404", async () => {
    const p2 = await newPage();
    try {
      const pre = await fetch(base + "/firma/00000019");
      expect(pre.status === 200, pre.status === 404 && pre.headers.get("x-nextjs-cache") === "HIT"
        ? "/firma/00000019 je v mezipaměti serveru jako 404 z minulého běhu – před testem znovu sestavte (npx next build)"
        : `zkušební firma v adresáři: HTTP ${pre.status} (spustil se e2e/sql/priprava.sql?)`);
      await p2.page.goto(base + "/firma/00000019", { waitUntil: "networkidle" });
      expect((await p2.page.locator("[data-testid=firma-nazev]").innerText()) === COMPANY, "zkušební firma v adresáři chybí (priprava.sql)");
      await p2.page.locator("[data-testid=firma-skryt] summary").click();
      await p2.page.locator("[data-testid=firma-skryt] input[name=souhlas]").check();
      await Promise.all([p2.page.waitForURL(/\/adresar\?skryto=1/, { timeout: 30000 }), p2.page.locator("[data-testid=firma-skryt] button").click()]);
      expect(await p2.page.locator("[data-testid=adresar-skryto]").count() === 1, "chybí potvrzení skrytí");
      expect((await fetch(base + "/firma/00000019")).status === 404, "skrytá firma má být 404");
    } finally { await p2.page.context().close(); }
  }, page);
  await step("veřejný profil firmy: popis, logo, fotogalerie, zveřejnění, stránka /firma/IČO, statistiky, pak skrýt a smazat fotky", async () => {
    // (po skrytí stránky z adresáře: zveřejněný profil má na /firma/<IČO> přednost před záznamem z registru)
    await checkPage(page, "/app/profil", errors);
    expect(await page.getByTestId("profil-statistiky").count() === 1, "chybí statistiky profilu");
    const about = `Profil zkušební firmy ${st.run}. Malujeme a opravujeme fasády.`;
    await page.fill("#profil-popis", about);
    await page.getByTestId("profil-zverejnit").check();
    await page.getByTestId("profil-ulozit").click();
    await page.getByTestId("profil-ulozeno").waitFor({ timeout: 30000 });
    await page.getByTestId("profil-logo-soubor").setInputFiles(await pngFile(page, "logo.png", "LOGO"));
    await page.getByTestId("profil-logo-nahled").waitFor({ timeout: 30000 });
    // titulní fotka (115): nepovinná, nahoře na profilu, nepřekrývá logo ani název
    await page.getByTestId("profil-titulni-soubor").setInputFiles(await pngFile(page, "titulni.png", "TITULNÍ FOTKA"));
    await page.getByTestId("profil-titulni-nahled").waitFor({ timeout: 30000 });
    await page.getByTestId("profil-galerie-soubor").setInputFiles([await pngFile(page, "prace-1.png", "Hotová fasáda")]);
    await page.waitForFunction(() => /^1 \/ 12/.test(document.querySelector("[data-testid=profil-galerie-pocet]")?.textContent ?? ""), null, { timeout: 30000 });
    await page.reload({ waitUntil: "networkidle" });
    const state = await page.getByTestId("profil-stav").innerText();
    expect(/je zveřejněný/.test(state), `profil není zveřejněný: ${state.slice(0, 160)}`);
    const before = Number((await page.getByTestId("profil-stat-30-zobrazeni").innerText()).replace(/\D/g, ""));
    try {

    const p2 = await newPage();
    try {
      await checkPage(p2.page, "/firma/00000019", p2.errors);
      expect((await p2.page.getByTestId("firma-nazev").innerText()) === COMPANY, "veřejný profil: jiný název firmy");
      expect((await p2.page.getByTestId("profil-popis").innerText()).includes(about), "veřejný profil: chybí popis");
      for (const sel of ["profil-logo", "profil-galerie", "profil-titulni"]) {
        const loaded = await p2.page.locator(`[data-testid=${sel}] img, img[data-testid=${sel}]`).first()
          .evaluate((img) => img.complete && img.naturalWidth > 0);
        expect(loaded, `veřejný profil: obrázek ${sel} se nenačetl`);
      }
      // čitelné adresy obrázků na vlastní doméně a zvětšení fotky na stránce (ne stažení souboru)
      expect(/^\/firma\/00000019\/logo\?v=/.test(await p2.page.getByTestId("profil-logo").getAttribute("src") ?? ""), "veřejný profil: logo není na adrese /firma/IČO/logo");
      expect(/^\/firma\/00000019\/titulni\?v=/.test(await p2.page.locator("[data-testid=profil-titulni] img").getAttribute("src") ?? ""), "veřejný profil: titulní fotka není na adrese /firma/IČO/titulni");
      {
        const c = await p2.page.getByTestId("profil-titulni").boundingBox();
        const l = await p2.page.getByTestId("profil-logo").boundingBox();
        const h = await p2.page.getByTestId("firma-nazev").boundingBox();
        expect(c && l && h && l.y >= c.y + c.height - 1 && h.y >= c.y + c.height - 1, "veřejný profil: titulní fotka překrývá logo nebo název");
      }
      expect(/^\/firma\/00000019\/foto\/1\?v=/.test(await p2.page.getByTestId("profil-foto").first().getAttribute("href") ?? ""), "veřejný profil: fotka není na adrese /firma/IČO/foto/1");
      await p2.page.getByTestId("profil-foto").first().click();
      await p2.page.getByTestId("profil-lightbox-foto").waitFor({ timeout: 10000 });
      expect(/[?&]foto=1/.test(p2.page.url()) && /^1 \/ 1$/.test(await p2.page.getByTestId("profil-lightbox-pocet").innerText()), "veřejný profil: fotka se nezvětšila na stránce");
      await p2.page.keyboard.press("Escape");
      expect(await p2.page.getByTestId("profil-bez-referenci").count() === 1, "veřejný profil: chybí sekce referencí");
      const ld = await p2.page.locator("script[type='application/ld+json']").allInnerTexts();
      expect(ld.some((t) => t.includes("HomeAndConstructionBusiness") && t.includes("00000019")), "veřejný profil: chybí strukturovaná data firmy");
      await p2.page.waitForTimeout(1500);  // zápis zobrazení (profile_event) z prohlížeče
      // hledání (114): zkušební firma se zveřejněným profilem se zákazníkům ve výsledcích NEukáže (jako v počtu firem);
      // že se tam skutečné zveřejněné profily ukazují nahoře, hlídá fáze „verejne“ a test databáze
      await p2.page.goto(base + "/hledat?sluzba=remeslne-prace/maliri-naterace/malovani-interieru&misto=Brno", { waitUntil: "domcontentloaded" });
      expect(await p2.page.locator("[data-testid=hledat-profil] a[href='/firma/00000019']").count() === 0, "hledání: zkušební firma se ukazuje zákazníkům ve výsledcích");
    } finally { await p2.page.context().close(); }
    await page.reload({ waitUntil: "networkidle" });
    const after = Number((await page.getByTestId("profil-stat-30-zobrazeni").innerText()).replace(/\D/g, ""));
    expect(after === before + 1, `statistiky: zobrazení ${before} → ${after}, čekal jsem +1`);
    } finally {
    // úklid i po chybě: fotka a logo pryč z úložiště, profil skrytý → stránka je zase 404 (záznam v adresáři je skrytý)
    await page.goto(base + "/app/profil", { waitUntil: "networkidle" });
    await page.getByTestId("profil-foto-smazat").first().click();
    await page.waitForFunction(() => /^0 \/ 12/.test(document.querySelector("[data-testid=profil-galerie-pocet]")?.textContent ?? ""), null, { timeout: 30000 });
    await page.getByTestId("profil-titulni-odebrat").click();
    await page.waitForFunction(() => !document.querySelector("[data-testid=profil-titulni-nahled]"), null, { timeout: 30000 });
    await page.getByRole("button", { name: "Odebrat", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector("[data-testid=profil-logo-nahled]"), null, { timeout: 30000 });
    await page.getByTestId("profil-zverejnit").uncheck();
    await page.getByTestId("profil-ulozit").click();
    await page.getByTestId("profil-ulozeno").waitFor({ timeout: 30000 });
    }
    expect((await fetch(base + "/firma/00000019")).status === 404, "skrytý profil (a skrytý záznam v adresáři) má být 404");
    const sb = await supabaseAs(st.email);
    const { data: m } = await sb.from("memberships").select("company_id").eq("role", "owner").limit(1).single();
    const { data: files, error: listErr } = await sb.storage.from("company-profiles").list(m.company_id, { limit: 20 });
    expect(!listErr && (files ?? []).length === 0, `v úložišti profilu zůstaly soubory: ${listErr?.message ?? (files ?? []).map((f) => f.name).join(", ")}`);
  }, page);
  await step("potvrzení poptávky odkazem z e-mailu", async () => {
    const { page: z, errors: ze } = await newPage();
    await checkPage(z, `/poptavky/sprava?t=${st.token}`, ze);
    expect(/zveřejněn|potvrzen/i.test(await z.locator("main").innerText()), "stránka nepotvrdila zveřejnění");
    await Promise.all([z.waitForURL(/\/poptavky\/[a-z0-9-]+-[0-9a-f]{8}$/, { timeout: 30000 }), z.click("a:has-text('Zobrazit poptávku')")]);
    const slug = new URL(z.url()).pathname.split("/").pop();
    expect((await z.locator("h1").innerText()).startsWith(`Test e2e ${st.run}`), `název poptávky nezačíná velkým písmenem: ${await z.locator("h1").innerText()}`);
    expect(slug.startsWith(`test-e2e-${st.run}-vymalovani-bytu-brno-`), `adresa poptávky není z textu: ${slug}`);
    // ukázka (is_demo) je dostupná odkazem i ve chvíli, kdy ji seznamy už skrývají (od 5 skutečných poptávek) – označená a bez indexace
    expect(/Ukázka – nejde o skutečnou zakázku/.test(await z.locator("main").innerText()), "detail ukázkové poptávky není označený jako ukázka");
    expect(/noindex/.test(await z.locator("meta[name=robots]").first().getAttribute("content") ?? ""), "ukázková poptávka nemá noindex");
    // stará adresa s ID (odkazy z e-mailů) trvale přesměruje na čitelnou, i s parametry
    const sb = await supabaseAs(st.email);
    const { data: inq } = await sb.rpc("get_inquiry_by_slug", { p_slug: slug });
    expect(inq?.id, "poptávka se podle čitelné adresy nenašla");
    const r = await fetch(`${base}/poptavky/${inq.id}?kontakt=1`, { redirect: "manual" });
    expect([301, 308].includes(r.status) && new URL(r.headers.get("location"), base).pathname === `/poptavky/${slug}`
      && new URL(r.headers.get("location"), base).search === "?kontakt=1", `stará adresa: HTTP ${r.status} → ${r.headers.get("location")}`);
    const budget = (await z.locator("[data-testid=detail-rozpocet]").innerText()).replace(/\s+/g, " ");
    expect(/40 000 – 60 000 Kč/.test(budget), `detail poptávky bez orientační ceny: ${budget}`);
    expect(/Malování interiérů/.test(await z.locator("[data-testid=detail-sluzba]").innerText()), "detail poptávky bez služby z katalogu");
    const upr = await z.locator("[data-testid=detail-upresneni]").innerText();
    expect(/obývák 45 m², ložnice 30 m²/.test(upr) && /Dobrý/.test(upr), `detail poptávky bez upřesnění služby: ${upr}`);
    // stará adresa oboru v katalogu (přesměrování z přípravy) trvale vede na novou
    const rr = await fetch(`${base}/obory/e2e-test-presmerovani`, { redirect: "manual" });
    expect([301, 308].includes(rr.status) && new URL(rr.headers.get("location"), base).pathname === "/obory/remeslne-prace/maliri-naterace/malovani-interieru",
      `přesměrování oboru: HTTP ${rr.status} → ${rr.headers.get("location")}`);
    const img = z.locator("img[alt^='Fotka 1 k poptávce']");
    await img.waitFor({ timeout: 15000 });
    await img.scrollIntoViewIfNeeded(); // fotky se načítají až při posunutí k nim (loading=lazy)
    await img.evaluate((i) => i.complete && i.naturalWidth > 0 ? null : new Promise((ok, ko) => { i.onload = ok; i.onerror = () => ko(new Error("fotka poptávky se nenačetla")); }));
    expect(await z.locator("img[alt^='Fotka 2 k poptávce']").count() === 0, "odebraná fotka se zobrazuje");
    await z.context().close();
  }, page);

  await step("AI účetní: chat Zeptejte se účetní (dotaz, odpověď proudem, limit)", async () => {
    await checkPage(page, "/app/ucetni/dotazy", errors);
    const post = (messages) => page.request.post(base + "/api/ucetni/chat", { data: { messages }, failOnStatusCode: false });
    expect((await post([])).status() === 400, "prázdný dotaz má vrátit 400");
    expect((await post([{ role: "assistant", content: "x" }])).status() === 400, "historie musí začínat dotazem");
    expect((await post([{ role: "user", content: "x".repeat(2001) }])).status() === 400, "příliš dlouhý dotaz má vrátit 400");
    if (await page.getByTestId("ai-chat").count() === 0) {
      // AI není na serveru zapnutá (chybí klíč): stránka to řekne a API vrátí srozumitelnou chybu
      expect(/není zapnutá/.test(await page.locator("main").innerText()), "chybí zpráva, že AI není zapnutá");
      const r = await post([{ role: "user", content: "Kdy platím zálohy?" }]);
      expect(r.status() === 503 && /není zapnutá/.test((await r.json()).error), `bez klíče má API vrátit 503, vrátilo ${r.status()}`);
      console.log("  (AI není zapnutá – ověřena jen zpráva o vypnutí)");
      return;
    }
    const before = Number(await page.getByTestId("ai-zbyva").innerText());
    await page.locator("#dotaz").fill("Do kdy musím zaplatit zálohu na zdravotní pojištění za tento měsíc? Odpověz krátce.");
    await page.keyboard.press("Enter");
    const answer = page.locator("[data-role=assistant]").last();
    await page.getByRole("button", { name: "Zeptat se" }).waitFor({ timeout: 150000 });
    const text = (await answer.innerText()).trim();
    expect(await answer.getAttribute("data-error") === null, `AI vrátila chybu: ${text.slice(0, 200)}`);
    expect(text.length > 30 && /[áčďéěíňóřšťúůýž]/i.test(text), `odpověď je prázdná nebo nečeská: ${text.slice(0, 120)}`);
    expect(Number(await page.getByTestId("ai-zbyva").innerText()) === before - 1, "počet zbývajících dotazů se nesnížil");
    // rozhovor přežije obnovení stránky (drží ho karta prohlížeče) a jde začít znovu
    await page.reload({ waitUntil: "networkidle" });
    expect(await page.locator("[data-role=assistant]").count() === 1, "rozhovor se po obnovení stránky ztratil");
    await page.getByRole("button", { name: "Nový rozhovor" }).click();
    expect(await page.locator("[data-role]").count() === 0, "Nový rozhovor nevymazal historii");
  }, page);

  await step("předplatné: tarify a platba převodem", async () => {
    await checkPage(page, "/app/predplatne", errors);
    expect(/Profi/.test(await page.locator("main").innerText()), "chybí tarify");
  }, page);

  await svj(page, errors, st, tag);
  await komunikator(page, st);

  await step("úklid: smazat soubory zkušební firmy z úložiště", async () => {
    const sb = await supabaseAs(st.email);
    const { data: m } = await sb.from("memberships").select("company_id").limit(1).single();
    const files = await listFiles(sb, m.company_id);
    if (files.length) { const { error } = await sb.storage.from("files").remove(files); if (error) throw error; }
    const left = await listFiles(sb, m.company_id);
    expect(left.length === 0, `v úložišti zůstalo ${left.length} souborů`);
  }, page);

  await step("odhlášení", async () => {
    await page.goto(base + "/app", { waitUntil: "networkidle" });
    if (!(await visible(page, "button", /Odhlásit/).count())) await page.click("button[aria-label='Otevřít menu']");
    await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/app"), { timeout: 30000 }), visible(page, "button", /Odhlásit/).click()]);
    await page.goto(base + "/app", { waitUntil: "networkidle" });
    expect(/prihlaseni/.test(page.url()), "po odhlášení jde dál otevřít aplikace");
  }, page);
}

/**
 * Komunikátor u zakázky: vedoucí napíše pracovníkovi (zakázku „TEST komunikátor e2e“ a pracovníka připraví priprava.sql),
 * pracovník ji vidí bez kontaktu na zákazníka, má nepřečtenou zprávu, odpoví popisem práce a pošle fotku dokumentace;
 * vedoucí to uvidí v přehledu zpráv i u zakázky. Kancelář/pracovník kontakt z poptávky nevidí (hlídá test:db).
 */
async function komunikator(page, st) {
  if (!st.workerEmail) { console.log("– komunikátor: chybí zkušební pracovník (spusťte znovu priprava)"); return; }
  let jobId = "";
  await step("komunikátor: vedoucí napíše pracovníkovi u zakázky", async () => {
    await page.goto(base + "/app/zakazky", { waitUntil: "networkidle" });
    const href = await page.locator("a", { hasText: "TEST komunikátor e2e" }).first().getAttribute("href");
    jobId = (href ?? "").match(/[0-9a-f-]{36}/)?.[0] ?? "";
    expect(jobId, "zakázka TEST komunikátor e2e v seznamu chybí (priprava.sql)");
    await page.goto(base + `/app/zakazky/${jobId}#zpravy`, { waitUntil: "networkidle" });
    await page.locator("#zpravy summary").click();
    await page.fill("[data-testid=zprava-text]", "Zítra v 7:00 začínáme, klíče jsou u souseda v 1. patře.");
    await page.click("[data-testid=zprava-odeslat]");
    await page.waitForFunction(() => document.querySelectorAll("[data-testid=zprava]").length === 1, null, { timeout: 30000 });
  }, page);

  const { page: w, errors: we } = await newPage();
  await step("komunikátor: pracovník vidí zakázku s adresou, bez kontaktu na zákazníka, s nepřečtenou zprávou", async () => {
    await login(w, st.workerEmail);
    await w.goto(base + "/app/moje-zakazky", { waitUntil: "networkidle" });
    const card = w.locator("[data-testid=moje-zakazka]", { hasText: "TEST komunikátor e2e" });
    expect(await card.count() === 1, "pracovník svou zakázku nevidí");
    const t = await card.innerText();
    expect(t.includes("Polní 8"), "chybí adresa zakázky");
    expect(!t.includes("777 999 888") && !t.includes("TEST zákazník e2e"), "pracovník vidí jméno nebo telefon zákazníka");
    expect((await card.locator("[data-testid=neprectene]").innerText()).includes("1"), "chybí 1 nepřečtená zpráva");
    expect(await w.locator("[data-testid=zpravy-odznak]").count() === 1, "v horní liště chybí odznak nepřečtených zpráv");
  }, w);
  await step("komunikátor: pracovník odpoví popisem práce a pošle fotku dokumentace", async () => {
    await w.goto(base + `/app/moje-zakazky/${jobId}`, { waitUntil: "networkidle" });
    expect((await w.locator("[data-testid=zpravy]").innerText()).includes("klíče jsou u souseda"), "pracovník nevidí zprávu vedoucího");
    expect(!(await w.locator("main").innerText()).includes("777 999 888"), "detail zakázky ukazuje telefon zákazníka");
    await w.fill("[data-testid=zprava-text]", "Hotová první vrstva, zítra druhá.");
    await w.check("[data-testid=zprava-popis-prace]");
    await w.click("[data-testid=zprava-odeslat]");
    await w.waitForFunction(() => document.querySelectorAll("[data-testid=zprava]").length === 2, null, { timeout: 30000 });
    await w.locator("[data-testid=zprava-foto-photo_doc]").setInputFiles([await pngFile(w, "dokumentace.png", "Dokumentace")]);
    await w.waitForFunction(() => document.querySelectorAll("[data-testid=zprava] img").length === 1, null, { timeout: 60000 });
    expect((await w.locator("[data-testid=zpravy]").innerText()).includes("Dokumentace"), "u fotky chybí označení Dokumentace");
    expect(we.length === 0, `chyba v prohlížeči: ${we[0]}`);
    await w.goto(base + "/app/zakazky", { waitUntil: "networkidle" });
    expect(/moje-zakazky/.test(w.url()), "pracovník se dostal do seznamu zakázek s cenami");
  }, w);
  await w.context().close();

  await step("komunikátor: vedoucí vidí odpověď v přehledu zpráv i u zakázky", async () => {
    await page.goto(base + "/app/zpravy", { waitUntil: "networkidle" });
    const row = page.locator("[data-testid=vlakna] a", { hasText: "TEST komunikátor e2e" });
    expect(await row.count() === 1, "vlákno chybí v přehledu zpráv");
    expect((await row.innerText()).includes("2"), "přehled neukazuje 2 nepřečtené");
    await row.click();
    await page.waitForURL(/\/app\/zakazky\/[0-9a-f-]{36}/, { timeout: 30000 });
    await page.waitForFunction(() => document.querySelectorAll("[data-testid=zprava]").length === 3, null, { timeout: 30000 });
    const t = await page.locator("[data-testid=zpravy]").innerText();
    expect(t.includes("Popis práce") && t.includes("Hotová první vrstva") && t.includes("TEST pracovník e2e"), "vedoucí nevidí popis práce od pracovníka");
    expect(await page.locator("[data-testid=zprava] img").count() === 1, "vedoucí nevidí fotku dokumentace");
  }, page);
}

/**
 * iRemeslo SVJ: založení společenství, jednotka a vlastník, hlášení závady odkazem bez přihlášení (s fotkou),
 * stav a historie, oznámení nahlašovateli, oprava ze závady → poptávka přes iRemeslo → příloha → zaplaceno,
 * revize s výpočtem příštího termínu, plakát s QR. Na konci smaže soubory SVJ z úložiště (záznamy smaže uklid.sql).
 */
const SVJ_NAME = "TEST e2e SVJ (smazat)";
const isoDate = (d) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Prague" });
const fmtIso = (iso) => { const [y, m, d] = iso.split("-"); return `${Number(d)}. ${Number(m)}. ${y}`; };
const flat = (t) => t.replace(/[\s ]+/g, " ");

async function svj(page, errors, st, tag) {
  const today = isoDate(new Date());
  const reporter = `delivered+e2e-${st.run}-hlaseni@resend.dev`;
  const defectTitle = `Kape voda ve sklepě ${tag}`;
  let reportPath = null, defectUrl = null, repairUrl = null;

  await step("SVJ: založení společenství (bez SVJ přesměruje na /dum/novy)", async () => {
    await page.goto(base + "/dum", { waitUntil: "networkidle", timeout: 90000 });
    expect(new URL(page.url()).pathname === "/dum/novy", `bez SVJ vede /dum na ${page.url()}`);
    const f = page.locator("[data-testid=svj-novy]");
    // adresa podle prvních písmen (RÚIAN) → po výběru ulice, obec, PSČ a IČO + název SVJ v domě z ARES (jen načtení, nic se neuloží)
    await page.locator("#svj-adresa").pressSequentially("Lípová 473 Pra", { delay: 40 });
    const opt = page.locator("[data-testid=svj-adresy] [role=option]", { hasText: "Lípová 473/12" });
    await opt.first().waitFor({ timeout: 30000 });
    await opt.first().click();
    await page.waitForFunction(() => /IČO|nenašli|neodpovídá/.test(document.querySelector("[data-testid=svj-adresa-stav]")?.textContent ?? ""), null, { timeout: 30000 });
    const adrStav = await page.locator("[data-testid=svj-adresa-stav]").innerText();
    expect(await f.locator("input[name=ico]").inputValue() === "07692684", `SVJ: podle adresy se nedohledalo IČO: ${adrStav}`);
    expect(/Společenství vlastníků Lípová 473/.test(await f.locator("input[name=name]").inputValue()), "SVJ: podle adresy se nedoplnil název");
    expect(await f.locator("input[name=street]").inputValue() === "Lípová 473/12", `SVJ: ulice z adresy: ${await f.locator("input[name=street]").inputValue()}`);
    expect(await f.locator("input[name=city]").inputValue() === "Praha 2" && await f.locator("input[name=zip]").inputValue() === "120 00", "SVJ: obec/PSČ z adresy");
    // IČO → název a adresa z ARES (jen načtení veřejného záznamu ČNB, nic se neuloží; IČO pak vymažeme)
    await f.locator("input[name=ico]").fill("48136450");
    await page.waitForFunction(() => /ARES/.test(document.querySelector("[data-testid=svj-ares]")?.textContent ?? "") && !/Načítám/.test(document.querySelector("[data-testid=svj-ares]")?.textContent ?? ""), null, { timeout: 30000 });
    expect(/národní banka/i.test(await f.locator("input[name=name]").inputValue()), `SVJ: z ARES se nenačetl název: ${await page.locator("[data-testid=svj-ares]").innerText()}`);
    expect((await f.locator("input[name=city]").inputValue()).length > 1, "SVJ: z ARES se nenačetla obec");
    await f.locator("input[name=ico]").fill("");
    await f.locator("input[name=name]").fill(SVJ_NAME);
    await f.locator("input[name=street]").fill("Zkušební 12");
    await f.locator("input[name=city]").fill("Brno");
    await f.locator("input[name=zip]").fill("602 00");
    await Promise.all([page.waitForURL(/\/dum\?vitejte=1/, { timeout: 60000 }), f.locator("button.btn-primary").click()]);
    await page.locator("[data-testid=svj-vitejte]").waitFor({ timeout: 15000 });
    const link = await page.inputValue("[data-testid=report-link]");
    expect(/\/zavada\/[0-9a-f]{32}$/.test(link), `odkaz pro hlášení: ${link}`);
    reportPath = new URL(link).pathname;
  }, page);

  await jakToFunguje(page, "/dum", "Obyvatelé hlásí závady");

  for (const p of ["/dum", "/dum/zavady", "/dum/opravy", "/dum/revize", "/dum/naklady", "/dum/rozpocet", "/dum/jednotky", "/dum/nastaveni"]) {
    await step(`SVJ: stránka ${p}`, () => checkPage(page, p, errors), page);
  }

  await step("SVJ: přidání domu – našeptávač „Ulice a číslo“ doplní obec, PSČ a IČO SVJ z adresy (nic se neuloží)", async () => {
    await checkPage(page, "/dum/nastaveni", errors);
    const f = page.locator("[data-testid=dum-novy-vchod]");
    await f.locator("input[name=street]").pressSequentially("Lípová 473 Pra", { delay: 40 });
    const opt = f.locator("[data-testid=dum-adresy] [role=option]", { hasText: "Lípová 473/12" });
    await opt.first().waitFor({ timeout: 30000 });
    await opt.first().click();
    await page.waitForFunction(() => /doplnili|neodpovídá|nepodařilo/.test(document.querySelector("[data-testid=dum-novy-vchod] [data-testid=dum-adresa-stav]")?.textContent ?? ""), null, { timeout: 30000 });
    const stav = await f.locator("[data-testid=dum-adresa-stav]").innerText();
    expect(await f.locator("input[name=street]").inputValue() === "Lípová 473/12", `přidání domu: ulice z adresy: ${await f.locator("input[name=street]").inputValue()}`);
    expect(await f.locator("input[name=city]").inputValue() === "Praha 2" && await f.locator("input[name=zip]").inputValue() === "120 00", `přidání domu: obec/PSČ z adresy (${stav})`);
    expect(stav.includes("07692684"), `přidání domu: podle adresy se neukázalo IČO SVJ: ${stav}`);
  }, page);

  await step("SVJ: plakát s QR kódem pro vchod", async () => {
    await checkPage(page, "/dum", errors);
    await Promise.all([page.waitForURL(/\/dum\/plakat\//, { timeout: 30000 }), page.click("a:has-text('Vytisknout plakát')")]);
    const p = page.locator("[data-testid=plakat]");
    expect(await p.locator("svg").count() > 0, "plakát bez QR kódu");
    expect(flat(await p.innerText()).includes("Zkušební 12"), "plakát bez adresy domu");
  }, page);

  await step("SVJ: jednotka a vlastník", async () => {
    // bez zapsaných jednotek nabídne formulář závady odkaz na jejich zapsání (ne výběr s jedinou položkou)
    await checkPage(page, "/dum/zavady", errors);
    const bez = page.locator("[data-testid=nova-zavada] [data-testid=zavada-bez-jednotek]");
    expect(await bez.count() === 1 && await bez.locator("a[href='/dum/jednotky']").count() === 1, "závada bez jednotek: chybí odkaz Zapsat jednotky");
    await checkPage(page, "/dum/jednotky", errors);
    const f = page.locator("[data-testid=nova-jednotka]");
    await f.locator("input[name=label]").fill("12");
    await f.locator("input[name=floor]").fill("3");
    await f.locator("input[name=area]").fill("68,5");
    await f.locator("input[name=share]").fill("685/10000");
    await f.locator("button.btn-primary").click();
    await f.locator("[role=status]").waitFor({ timeout: 30000 });
    const row = page.locator("[data-testid=jednotky-seznam] details").filter({ hasText: "68,5 m²" }).first();
    await row.waitFor({ timeout: 15000 });
    await row.locator("summary").first().click();
    const pf = row.locator("[data-testid=pridat-osobu]");
    await pf.locator("input[name=name]").fill("Jana Zkušební");
    await pf.locator("input[name=email]").fill(`test-e2e-${st.run}-vlastnik@example.com`);
    await pf.locator("button.btn-primary").click();
    await pf.locator("[role=status]").waitFor({ timeout: 30000 });
    await page.reload({ waitUntil: "networkidle" });
    const text = flat(await page.locator("[data-testid=jednotky-seznam]").innerText());
    expect(text.includes("Jana Zkušební (vlastník)") && text.includes("685/10000"), `seznam jednotek: ${text.slice(0, 200)}`);
    await checkPage(page, "/dum/zavady", errors);
    const opts = flat(await page.locator("[data-testid=nova-zavada] select[name=unit]").innerText());
    expect(opts.includes("Společné prostory") && opts.includes("Jednotka 12"), `výběr jednotky u závady: ${opts}`);
  }, page);

  await step("SVJ: neplatný odkaz pro hlášení ukáže srozumitelnou zprávu", async () => {
    const { page: z } = await newPage();
    const r = await z.goto(base + "/zavada/" + "0".repeat(32), { waitUntil: "networkidle" });
    expect((r?.status() ?? 0) < 500, `HTTP ${r?.status()}`);
    expect(await z.locator("[data-testid=zavada-form]").count() === 0 && /neplatí|neplatný|nefunguje/i.test(await z.locator("main").innerText()), "neplatný odkaz ukazuje formulář");
    await z.context().close();
  }, page);

  await step("SVJ: hlášení závady odkazem bez přihlášení, s fotkou", async () => {
    expect(reportPath, "chybí odkaz z předchozího kroku");
    const { page: z, errors: ze } = await newPage();
    await checkPage(z, reportPath, ze);
    expect(flat(await z.locator("main").innerText()).includes("Zkušební 12"), "formulář neukazuje adresu domu");
    const f = z.locator("[data-testid=zavada-form]");
    await f.locator("input[name=title]").fill(defectTitle);
    await f.locator("input[name=location]").fill("sklep, kóje 12");
    await f.locator("textarea[name=description]").fill("Ze stropu ve sklepě kape voda na regály, asi od stoupačky. Trvá to od včerejška.");
    await z.locator("[data-testid=defect-photos]").setInputFiles([await pngFile(z, "zavada.png", "Kape voda")]);
    await z.locator("button[aria-label='Odebrat fotku']").waitFor({ timeout: 60000 });
    await f.locator("input[name=name]").fill("Petr Zkušební, byt 12");
    await f.locator("input[name=email]").fill(reporter);
    await f.locator("button.btn-primary").click();
    const ok = z.locator("[data-testid=zavada-odeslano]");
    await ok.waitFor({ timeout: 30000 });
    expect(/závada č\. \d+ je nahlášená/.test(flat(await ok.innerText())), `potvrzení: ${await ok.innerText()}`);
    expect(ze.length === 0, `chyba v prohlížeči – ${ze[0]}`);
    await z.context().close();
  }, page);

  await step("SVJ: závada v seznamu, detail s fotkou a historií", async () => {
    await checkPage(page, "/dum/zavady", errors);
    const list = page.locator("[data-testid=zavady-seznam]");
    await Promise.all([page.waitForURL(/\/dum\/zavady\/[0-9a-f-]{36}$/, { timeout: 30000 }), list.locator("a", { hasText: defectTitle }).first().click()]);
    defectUrl = page.url();
    await checkPage(page, new URL(defectUrl).pathname, errors);
    const img = page.locator("[data-testid=zavada-fotky] img").first();
    await img.waitFor({ timeout: 15000 });
    await img.scrollIntoViewIfNeeded();
    await img.evaluate((i) => i.complete && i.naturalWidth > 0 ? null : new Promise((ok, ko) => { i.onload = ok; i.onerror = () => ko(new Error("fotka závady se nenačetla")); }));
    const hist = flat(await page.locator("[data-testid=zavada-historie]").innerText());
    expect(hist.includes("Nahlášeno odkazem – Petr Zkušební"), `historie: ${hist.slice(0, 200)}`);
    expect(flat(await page.locator("main").innerText()).includes(reporter), "detail neukazuje e-mail nahlašovatele");
  }, page);

  await step("SVJ: změna stavu závady a oznámení nahlašovateli e-mailem", async () => {
    expect(defectUrl, "chybí detail závady");
    await page.goto(defectUrl, { waitUntil: "networkidle" });
    const sf = page.locator("[data-testid=zavada-stav-form]");
    await sf.locator("select[name=status]").selectOption("resi_se");
    await sf.locator("button").click();
    await page.waitForFunction(() => document.querySelector("[data-testid=zavada-stav]")?.textContent?.includes("Řeší se"), null, { timeout: 30000 });
    await page.waitForFunction(() => document.querySelector("[data-testid=zavada-historie]")?.textContent?.includes("Stav: Řeší se"), null, { timeout: 30000 });
    const tf = page.locator("[data-testid=oznamit-nahlasovateli]");
    await tf.locator("textarea[name=message]").fill("Instalatér přijde v pondělí dopoledne.");
    await tf.locator("button.btn-primary").click();
    await tf.locator("[role=status]").waitFor({ timeout: 30000 });
  }, page);

  await step("SVJ: oprava ze závady převezme popis", async () => {
    expect(defectUrl, "chybí detail závady");
    await page.goto(defectUrl, { waitUntil: "networkidle" });
    await Promise.all([page.waitForURL(/\/dum\/opravy\/[0-9a-f-]{36}$/, { timeout: 30000 }), page.locator("[data-testid=zalozit-opravu] button.btn-primary").click()]);
    repairUrl = page.url();
    await checkPage(page, new URL(repairUrl).pathname, errors);
    const t = await page.inputValue("[data-testid=oprava-form] input[name=title]");
    expect(t === `Oprava: ${defectTitle}`, `oprava nepřevzala název závady: ${t}`);
    expect((await page.inputValue("[data-testid=oprava-form] textarea[name=description]")).includes("kape voda"), "oprava nepřevzala popis závady");
  }, page);

  await step("SVJ: poptávka dodavatelům z opravy (čeká na potvrzení e-mailem)", async () => {
    expect(repairUrl, "chybí oprava");
    await page.goto(repairUrl, { waitUntil: "networkidle" });
    const f = page.locator("[data-testid=oprava-poptavka]");
    await f.locator("select[name=category]").selectOption("instalace");
    await f.locator("input[name=budget_min]").fill("5000");
    await f.locator("input[name=budget_max]").fill("15000");
    await f.locator("input[name=contact_phone]").fill("777 123 456");
    await f.locator("input[name=contact_email]").fill(`delivered+e2e-${st.run}-svj@resend.dev`);
    await f.locator("button.btn-primary").click();
    const box = page.locator("[data-testid=oprava-nabidky]");
    await box.waitFor({ timeout: 30000 });
    expect(/Čeká na potvrzení/.test(await box.innerText()), `stav poptávky: ${await box.innerText()}`);
    await page.waitForFunction(() => document.querySelector("[data-testid=oprava-stav]")?.textContent?.includes("Poptávka"), null, { timeout: 15000 });
  }, page);

  await step("SVJ: faktura k opravě jako příloha (PDF), otevře se", async () => {
    await page.goto(repairUrl, { waitUntil: "networkidle" });
    await page.locator("[data-testid=oprava-priloha]").setInputFiles(await pdfFile(`faktura-svj-${tag}.pdf`, `<h1>Faktura SVJ ${tag}</h1>`));
    const a = page.locator("[data-testid=prilohy] a", { hasText: `faktura-svj-${tag}.pdf` });
    await a.waitFor({ timeout: 60000 });
    const res = await page.request.get(base + (await a.getAttribute("href")));
    expect(res.ok() && /pdf/.test(res.headers()["content-type"] ?? ""), `příloha: HTTP ${res.status()} ${res.headers()["content-type"]}`);
  }, page);

  await step("SVJ: oprava zaplacena → stav Zaplaceno a závada Vyřešeno", async () => {
    await page.goto(repairUrl, { waitUntil: "networkidle" });
    const f = page.locator("[data-testid=oprava-form]");
    await f.locator("input[name=supplier_name]").fill("Instalatér Zkušební");
    await f.locator("input[name=price_final]").fill("12 400");
    await f.locator("input[name=invoice_number]").fill(`FV-${tag}`);
    await f.locator("input[name=handed_over_on]").fill(today);
    await f.locator("input[name=paid_on]").fill(today);
    await f.locator("button.btn-primary").click();
    await f.locator("[role=status]").waitFor({ timeout: 30000 });
    await page.reload({ waitUntil: "networkidle" });
    expect((await page.locator("[data-testid=oprava-stav]").innerText()).includes("Zaplaceno"), `stav opravy: ${await page.locator("[data-testid=oprava-stav]").innerText()}`);
    await page.goto(defectUrl, { waitUntil: "networkidle" });
    expect((await page.locator("[data-testid=zavada-stav]").innerText()).includes("Vyřešeno"), "závada po zaplacení opravy není vyřešená");
  }, page);

  await step("SVJ: revize – příští termín z intervalu, zapsání provedení, revizní zpráva", async () => {
    const d = new Date(Date.now() + 10 * 86400000); d.setFullYear(d.getFullYear() - 5);
    const last = isoDate(d);
    await checkPage(page, "/dum/revize", errors);
    const f = page.locator("[data-testid=nova-revize]");
    await f.locator("select[name=kind]").selectOption("elektro");
    expect(await f.locator("input[name=interval_months]").inputValue() === "60", "u elektro se nepředvyplnilo 60 měsíců");
    await f.locator("input[name=last_on]").fill(last);
    await f.locator("button.btn-primary").click();
    await f.locator("[role=status]").waitFor({ timeout: 30000 });
    await page.reload({ waitUntil: "networkidle" });
    const row = page.locator("[data-testid=revize-seznam] details").filter({ hasText: "Revize elektroinstalace" }).first();
    const sum = flat(await row.locator("summary").innerText());
    expect(/za (9|10|11) dní/.test(sum), `termín revize: ${sum}`);
    await row.locator("summary").click();
    const done = row.locator("[data-testid=revize-provedena]");
    await done.locator("button.btn-primary").click();
    await done.locator("[role=status]").waitFor({ timeout: 30000 });
    const n = new Date(); n.setFullYear(n.getFullYear() + 5);
    await page.reload({ waitUntil: "networkidle" });
    const row2 = page.locator("[data-testid=revize-seznam] details").filter({ hasText: "Revize elektroinstalace" }).first();
    const sum2 = flat(await row2.locator("summary").innerText());
    expect(sum2.includes(fmtIso(isoDate(n))) && sum2.includes(`naposledy ${fmtIso(isoDate(new Date()))}`), `po zapsání provedení: ${sum2}`);  // dnešek až teď – test může běžet přes půlnoc
    await row2.locator("summary").click();
    await row2.locator("[data-testid=revize-priloha]").setInputFiles(await pdfFile(`revize-${tag}.pdf`, "<h1>Revizní zpráva</h1>"));
    await row2.locator("[data-testid=prilohy] a", { hasText: `revize-${tag}.pdf` }).waitFor({ timeout: 60000 });
  }, page);

  await step("SVJ: zaplacená oprava se sama zapsala do nákladů (jen pro čtení, odkaz na opravu)", async () => {
    await checkPage(page, "/dum/naklady", errors);
    const row = page.locator("[data-testid=naklady-seznam] details").filter({ hasText: "z opravy" }).first();
    const sum = flat(await row.locator("summary").innerText());
    expect(sum.includes("Instalatér Zkušební") && /12 400,00 Kč/.test(sum) && sum.includes("Opravy a údržba") && sum.includes(`FV-${tag}`), `náklad z opravy: ${sum}`);
    await row.locator("summary").click();
    expect(await row.locator("a", { hasText: "u opravy" }).count() === 1 && await row.locator("form button.btn-primary").count() === 0, "náklad z opravy jde upravit přímo");
  }, page);

  await step("SVJ: ruční náklad (úklid) a příjem (fond oprav) s dokladem PDF", async () => {
    await checkPage(page, "/dum/naklady", errors);
    const f = page.locator("[data-testid=novy-naklad]");
    await f.locator("select[name=kind]").selectOption("naklad");
    await f.locator("select[name=category]").selectOption("uklid");
    await f.locator("input[name=amount]").fill("1 500");
    await f.locator("input[name=counterparty]").fill(`Úklid Zkušební ${tag}`);
    await f.locator("input[name=document_number]").fill(`U-${tag}`);
    await f.locator("button.btn-primary").click();
    await f.locator("[role=status]").waitFor({ timeout: 30000 });
    await f.locator("select[name=kind]").selectOption("prijem");
    expect(await f.locator("select[name=category] option[value=fond_oprav]").count() === 1, "u příjmu chybí kategorie Fond oprav");
    await f.locator("select[name=category]").selectOption("fond_oprav");
    await f.locator("input[name=amount]").fill("60000");
    await f.locator("input[name=counterparty]").fill(`Vlastníci ${tag}`);
    await f.locator("button.btn-primary").click();
    await f.locator("[role=status]").filter({ hasText: "Příjem" }).waitFor({ timeout: 30000 });
    await page.reload({ waitUntil: "networkidle" });
    const s2 = flat(await page.locator("[data-testid=naklady-souhrn]").innerText());
    expect(/13 900,00 Kč/.test(s2) && /60 000,00 Kč/.test(s2) && /46 100,00 Kč/.test(s2), `souhrn nákladů a příjmů: ${s2}`);
    const row = page.locator("[data-testid=naklady-seznam] details").filter({ hasText: `Úklid Zkušební ${tag}` }).first();
    await row.locator("summary").click();
    await row.locator("[data-testid=naklad-priloha]").setInputFiles(await pdfFile(`uklid-${tag}.pdf`, "<h1>Faktura za úklid</h1>"));
    const a = row.locator("[data-testid=prilohy] a", { hasText: `uklid-${tag}.pdf` });
    await a.waitFor({ timeout: 60000 });
    const res = await page.request.get(base + (await a.getAttribute("href")));
    expect(res.ok() && /pdf/.test(res.headers()["content-type"] ?? ""), `doklad k nákladu: HTTP ${res.status()}`);
  }, page);

  await step("SVJ: rozpočet – plán, čerpání, rozpočítání na jednotku podle podílu, CSV", async () => {
    await checkPage(page, "/dum/rozpocet", errors);
    const f = page.locator("[data-testid=rozpocet-form]");
    await f.locator("input[name=plan_naklad_opravy]").fill("50 000");
    await f.locator("input[name=plan_prijem_fond_oprav]").fill("60 000");
    await f.locator("button.btn-primary").click();
    await f.locator("[role=status]").waitFor({ timeout: 30000 });
    await page.reload({ waitUntil: "networkidle" });
    const costs = flat(await page.locator("[data-testid=rozpocet-naklad]").innerText());
    expect(/Opravy a údržba 50 000,00 Kč 12 400,00 Kč 25 %/.test(costs), `plán vs. skutečnost oprav: ${costs}`);
    expect(/Úklid a zahrada — 1 500,00 Kč/.test(costs), `úklid bez plánu: ${costs}`);
    const units = flat(await page.locator("[data-testid=rozpocet-jednotky]").innerText());
    // 50 000 Kč × 685/10000 = 3 425 Kč ročně, 285,42 Kč měsíčně; skutečnost 13 900 × 0,0685 = 952,15 Kč
    expect(/12 Jana Zkušební 685\/10000 3 425,00 Kč 285,42 Kč 952,15 Kč/.test(units), `rozpočítání na jednotku: ${units}`);
    const csv = await page.request.get(base + `/dum/rozpocet/export?rok=${today.slice(0, 4)}`);
    const text = await csv.text();
    expect(csv.ok() && /attachment/.test(csv.headers()["content-disposition"] ?? "") && text.includes("Opravy a údržba;50000,00;12400,00;25 %")
      && text.includes("12;Jana Zkušební;685/10000;3425,00;285,42;952,15"), `CSV rozpočtu: HTTP ${csv.status()} ${text.slice(0, 400)}`);
    await checkPage(page, "/dum", errors);
    const o = flat(await page.locator("[data-testid=prehled-naklady]").innerText());
    expect(/Vyčerpáno 28 %/.test(o), `přehled hospodaření: ${o}`);
  }, page);

  await step("SVJ: pozvánka do výboru – odeslání, čeká na přijetí, zrušení; neplatný odkaz", async () => {
    const who = `delivered+e2e-${st.run}-vybor@resend.dev`;
    await checkPage(page, "/dum/nastaveni", errors);
    expect((await page.locator("[data-testid=vybor-clenove]").innerText()).includes("(vy)"), "v seznamu výboru chybím já");
    const f = page.locator("[data-testid=vybor-pozvat]");
    await f.locator("input[name=email]").fill(who);
    await f.locator("select[name=role]").selectOption("vybor");
    await f.locator("button.btn-primary").click();
    const ok = f.locator("[role=status]");
    await ok.waitFor({ timeout: 30000 });
    expect((await ok.innerText()).includes("Pozvánka odeslána"), `pozvánka: ${await ok.innerText()}`);
    await page.reload({ waitUntil: "networkidle" });
    const inv = page.locator("[data-testid=vybor-pozvanky] li").filter({ hasText: who });
    expect(/čeká na přijetí/.test(await inv.innerText()), `pozvánka v seznamu: ${await inv.innerText()}`);
    await inv.locator("button", { hasText: "Zrušit pozvánku" }).click();
    await page.waitForFunction((e) => !document.querySelector("[data-testid=vybor-pozvanky]")?.textContent?.includes(e), who, { timeout: 30000 });
    await page.goto(base + "/pozvanka-svj?t=" + "ab".repeat(32), { waitUntil: "networkidle" });
    expect((await page.locator("[data-testid=pozvanka-svj]").innerText()).includes("Pozvánka neplatí"), "neplatný odkaz pozvánky");
  }, page);

  await step("SVJ: přehled s daty", async () => {
    await checkPage(page, "/dum", errors);
    const t = flat(await page.locator("main").innerText());
    expect(/Jednotky 1 /.test(t) || /Jednotky\s*1/.test(t), `přehled: ${t.slice(0, 300)}`);
  }, page);
  for (const p of ["/dum/zavady?vse=1", "/dum/opravy", "/dum/revize", "/dum/naklady", "/dum/rozpocet", "/dum/jednotky"]) {
    await step(`SVJ: stránka s daty ${p}`, () => checkPage(page, p, errors), page);
  }

  await step("SVJ úklid: smazat fotky a přílohy z úložiště", async () => {
    const sb = await supabaseAs(st.email);
    const { data: list, error } = await sb.from("svj").select("id").eq("name", SVJ_NAME);
    if (error) throw error;
    for (const s of list ?? []) {
      const { data: ds, error: e2 } = await sb.from("svj_defects").select("photos_folder").eq("svj_id", s.id);
      if (e2) throw e2;
      s.svj_defects = ds ?? [];
    }
    let left = 0;
    for (const s of list ?? []) {
      for (const [bucket, prefixes] of [["svj-files", [s.id]], ["svj-photos", s.svj_defects.map((d) => d.photos_folder).filter(Boolean)]]) {
        for (const pre of prefixes) {
          const ls = async () => ((await sb.storage.from(bucket).list(pre, { limit: 1000 })).data ?? []).filter((f) => f.id).map((f) => `${pre}/${f.name}`);
          const names = await ls();
          if (names.length) { const { error: e } = await sb.storage.from(bucket).remove(names); if (e) throw e; }
          left += (await ls()).length;
        }
      }
    }
    expect((list ?? []).length > 0, "zkušební SVJ nenalezeno");
    expect(left === 0, `v úložišti SVJ zůstalo ${left} souborů`);
  }, page);
}

/** Práce v jednotlivých modulech – každý krok něco opravdu uloží a zkontroluje výsledek. */
async function moduly(page, errors, jobUrl, run) {
  const stock = `Malířská barva ${run}`, car = `Dodávka ${run}`;
  const ok = async (text) => page.waitForSelector(`[role=status]:has-text("${text}")`, { timeout: 30000 });

  await step("vzhled dokladů: 9 barev (i červená) + odstín, výběr se hned uloží a projeví v náhledu", async () => {
    await page.goto(base + "/app/nastaveni/faktura", { waitUntil: "networkidle" });
    const radios = page.locator("[role=radiogroup][aria-labelledby=barva] [role=radio]");
    const checked = page.locator("[role=radiogroup][aria-labelledby=barva] [role=radio][aria-checked=true]");
    expect((await radios.count()) === 9, `barev dokladů je ${await radios.count()}, ne 9`);
    expect((await page.locator("[role=radio]", { hasText: "Červená" }).count()) === 1, "chybí červená barva");
    await page.locator("[role=radio]", { hasText: "Vínová" }).click();
    await page.waitForSelector("[role=status]:has-text('Uloženo')", { timeout: 15000 });
    await page.reload({ waitUntil: "networkidle" });
    expect((await checked.innerText()).includes("Vínová"), "vínová se neuložila");
    const preview = page.locator("section[aria-label='Náhled faktury']");
    expect(/#a4262c|rgb\(164, 38, 44\)/i.test(await preview.innerHTML()), "náhled faktury nemá vínovou barvu");
    // Tónování odstínu: 5 stupňů od nejsvětlejšího po nejtmavší, uloží se a ztmaví náhled.
    const shades = page.locator("[data-testid=odstin] [role=radio]");
    expect((await shades.count()) === 5, `odstínů je ${await shades.count()}, ne 5`);
    expect((await shades.first().getAttribute("aria-label")) === "Nejsvětlejší" && (await shades.last().getAttribute("aria-label")) === "Nejtmavší", "odstíny nejsou od nejsvětlejšího po nejtmavší");
    await shades.last().click();
    await page.waitForSelector("[role=status]:has-text('Uloženo')", { timeout: 15000 });
    await page.reload({ waitUntil: "networkidle" });
    expect((await shades.last().getAttribute("aria-checked")) === "true", "nejtmavší odstín se neuložil");
    expect((await checked.innerText()).includes("Vínová"), "změna odstínu změnila barvu");
    const dark = await preview.innerHTML();
    expect(/#5f161a|rgb\(95, 22, 26\)/i.test(dark) && !/rgb\(164, 38, 44\)/.test(dark), "náhled nemá nejtmavší vínovou");
    await page.locator("[data-testid=odstin] [role=radio][aria-label='Základní']").click();
    await page.waitForSelector("[role=status]:has-text('Uloženo')", { timeout: 15000 });
    await page.locator("[role=radio]", { hasText: "Oranžová" }).click();
    await page.waitForSelector("[role=status]:has-text('Uloženo')", { timeout: 15000 });
    await page.reload({ waitUntil: "networkidle" });
    expect((await shades.nth(2).getAttribute("aria-checked")) === "true" && (await checked.innerText()).includes("Oranžová"), "vzhled se nevrátil na oranžovou");
  }, page);

  await step("nastavení: bankovní účet (pro QR Platbu)", async () => {
    await page.goto(base + "/app/nastaveni", { waitUntil: "networkidle" });
    await page.fill("#bank_account", "2225294002/5500");
    await page.locator("#bank_account").blur();
    await page.waitForSelector("text=IBAN CZ", { timeout: 10000 });
    await visible(page, "button", /^Uložit nastavení$/).click();
    await ok("Uloženo");
  }, page);

  await step("zákazníci: nová soukromá osoba (jméno, příjmení, telefon, e-mail, účet, adresa) a firma podle IČO", async () => {
    await page.goto(base + "/app/zakaznici", { waitUntil: "networkidle" });
    // soukromá osoba: bez IČO, jméno a příjmení zvlášť, kontrola čísla účtu už při psaní
    expect(await page.locator("#c-ico").count() === 0, "u soukromé osoby se nemá ptát na IČO");
    await page.fill("#c-first", "Petra");
    await page.fill("#c-last", "Testová");
    await page.fill("#c-phone", "+420 777 123 456");
    await page.fill("#c-email", "delivered+e2e-zakaznik@resend.dev");
    await page.fill("#c-account", "123456789/0800");
    await page.locator("#c-account").blur();
    await page.waitForSelector("#c-account-err", { timeout: 5000 });
    await page.fill("#c-account", "2225294002/5500");
    await page.fill("#c-street", "Lipová 12");
    await page.fill("#c-city", "Brno");
    await visible(page, "button", /^Uložit zákazníka$/).click();
    await ok("Uloženo: Petra Testová");
    expect((await page.inputValue("#c-first")) === "", "po uložení se formulář nevyčistil");
    // firma: IČO povinné, název z ARES (zkušební IČO v ARES není – název se doplní ručně), účet, telefon, e-mail
    await page.reload({ waitUntil: "networkidle" });
    await page.locator("label", { hasText: /^Firma \(IČO\)$/ }).click();
    await page.waitForSelector("#c-ico");
    expect(await page.locator("#c-first").count() === 0, "u firmy se nemá ptát na jméno a příjmení");
    await page.fill("#c-ico", "00000019");
    await page.fill("#c-name", "TEST e2e zákazník firma");
    await page.fill("#c-phone", "+420 777 654 321");
    await page.fill("#c-email", "delivered+e2e-zakaznik-firma@resend.dev");
    await page.fill("#c-account", "CZ65 0800 0000 1920 0014 5399");
    await visible(page, "button", /^Uložit zákazníka$/).click();
    await ok("Uloženo: TEST e2e zákazník firma");
    await page.reload({ waitUntil: "networkidle" });
    const list = await page.locator("main").innerText();
    expect(list.includes("Petra Testová") && list.includes("TEST e2e zákazník firma"), "zákazníci chybí v seznamu");
    expect(list.includes("Účet 2225294002/5500"), "u soukromé osoby chybí číslo účtu");
    expect(list.includes("Účet CZ6508000000192000145399"), "u firmy chybí číslo účtu (IBAN)");
    expect(list.includes("IČO 00000019"), "u firmy chybí IČO");
  }, page);

  await step("zaměstnanci: nový zaměstnanec se sazbou", async () => {
    await page.goto(base + "/app/zamestnanci", { waitUntil: "networkidle" });
    await page.fill("#e-name", "Karel Pomocník");
    await page.fill("#e-hour", "320");
    await page.fill("#e-day", "2600");
    await page.getByRole("button", { name: "Přidat zaměstnance" }).click();
    await ok("Přidáno: Karel Pomocník");
  }, page);

  await step("sklad: položka, příjem a výdej", async () => {
    await page.goto(base + "/app/sklad", { waitUntil: "networkidle" });
    await page.fill("#new-name", stock);
    await page.fill("#new-price", "520");
    await page.fill("#new-qty", "10");
    await visible(page, "button", /^Přidat na sklad$/).click();
    await ok(`Přidáno: ${stock}`);
    await page.reload({ waitUntil: "networkidle" });
    const item = page.locator("details", { hasText: stock }).first();
    await item.locator("summary").click();
    await item.locator("label", { hasText: /^Příjem$/ }).click();
    await item.locator("input[name=qty]").fill("5");
    await item.locator("button", { hasText: /^Přijmout$/ }).click();
    await item.locator(`[role=status]:has-text("Nový stav: 15")`).waitFor({ timeout: 30000 });
    await item.locator("label", { hasText: /^Výdej$/ }).click();
    await item.locator("input[name=qty]").fill("3");
    await item.locator("button", { hasText: /^Vydat$/ }).click();
    await item.locator(`[role=status]:has-text("Nový stav: 12")`).waitFor({ timeout: 30000 });
  }, page);

  await step("stroje: auto na naftu – cena za km z aktuální ceny paliva", async () => {
    await page.goto(base + "/app/stroje", { waitUntil: "networkidle" });
    await page.fill("#new-name", car);
    await page.fill("#new-purchase", "300000");
    await page.fill("#new-life", "300000");
    await page.fill("#new-fuelUse", "8,5");
    await page.locator("[role=status]:visible", { hasText: "Palivo na 1 km" }).first().waitFor({ timeout: 10000 });
    await page.locator("[role=status]:visible", { hasText: "za km" }).first().waitFor({ timeout: 10000 });
    await page.getByRole("button", { name: "Přidat", exact: true }).click();
    await ok(`Přidáno: ${car}`);
  }, page);

  await step("výdaje: ruční výdaj", async () => {
    await page.goto(base + "/app/vydaje/novy", { waitUntil: "networkidle" });
    await page.fill("#e-supplier", "Barvy Laky test");
    await page.fill("#e-total", "1250");
    await page.fill("#e-desc", "Barva a štětce");
    // Rozpis: celková částka → základ a DPH 21 %; doklad na cizí IČO ukáže varování
    await page.click("button:has-text('Rozpočítat 21 %')");
    expect(await page.inputValue("#vr-base-0") === "1033,06" && await page.inputValue("#vr-vat-0") === "216,94",
      `rozpočet 21 %: ${await page.inputValue("#vr-base-0")} + ${await page.inputValue("#vr-vat-0")}`);
    await page.fill("#e-buyer-ico", "25020137");
    await page.waitForSelector("[role=alert]:has-text('jiné IČO')", { timeout: 5000 });
    await page.fill("#e-buyer-ico", "00000019");
    expect(await page.locator("[role=alert]:has-text('jiné IČO')").count() === 0, "varování zůstalo i u vlastního IČO");
    await Promise.all([page.waitForURL(/\/app\/vydaje$/, { timeout: 30000 }), visible(page, "button", /^Uložit výdaj$/).click()]);
    expect((await page.locator("main").innerText()).includes("Barvy Laky test"), "výdaj chybí v seznamu");
    // po otevření je rozpis uložený
    await page.click("a:has-text('Barvy Laky test')");
    await page.waitForSelector("#vr-base-0", { timeout: 15000 });
    expect(await page.inputValue("#vr-base-0") === "1033,06" && await page.inputValue("#e-buyer-ico") === "00000019", "rozpis nebo odběratel se neuložil");
  }, page);

  await step("pokladna: příjmový pokladní doklad", async () => {
    await page.goto(base + "/app/listiny/nova?typ=prijmovy-doklad", { waitUntil: "networkidle" });
    await page.fill("#cpName", "Jan Zákazník");
    await page.fill("#amount", "2000");
    await page.fill("#purpose", "Záloha na výmalbu");
    await Promise.all([page.waitForURL(/\/app\/doklady\/[0-9a-f-]{36}$/, { timeout: 30000 }), visible(page, "button", /^Vystavit$/).click()]);
    await checkPage(page, "/app/pokladna", errors);
    expect((await page.locator("main").innerText()).includes("Záloha na výmalbu"), "doklad chybí v pokladně");
  }, page);

  let contractUrl = "";
  await step("smlouva o dílo ze zakázky + podpis prstem (zhotovitel)", async () => {
    const jobId = jobUrl.split("/").pop();
    await page.goto(`${base}/app/doklady/nova?zakazka=${jobId}&typ=smlouva`, { waitUntil: "networkidle" });
    await Promise.all([page.waitForURL(/\/app\/doklady\/[0-9a-f-]{36}$/, { timeout: 60000 }), visible(page, "button", /^Vystavit smlouvu a předávací protokol$/).click()]);
    contractUrl = page.url();
    expect((await page.locator("main").innerText()).includes("v elektronické podobě (PDF)"), "ve smlouvě chybí souhlas s elektronickou fakturou");
    await page.locator("li", { hasText: "Za zhotovitele" }).locator("button", { hasText: /^Podepsat zde$/ }).click();
    await signInDialog(page, "Tomáš Řemeslník");
    await page.waitForSelector("text=✓ Tomáš Řemeslník", { timeout: 30000 });
  }, page);

  await step("smlouva: zákazník podepíše odkazem na svém telefonu", async () => {
    expect(contractUrl, "chybí smlouva");
    await page.locator("li", { hasText: "Za objednatele" }).locator("button", { hasText: /^Poslat odkaz$/ }).click();
    await page.click("text=Jen vytvořit odkaz");
    await page.waitForSelector("#sign-url", { timeout: 30000 });
    const path = new URL(await page.inputValue("#sign-url")).pathname;
    const { page: z, errors: ze } = await newPage();
    await checkPage(z, path, ze);
    await z.locator("button", { hasText: /^Podepsat prstem$/ }).first().click();
    await signInDialog(z, "Jan Zákazník");
    await z.waitForSelector("h1:has-text('Podepsáno')", { timeout: 30000 });
    await z.context().close();
    await page.goto(contractUrl, { waitUntil: "networkidle" });
    expect(/podepsaný oběma stranami/.test(await page.locator("main").innerText()), "smlouva není podepsaná oběma stranami");
    await pdfDownload(page);
  }, page);

  await step("listiny: dodací list – stav odesláno/zrušeno, smazání; smlouvu s protokolem smazat nejde", async () => {
    const jobId = jobUrl.split("/").pop();
    await page.goto(`${base}/app/listiny/nova?typ=dodaci-list&zakazka=${jobId}`, { waitUntil: "networkidle" });
    await Promise.all([page.waitForURL(/\/app\/doklady\/[0-9a-f-]{36}$/, { timeout: 30000 }), visible(page, "button", /^Vystavit$/).click()]);
    const dl = page.url();
    const sel = page.locator("[data-testid=listina-stav]");
    for (const value of ["sent", "canceled", "issued"]) {
      await sel.selectOption(value);
      await page.waitForFunction(() => !document.querySelector("[data-testid=listina-stav]")?.disabled, null, { timeout: 30000 });
      await page.goto(dl, { waitUntil: "networkidle" });
      expect(await sel.inputValue() === value, `stav dodacího listu ${value} se neuložil: ${await sel.inputValue()}`);
    }
    page.once("dialog", (d) => d.accept());
    await Promise.all([page.waitForURL(/\/app\/zakazky\/[0-9a-f-]{36}$/, { timeout: 60000 }), page.locator("[data-testid=smazat-listinu]").click()]);
    const res = await page.goto(dl, { waitUntil: "networkidle" });
    expect(res.status() === 404, `smazaný dodací list jde dál otevřít (HTTP ${res.status()})`);
    await page.goto(contractUrl, { waitUntil: "networkidle" });
    expect(await page.locator("[data-testid=smazat-listinu]").isDisabled(), "smlouvu s předávacím protokolem jde smazat");
  }, page);

  await step("smlouva: oba podpisy mají časové razítko RFC 3161 (ověřitelné openssl)", async () => {
    expect(contractUrl, "chybí smlouva");
    // razítko se ukládá hned při podpisu; když autorita neodpověděla, doplní se po otevření dokladu
    for (let i = 0; i < 4 && (await page.locator("[data-testid^=razitko-]").count()) < 2; i++) {
      await page.waitForTimeout(3000);
      await page.goto(contractUrl, { waitUntil: "networkidle" });
    }
    expect((await page.locator("[data-testid^=razitko-]").count()) === 2, "podpisy nemají časové razítko");
    expect(/Časové razítko RFC 3161/.test(await page.locator("main").innerText()), "na smlouvě chybí poznámka o časovém razítku");
    const href = await page.locator("[data-testid=razitko-customer] a").getAttribute("href");
    const res = await page.request.get(new URL(href, base).toString());
    expect(res.status() === 200, `stažení razítka: HTTP ${res.status()}`);
    const der = await res.body();
    const digest = res.headers()["x-signature-sha256"];
    expect(der[0] === 0x30 && der.length > 1000 && /^[0-9a-f]{64}$/.test(digest ?? ""), "stažené razítko není token RFC 3161");
    const { execFileSync } = await import("node:child_process");
    const { writeFileSync, mkdtempSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const file = `${mkdtempSync(`${tmpdir()}/razitko-`)}/r.tst`;
    writeFileSync(file, der);
    const tsa = (await page.locator("[data-testid=razitko-customer]").innerText()).includes("DigiCert");
    if (tsa) {
      // DigiCert je v běžném úložišti certifikátů: plné kryptografické ověření razítka proti otisku podpisu
      const out = execFileSync("openssl", ["ts", "-verify", "-token_in", "-in", file, "-digest", digest, "-CAfile", "/etc/ssl/certs/ca-certificates.crt"], { stdio: "pipe" }).toString();
      expect(/Verification: OK/.test(out), "openssl razítko neověřil");
    }
  }, page);

  await step("rychlá faktura bez zakázky", async () => {
    await page.goto(base + "/app/faktury/rychla", { waitUntil: "networkidle" });
    if (await page.locator("#q-client").count()) await page.selectOption("#q-client", "");
    await page.click("button:has-text('Soukromá osoba')");
    await page.fill("#q-name", "Eva Rychlá");
    await page.fill("input[aria-label='Popis položky 1']", "Oprava omítky");
    await page.getByLabel(/^Cena\/j/).first().fill("1500");
    await Promise.all([page.waitForURL(/\/app\/doklady\/[0-9a-f-]{36}\?rychla=1$/, { timeout: 60000 }), visible(page, "button", /^Vystavit fakturu$/).click()]);
    await page.waitForSelector("[aria-label='Faktura vystavena']", { timeout: 30000 });
    await pdfDownload(page);
  }, page);

  await step("neplátce: zapomenutá faktura s datem vystavení 1. 1. letošního roku; loňské datum nejde", async () => {
    const year = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" }).format(new Date()).slice(0, 4);
    await page.goto(base + "/app/faktury/rychla", { waitUntil: "networkidle" });
    const field = page.locator("#q-vystaveni");
    expect(await field.getAttribute("min") === `${year}-01-01` && await field.getAttribute("max") === `${year}-12-31`, "datum vystavení nemá rozsah letošního roku");
    if (await page.locator("#q-client").count()) await page.selectOption("#q-client", "");
    await page.click("button:has-text('Soukromá osoba')");
    await page.fill("#q-name", "Jan Zapomenutý");
    await page.fill("input[aria-label='Popis položky 1']", "Výměna baterie");
    await page.getByLabel(/^Cena\/j/).first().fill("800");
    await field.fill(`${Number(year) - 1}-12-31`);
    await visible(page, "button", /^Vystavit fakturu$/).click();
    await page.locator("[role=alert]", { hasText: "letošním roce" }).waitFor({ timeout: 30000 });
    await field.fill(`${year}-01-01`);
    await Promise.all([page.waitForURL(/\/app\/doklady\/[0-9a-f-]{36}\?rychla=1$/, { timeout: 60000 }), visible(page, "button", /^Vystavit fakturu$/).click()]);
    await page.waitForSelector("[aria-label='Faktura vystavena']", { timeout: 15000 });
    const t = (await page.locator("main").innerText()).replace(/\s+/g, " ");
    expect(t.includes(`1. 1. ${year}`), `faktura nemá datum vystavení 1. 1. ${year}: ${t.slice(0, 300)}`);
    await pdfDownload(page);
  }, page);

  await step("neplátce: vystavenou fakturu upravit (stejné číslo a datum) a smazat (číslo se uvolní)", async () => {
    const year = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" }).format(new Date()).slice(0, 4);
    const number = (await page.locator("h1 .num").innerText()).trim();
    page.once("dialog", (d) => d.accept());
    await Promise.all([page.waitForURL(/\/app\/zakazky\/[0-9a-f-]{36}\?upravit=/, { timeout: 60000 }), visible(page, "button", /^Upravit fakturu$/).click()]);
    const banner = page.locator("[data-testid=faktura-k-uprave]");
    await banner.waitFor({ timeout: 15000 });
    expect((await banner.innerText()).includes(number), "zakázka neukazuje, která faktura je k úpravě");
    await Promise.all([page.waitForURL(/\/app\/doklady\/nova\?.*cislo=/, { timeout: 30000 }), banner.locator("a").click()]);
    expect((await page.locator("#vystaveni").inputValue()) === `${year}-01-01`, "upravená faktura nemá původní datum vystavení");
    const auto = await page.locator("[data-testid=cislo-auto]").count() ? await page.locator("[data-testid=cislo-auto]").innerText() : await page.locator("#cislo").inputValue();
    expect(auto.includes(number), `upravená faktura nedostane stejné číslo ${number}: ${auto}`);
    await Promise.all([page.waitForURL(/\/app\/doklady\/[0-9a-f-]{36}$/, { timeout: 60000 }), visible(page, "button", /^Vystavit fakturu$/).click()]);
    expect((await page.locator("h1 .num").innerText()).trim() === number, "znovu vystavená faktura má jiné číslo");
    const t = (await page.locator("main").innerText()).replace(/\s+/g, " ");
    expect(t.includes(`1. 1. ${year}`), "znovu vystavená faktura nemá datum 1. 1.");
    page.once("dialog", (d) => d.accept());
    await Promise.all([page.waitForURL(/\/app\/doklady$/, { timeout: 60000 }), visible(page, "button", /^Smazat fakturu$/).click()]);
    expect(!(await page.locator("main").innerText()).includes(number), "smazaná faktura je dál v seznamu");
    await page.goto(base + "/app/faktury/rychla", { waitUntil: "networkidle" });
    expect((await page.locator("[data-testid=cislo-auto]").innerText()).includes(number), "číslo smazané faktury se neuvolnilo pro další fakturu");
  }, page);

  await eet(page, run);
  await fakturaPlatce(page, run);
  await aresSamo(page);
  await zivnosti(page);
  await jakToFunguje(page, "/app", "Poptávky vám přijdou e-mailem");
  await pruvodce(page, "pred");
  await obor(page);
  await pruvodce(page, "po");
  await kalendar(page, errors, jobUrl, run);
}

/**
 * Faktura plátce DPH: povinné údaje (zápis v rejstříku, DIČ dodavatele i odběratele), lhůta 15 dnů od DUZP,
 * vystavení daňového dokladu a poznámka o archivaci. Zkušební firma se tu přepne na plátce (na konci se smaže).
 */
/**
 * EET 2.0 proti zkušebnímu prostředí Finanční správy (playground): veřejný zkušební certifikát CZ00000019
 * z eet.gov.cz → nastavení → ověření spojení → faktura zaplacená hotově (POK) → storno → příjmový doklad.
 * Když server nemá klíč EET_CERT_KEY, ověří jen srozumitelnou hlášku, že EET není zapnuté.
 */
const EET_PG_ZIP = "https://eet.gov.cz/assets/cs/cmsmedia/pro-vyvojare/CAEET_Playground_2026_v1.zip";
async function eet(page, run) {
  const ok = (text) => page.waitForSelector(`[role=status]:has-text("${text}")`, { timeout: 60000 });
  let on = false;
  await step("EET: nastavení – zkušební certifikát, evidenční jednotka, zapnutí", async () => {
    await page.goto(base + "/app/nastaveni/eet", { waitUntil: "networkidle" });
    if (!(await page.locator("[data-testid=eet-form]").count())) {
      expect((await page.locator("main").innerText()).includes("není"), "bez klíče EET chybí vysvětlení, že EET není zapnuté");
      await page.goto(base + "/app/eet", { waitUntil: "networkidle" });
      expect(await page.locator("[data-testid=eet-vypnuto]").count() === 1, "přehled EET bez klíče neukazuje, že je vypnuté");
      console.log("  (server nemá EET_CERT_KEY – zbytek EET se netestuje)");
      return;
    }
    const res = await fetch(EET_PG_ZIP);
    expect(res.ok, `zkušební certifikáty: HTTP ${res.status}`);
    const { unzipSync, strFromU8 } = webRequire("fflate");
    const zip = unzipSync(new Uint8Array(await res.arrayBuffer()));
    const pick = (end) => Object.entries(zip).find(([n]) => n.endsWith(end))?.[1];
    const p12 = pick("CZ00000019.p12"), pass = pick("password_pokladni_cert_playground.txt");
    expect(p12 && pass, "v balíčku chybí certifikát nebo heslo");
    // špatné heslo → srozumitelná chyba
    await page.setInputFiles("#eet-cert", { name: "CZ00000019.p12", mimeType: "application/x-pkcs12", buffer: Buffer.from(p12) });
    await page.fill("#eet-pass", "spatne-heslo");
    await page.fill("#eet-unit", "303");
    await visible(page, "button", /^Uložit nastavení$/).click();
    await page.waitForSelector("[data-testid=eet-form] [role=alert]", { timeout: 30000 });
    await page.setInputFiles("#eet-cert", { name: "CZ00000019.p12", mimeType: "application/x-pkcs12", buffer: Buffer.from(p12) });
    await page.fill("#eet-pass", strFromU8(pass).trim());
    await page.fill("#eet-unit", "303");
    await page.check("input[name=environment][value=playground]");
    await page.check("input[name=enabled]");
    await visible(page, "button", /^Uložit nastavení$/).click();
    await ok("budou evidovat v EET");
    await page.goto(base + "/app/nastaveni/eet", { waitUntil: "networkidle" });
    const stav = await page.locator("[data-testid=eet-stav]").innerText();
    expect(stav.includes("Evidence je zapnutá") && stav.includes("zkušební"), `stav EET: ${stav.slice(0, 200)}`);
    on = true;
  }, page);
  if (!on) return;

  await step("EET: ověření spojení se zkušebním prostředím Finanční správy", async () => {
    await visible(page, "button", /^Ověřit spojení$/).click();
    await ok("Spojení i certifikát fungují");
  }, page);

  let invoiceUrl = "";
  await step("EET: faktura zaplacená hotově → tržba přijata, POK u faktury i v přehledu", async () => {
    await page.goto(base + "/app/faktury/rychla", { waitUntil: "networkidle" });
    if (await page.locator("#q-client").count()) await page.selectOption("#q-client", "");
    await page.click("button:has-text('Soukromá osoba')");
    await page.fill("#q-name", `EET zákazník ${run}`);
    await page.fill("input[aria-label='Popis položky 1']", "Výměna baterie");
    await page.getByLabel(/^Cena\/j/).first().fill("1234");
    await Promise.all([page.waitForURL(/\/app\/doklady\/[0-9a-f-]{36}\?rychla=1$/, { timeout: 60000 }), visible(page, "button", /^Vystavit fakturu$/).click()]);
    invoiceUrl = page.url().replace(/\?.*$/, "");
    await page.goto(invoiceUrl, { waitUntil: "networkidle" });
    await page.selectOption("#paid-how", "cash");
    expect(await page.isChecked("input[name=eet]"), "u platby hotově se EET nezaškrtlo samo");
    await visible(page, "button", /^Zaplaceno/).click();
    await page.waitForFunction(() => !document.querySelector("#paid-on"), null, { timeout: 60000 });
    const sec = page.locator("[data-testid=doklad-eet]");
    await sec.waitFor({ timeout: 30000 });
    const t = await sec.innerText();
    expect(/POK [0-9a-f-]{20,}/i.test(t) && t.includes("zkušební"), `EET u faktury: ${t.slice(0, 200)}`);
    await page.goto(base + "/app/eet", { waitUntil: "networkidle" });
    expect(await page.locator("[data-status=ok] [data-testid=eet-pok]").count() >= 1, "v přehledu EET chybí přijatá tržba s POK");
    expect(await page.locator("[data-testid=eet-cekajici]").count() === 0, "nějaká tržba čeká na odeslání");
  }, page);

  await step("EET: storno tržby → záporná částka přijata", async () => {
    await page.goto(base + "/app/eet", { waitUntil: "networkidle" });
    const before = await page.locator("[data-status=ok]").count();
    page.once("dialog", (d) => d.accept());
    await page.locator("[data-status=ok] button", { hasText: /^Stornovat$/ }).first().click();
    await ok("Storno přijato");
    await page.goto(base + "/app/eet", { waitUntil: "networkidle" });
    expect(await page.locator("[data-status=ok]").count() === before + 1, "storno se nezaevidovalo");
    const t = await page.locator("[data-testid=eet-trzby]").innerText();
    expect(t.includes("storno") && t.includes("stornováno") && /−\s?1\s?234|-\s?1\s?234/.test(t), `přehled po stornu: ${t.slice(0, 300)}`);
  }, page);

  await step("EET: příjmový pokladní doklad hotově se zaeviduje", async () => {
    await page.goto(base + "/app/listiny/nova?typ=prijmovy-doklad", { waitUntil: "networkidle" });
    await page.fill("#cpName", "Jan Zákazník");
    await page.fill("#amount", "321");
    await page.fill("#purpose", `Hotově za drobnou opravu ${run}`);
    await Promise.all([page.waitForURL(/\/app\/doklady\/[0-9a-f-]{36}$/, { timeout: 60000 }), visible(page, "button", /^Vystavit$/).click()]);
    const t = await page.locator("[data-testid=doklad-eet]").innerText();
    expect(/POK [0-9a-f-]{20,}/i.test(t), `EET u pokladního dokladu: ${t.slice(0, 200)}`);
  }, page);

  await step("EET: vypnutí po testu", async () => {
    await page.goto(base + "/app/nastaveni/eet", { waitUntil: "networkidle" });
    await page.uncheck("input[name=enabled]");
    await visible(page, "button", /^Uložit nastavení$/).click();
    await ok("evidence tržeb je vypnutá");
  }, page);
}

async function fakturaPlatce(page, run) {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" }).format(new Date());
  const d = new Date(today + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - 20);
  const late = d.toISOString().slice(0, 10);
  const customer = `TEST e2e plátce ${run}`;

  await step("faktura plátce: zápis v rejstříku chybí → upozornění; plátce bez DIČ nejde uložit", async () => {
    await page.goto(base + "/app/faktury/rychla", { waitUntil: "networkidle" });
    expect(await page.locator("[data-testid=rejstrik]").count() === 1, "chybí upozornění na zápis v rejstříku");
    // Doplnit z ARES: zkušební IČO v ARES není → srozumitelná hláška a nic se neuloží
    await page.locator("[data-testid=rejstrik] button", { hasText: /^Doplnit z ARES$/ }).click();
    const aresMsg = page.locator("[data-testid=rejstrik] [role=status]");
    await aresMsg.waitFor({ timeout: 30000 });
    expect(/nenašli|neodpovídá/.test(await aresMsg.innerText()), `Doplnit z ARES: ${await aresMsg.innerText()}`);
    await page.goto(base + "/app/nastaveni", { waitUntil: "networkidle" });
    await page.check("input[name=vat_payer]");
    await page.fill("#dic", "");
    await visible(page, "button", /^Uložit nastavení$/).click();
    await page.waitForSelector("text=Plátce DPH musí mít vyplněné DIČ", { timeout: 30000 });
    await page.fill("#dic", "CZ00000019");
    await page.fill("#register_entry", "Zapsán v živnostenském rejstříku");
    await visible(page, "button", /^Uložit nastavení$/).click();
    await page.waitForSelector(`[role=status]:has-text("Uloženo")`, { timeout: 30000 });
  }, page);

  await step("faktura plátce: lhůta 15 dnů od DUZP a DIČ odběratele s IČO", async () => {
    await page.goto(base + "/app/faktury/rychla", { waitUntil: "networkidle" });
    expect(await page.locator("[data-testid=rejstrik]").count() === 0, "upozornění na rejstřík zůstalo po doplnění");
    expect(await page.locator("#q-vystaveni").count() === 0, "plátce DPH nesmí měnit datum vystavení");
    if (await page.locator("#q-client").count()) await page.selectOption("#q-client", "");
    await page.click("button:has-text('Firma')");
    await page.fill("#q-ico", "00000019");
    await page.waitForSelector("[data-testid=dic-odberatele]", { timeout: 15000 });
    await page.fill("#q-dic", "CZ00000019");
    expect(await page.locator("[data-testid=dic-odberatele]").count() === 0, "upozornění na DIČ odběratele nezmizelo");
    await page.fill("#q-name", customer);
    await page.fill("#q-street", "Polní 8");
    await page.fill("#q-city", "Brno");
    await page.fill("#q-zip", "602 00");
    await page.fill("input[aria-label='Popis položky 1']", "Výmalba kanceláře");
    await page.getByLabel(/^Cena\/j/).first().fill("12000");
    await page.fill("#q-duzp", late);
    const warn = page.locator("[data-testid=duzp-lhuta]");
    await warn.waitFor({ timeout: 5000 });
    expect(/lhůta uplynula/.test(await warn.innerText()), `upozornění na lhůtu: ${await warn.innerText()}`);
    await page.fill("#q-duzp", today);
    expect(await warn.count() === 0, "upozornění na lhůtu zůstalo u dnešního DUZP");
  }, page);

  const manualNo = `FV-${today.slice(0, 4)}-777`;
  await step("faktura plátce: vystavený daňový doklad má DIČ obou stran, DPH a DUZP", async () => {
    // ruční číslo faktury místo automatického z řady
    expect(/automaticky/.test(await page.locator("[data-testid=cislo-auto]").innerText()), "chybí informace o automatickém čísle");
    await page.click("[data-testid=cislo-auto] button:has-text('Zadat ručně')");
    await page.fill("#q-cislo", "FV 77");
    expect(/jen písmena/.test(await page.locator("#q-cislo-hint").innerText()), "neplatné ruční číslo nehlásí chybu");
    expect(await visible(page, "button", /^Vystavit fakturu$/).isDisabled(), "s neplatným číslem jde faktura vystavit");
    await page.fill("#q-cislo", manualNo);
    await Promise.all([page.waitForURL(/\/app\/doklady\/[0-9a-f-]{36}\?rychla=1$/, { timeout: 60000 }), visible(page, "button", /^Vystavit fakturu$/).click()]);
    await page.waitForSelector("[aria-label='Faktura vystavena']", { timeout: 15000 });
    // ruční číslo ve tvaru řady (FV-RRRR-777) je teď poslední v řadě → plátce ji smí smazat, upravit ne
    expect(await page.locator("button:has-text('Upravit fakturu')").count() === 0, "plátce DPH nesmí vystavenou fakturu upravit");
    expect(await page.locator("button:has-text('Smazat fakturu')").count() === 1, "plátce DPH nemá u poslední faktury v řadě tlačítko Smazat");
    const text = (await page.locator("main").innerText()).replace(/\s+/g, " ").toLowerCase();
    for (const want of ["Faktura – daňový doklad", manualNo, manualNo.replace(/\D/g, ""), "DIČ CZ00000019", "Zapsán v živnostenském rejstříku", "Datum zdan. plnění", "Rekapitulace DPH", "14 520,00"]) {
      expect(text.includes(want.toLowerCase()), `na faktuře plátce chybí „${want}“`);
    }
    await pdfDownload(page);
    await page.goto(base + "/app/faktury/export", { waitUntil: "networkidle" });
    expect(/10 let/.test(await page.locator("[data-testid=archivace]").innerText()), "chybí poznámka o archivaci 10 let");
  }, page);

  await step("faktura: řada naváže za ručním číslem, stejné číslo podruhé nejde", async () => {
    await page.goto(base + "/app/faktury/rychla", { waitUntil: "networkidle" });
    const auto = await page.locator("[data-testid=cislo-auto]").innerText();
    expect(auto.includes(manualNo.replace(/777$/, "778")), `další automatické číslo nenavázalo za ručním: ${auto}`);
    await page.selectOption("#q-client", { label: `${customer} (IČO 00000019)` });
    await page.fill("input[aria-label='Popis položky 1']", "Oprava omítky");
    await page.getByLabel(/^Cena\/j/).first().fill("1000");
    await page.click("[data-testid=cislo-auto] button:has-text('Zadat ručně')");
    await page.fill("#q-cislo", manualNo);
    await visible(page, "button", /^Vystavit fakturu$/).click();
    const alert = page.locator("[role=alert]", { hasText: "už má jiná faktura" });
    await alert.waitFor({ timeout: 30000 });
    expect(/\/app\/faktury\/rychla/.test(page.url()), "faktura s duplicitním číslem se vystavila");
  }, page);

  await step("plátce DPH: špatně vystavenou poslední fakturu smaže, číslo se vrátí", async () => {
    await page.goto(base + "/app/faktury/rychla", { waitUntil: "networkidle" });
    const next = manualNo.replace(/777$/, "778");
    await page.selectOption("#q-client", { label: `${customer} (IČO 00000019)` });
    await page.fill("input[aria-label='Popis položky 1']", "Omylem vystavená faktura");
    await page.getByLabel(/^Cena\/j/).first().fill("500");
    await Promise.all([page.waitForURL(/\/app\/doklady\/[0-9a-f-]{36}\?rychla=1$/, { timeout: 60000 }), visible(page, "button", /^Vystavit fakturu$/).click()]);
    expect((await page.locator("main").innerText()).includes(next), `faktura nemá číslo ${next}`);
    expect(await page.locator("button:has-text('Upravit fakturu')").count() === 0, "plátce DPH nesmí fakturu upravit");
    page.once("dialog", (d) => d.accept());
    await Promise.all([page.waitForURL(/\/app\/doklady$/, { timeout: 60000 }), visible(page, "button", /^Smazat fakturu$/).click()]);
    await page.goto(base + "/app/faktury/rychla", { waitUntil: "networkidle" });
    const auto = await page.locator("[data-testid=cislo-auto]").innerText();
    expect(auto.includes(next), `po smazání se číslo ${next} nevrátilo: ${auto}`);
  }, page);

  let url = "";  // faktura ke stornu – použije ji i krok mazání zakázky
  await step("faktura: zaplaceno → zrušit zaplacení → stornovat (číslo zůstane)", async () => {
    await page.goto(base + "/app/faktury/rychla", { waitUntil: "networkidle" });
    await page.selectOption("#q-client", { label: `${customer} (IČO 00000019)` });
    await page.fill("input[aria-label='Popis položky 1']", "Faktura ke stornu");
    await page.getByLabel(/^Cena\/j/).first().fill("300");
    await Promise.all([page.waitForURL(/\/app\/doklady\/[0-9a-f-]{36}\?rychla=1$/, { timeout: 60000 }), visible(page, "button", /^Vystavit fakturu$/).click()]);
    url = page.url().replace(/\?.*$/, "");
    const payment = page.locator("section[aria-label=Platba]");
    await payment.locator("button", { hasText: /^Zaplaceno / }).click();
    await payment.getByText("Zaplaceno", { exact: true }).waitFor({ timeout: 30000 });
    expect(await page.locator("[data-testid=sprava-faktury]").count() === 0, "zaplacenou fakturu nabízí stornovat/smazat");
    page.once("dialog", (d) => d.accept());
    await visible(page, "button", /^Zrušit zaplacení$/).click();
    await payment.locator("button", { hasText: /^Zaplaceno / }).waitFor({ timeout: 30000 });
    expect((await page.locator("h1 + span, h1 ~ span").first().innerText()).includes("Čeká na platbu"), "po zrušení zaplacení nečeká faktura na platbu");
    page.once("dialog", (d) => d.accept());
    await visible(page, "button", /^Stornovat fakturu$/).click();
    await page.locator("[data-testid=doklad-stornovan]").waitFor({ timeout: 30000 });
    expect((await page.locator("main").innerText()).includes("Stornováno"), "stornovaná faktura nemá stav Stornováno");
    expect(await page.locator("[data-testid=sprava-faktury]").count() === 0, "stornovanou fakturu jde dál stornovat/smazat");
    await page.goto(url, { waitUntil: "networkidle" });
    expect((await page.locator("main").innerText()).includes("Stornováno"), "storno se neuložilo");
  }, page);

  await step("dobropis: celá nezaplacená faktura → stornovaná; zaplacená → částečný dobropis → vráceno → zrušit vrácení", async () => {
    const quick = async (what, price) => {
      await page.goto(base + "/app/faktury/rychla", { waitUntil: "networkidle" });
      await page.selectOption("#q-client", { label: `${customer} (IČO 00000019)` });
      await page.fill("input[aria-label='Popis položky 1']", what);
      await page.getByLabel(/^Cena\/j/).first().fill(price);
      await Promise.all([page.waitForURL(/\/app\/doklady\/[0-9a-f-]{36}\?rychla=1$/, { timeout: 60000 }), visible(page, "button", /^Vystavit fakturu$/).click()]);
      return page.url().replace(/\?.*$/, "");
    };
    const issueCredit = async (reason, partial) => {
      await page.click("[data-testid=dobropis-otevrit]");
      if (partial) {
        await page.check("[data-testid=dobropis-castecna]");
        await page.fill("[data-testid=dobropis-zaklad-21]", partial);
      } else await page.check("[data-testid=dobropis-cela]");
      await page.fill("[data-testid=dobropis-duvod]", reason);
      page.once("dialog", (d) => d.accept());
      const before = page.url();
      await Promise.all([page.waitForURL((u) => u.toString() !== before && /\/app\/doklady\/[0-9a-f-]{36}$/.test(u.toString()), { timeout: 60000 }),
        page.click("[data-testid=dobropis-vystavit]")]);
      await page.waitForLoadState("networkidle");
    };

    // 1) nezaplacená faktura → opravný doklad na celou částku → faktura stornovaná, dobropis vyrovnaný
    const unpaidUrl = await quick("Faktura k opravě", "1000");
    expect(await page.locator("[data-testid=dobropis-castecna]").count() === 0, "formulář dobropisu je otevřený předem");
    await issueCredit("Chybně vystavená faktura", null);
    let text = (await page.locator("main").innerText()).replace(/\s+/g, " ");
    for (const want of ["Opravný daňový doklad", "Chybně vystavená faktura", "−1 210,00", "Opravovaná faktura", "DUZP opravované faktury"]) {
      expect(text.includes(want), `na opravném dokladu chybí „${want}“`);
    }
    expect(/^DB-\d{4}-\d{3}/.test((await page.locator("h1 .num").innerText()).trim()), "opravný doklad nemá číslo z řady DB");
    expect((await page.locator("[data-testid=dobropis-stav]").innerText()).includes("Vyrovnáno"), "dobropis nezaplacené faktury není vyrovnaný");
    await pdfDownload(page);
    await page.goto(unpaidUrl, { waitUntil: "networkidle" });
    text = await page.locator("main").innerText();
    expect(text.includes("Stornováno") && /zrušená opravným daňovým dokladem/.test(text), "faktura po celém dobropisu není stornovaná");
    expect(await page.locator("[data-testid=dobropis-otevrit]").count() === 0, "ke stornované faktuře jde vystavit další dobropis");
    expect(/opravný doklad/.test(await page.locator("section[aria-label='Navázané doklady']").innerText()), "faktura neukazuje navázaný opravný doklad");

    // 2) zaplacená faktura → částečný dobropis (sleva 200 Kč bez DPH) → vráceno → zrušit vrácení
    const paidUrl = await quick("Faktura se slevou", "1000");
    const payment = page.locator("section[aria-label=Platba]");
    await payment.locator("button", { hasText: /^Zaplaceno / }).click();
    await payment.getByText("Zaplaceno", { exact: true }).waitFor({ timeout: 30000 });
    await issueCredit("Sleva za vady díla", "200");
    text = (await page.locator("main").innerText()).replace(/\s+/g, " ");
    expect(text.includes("−242,00"), `částečný dobropis nemá −242,00 Kč: ${text.slice(0, 400)}`);
    expect((await page.locator("[data-testid=dobropis-stav]").innerText()).includes("K vrácení"), "částečný dobropis nečeká na vrácení peněz");
    await page.click("[data-testid=dobropis-vraceno]");
    await page.locator("[data-testid=dobropis-zrusit-vraceni]").waitFor({ timeout: 30000 });
    expect((await page.locator("[data-testid=dobropis-stav]").innerText()).includes("Vráceno"), "po vrácení nemá dobropis stav Vráceno");
    page.once("dialog", (d) => d.accept());
    await page.click("[data-testid=dobropis-zrusit-vraceni]");
    await page.locator("[data-testid=dobropis-vraceno]").waitFor({ timeout: 30000 });
    await page.goto(paidUrl, { waitUntil: "networkidle" });
    text = await page.locator("main").innerText();
    expect(text.includes("Zaplaceno"), "faktura po částečném dobropisu není zaplacená");
    expect(await page.locator("button", { hasText: /^Zrušit zaplacení$/ }).count() === 0, "u faktury s dobropisem jde zrušit zaplacení");
    await page.click("[data-testid=dobropis-otevrit]");
    expect(await page.locator("[data-testid=dobropis-cela]").count() === 0, "po částečném dobropisu jde opravit celá faktura");
    await page.goto(base + "/app/faktury", { waitUntil: "networkidle" });
    expect((await page.locator("main").innerText()).includes("Opravný daňový doklad"), "opravný doklad chybí v přehledu faktur");
  }, page);

  await step("zakázka: ruční změna stavu, smazání; faktura zůstane v dokladech", async () => {
    // zakázka bez faktury: stav jde změnit ručně, „Zaplaceno“ bez faktury ne
    await page.goto(base + "/app/zakazky/nova", { waitUntil: "networkidle" });
    await page.fill("#title", "TEST zakázka ke smazání");
    await Promise.all([page.waitForURL(/\/app\/zakazky\/[0-9a-f-]{36}$/, { timeout: 60000 }), visible(page, "button", /^Uložit( zakázku)?$/).click()]);
    const jobUrl = page.url();
    const sel = page.locator("[data-testid=zakazka-stav]");
    await sel.selectOption("rejected");
    await page.waitForFunction(() => !document.querySelector("[data-testid=zakazka-stav]")?.disabled, null, { timeout: 30000 });
    await page.goto(jobUrl, { waitUntil: "networkidle" });
    expect(await sel.inputValue() === "rejected", `stav se neuložil: ${await sel.inputValue()}`);
    await sel.selectOption("paid");
    await page.locator("[role=alert]:has-text('faktur')").waitFor({ timeout: 30000 });
    expect(await sel.inputValue() === "rejected", "nepovolený stav zůstal ve výběru");
    // Mobil: po dolistování na konec nesmí tlačítko Smazat zakrývat spodní lišta s cenou.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    const kryto = await page.locator("[data-testid=smazat-zakazku]").evaluate((b) => {
      const r = b.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !(top && (top === b || b.contains(top)));
    });
    expect(!kryto, "na mobilu spodní lišta zakrývá tlačítko Smazat zakázku");
    page.once("dialog", (d) => d.accept());
    await Promise.all([page.waitForURL(/\/app\/zakazky\?smazano=1$/, { timeout: 60000 }), page.locator("[data-testid=smazat-zakazku]").click()]);
    await page.locator("[data-testid=zakazka-smazana]").waitFor({ timeout: 15000 });
    expect(!(await page.locator("main").innerText()).includes("TEST zakázka ke smazání"), "smazaná zakázka je dál v seznamu");
    // zakázka se stornovanou fakturou: smaže se, faktura zůstane v dokladech se svým číslem
    expect(url !== "", "chybí faktura z předchozího kroku");
    await page.goto(url, { waitUntil: "networkidle" });
    const invNo = (await page.locator("h1 .num").innerText()).trim();
    await Promise.all([page.waitForURL(/\/app\/zakazky\/[0-9a-f-]{36}$/, { timeout: 30000 }), page.locator("a", { hasText: "← Zakázka" }).click()]);
    page.once("dialog", (d) => d.accept());
    await Promise.all([page.waitForURL(/\/app\/zakazky\?smazano=1$/, { timeout: 60000 }), page.locator("[data-testid=smazat-zakazku]").click()]);
    await page.goto(url, { waitUntil: "networkidle" });
    const t = await page.locator("main").innerText();
    expect(t.includes(invNo) && t.includes("Stornováno"), `faktura ${invNo} po smazání zakázky zmizela`);
    expect(await page.locator("a", { hasText: "← Zakázka" }).count() === 0, "faktura dál odkazuje na smazanou zakázku");
  }, page);
}

/**
 * ARES: po zadání IČO se údaje doplní samy (bez klikání) všude, kde se IČO zadává.
 * Používá veřejné IČO 45274649 (ČEZ, a. s. – má DIČ i zápis v obchodním rejstříku) jen ke čtení – nic se s ním neukládá.
 */
async function aresSamo(page) {
  const ICO = "45274649";
  const filled = (sel) => page.waitForFunction((s) => (document.querySelector(s)?.value ?? "").trim().length > 2, sel, { timeout: 30000 });
  await step("ARES: IČO doplní údaje samo – zákazník, faktura, výdaj, pokladní doklad, nastavení", async () => {
    await page.goto(base + "/app/zakaznici", { waitUntil: "networkidle" });
    await page.locator("label", { hasText: /^Firma \(IČO\)$/ }).click();
    await page.fill("#c-ico", ICO);
    await filled("#c-name");
    expect(/ČEZ/i.test(await page.inputValue("#c-name")), `zákazník: název ${await page.inputValue("#c-name")}`);
    expect(/^CZ\d+/.test(await page.inputValue("#c-dic")), `zákazník: DIČ ${await page.inputValue("#c-dic")}`);
    expect((await page.inputValue("#c-city")).trim() !== "", "zákazník: sídlo firmy se z ARES nenačetlo");

    await page.goto(base + "/app/faktury/rychla", { waitUntil: "networkidle" });
    if (await page.locator("#q-client").count()) await page.selectOption("#q-client", "");
    await page.click("button:has-text('Firma')");
    await page.fill("#q-ico", ICO);
    await filled("#q-name");
    for (const id of ["#q-dic", "#q-street", "#q-city", "#q-zip"]) expect((await page.inputValue(id)).trim() !== "", `rychlá faktura: ${id} prázdné`);

    await page.goto(base + "/app/vydaje/novy", { waitUntil: "networkidle" });
    await page.fill("#e-ico", ICO);
    await filled("#e-supplier");
    expect(/ČEZ/i.test(await page.inputValue("#e-supplier")), `výdaj: dodavatel ${await page.inputValue("#e-supplier")}`);
    await page.fill("#e-buyer-ico", ICO);
    await filled("#e-buyer");

    await page.goto(base + "/app/listiny/nova?typ=prijmovy-doklad", { waitUntil: "networkidle" });
    await page.fill("#cpIco", ICO);
    await filled("#cpName");
    for (const id of ["#cpStreet", "#cpCity", "#cpZip"]) expect((await page.inputValue(id)).trim() !== "", `pokladní doklad: ${id} prázdné`);

    // nastavení: nové IČO přepíše všechny údaje firmy (jen náhled – NEUKLÁDÁ se, zkušební firma má dál 00000019)
    await page.goto(base + "/app/nastaveni", { waitUntil: "networkidle" });
    await page.fill("#ico", ICO);
    await page.waitForFunction(() => /ČEZ/i.test(document.querySelector("#name")?.value ?? ""), null, { timeout: 30000 });
    expect(/^CZ\d+/.test(await page.inputValue("#dic")), `nastavení: DIČ ${await page.inputValue("#dic")}`);
    expect(/rejstřík/i.test(await page.inputValue("#register_entry")), `nastavení: zápis ${await page.inputValue("#register_entry")}`);
    await page.goto(base + "/app", { waitUntil: "networkidle" });
    await page.goto(base + "/app/nastaveni", { waitUntil: "networkidle" });
    expect(await page.inputValue("#ico") === "00000019", "neuložené IČO se uložilo");
  }, page);
}

/**
 * Živnosti z ARES (RZP): zkušební IČO 00000019 v živnostenském rejstříku není → u položky „Elektroinstalace“
 * rada, jaká živnost je potřeba a jak ji získat; v nastavení stav „nenašli“; u zakázky rada u práce.
 */
async function zivnosti(page) {
  const ELEKTRO = "Montáž, opravy, revize a zkoušky elektrických zařízení";
  await step("Živnosti: rada u faktury, zakázky a přehled v nastavení", async () => {
    await page.goto(base + "/app/faktury/rychla", { waitUntil: "networkidle" });
    expect(await page.locator("[data-testid=zivnosti-rada]").count() === 0, "rada bez položek");
    await page.fill("input[aria-label='Popis položky 1']", "Elektroinstalace v kuchyni");
    const rada = page.locator("[data-testid=zivnosti-rada]");
    await rada.waitFor({ timeout: 10000 });
    const text = await rada.innerText();
    expect(text.includes(ELEKTRO), `rada: ${text}`);
    expect(/nenašli/.test(text), `rada bez stavu rejstříku: ${text}`);
    await rada.locator("summary").first().click();
    const how = await rada.innerText();
    expect(/odpovědného zástupce/.test(how) && /1 000 Kč/.test(how), `jak získat: ${how}`);
    // položka bez živnosti (doprava) radu nevyvolá
    await page.fill("input[aria-label='Popis položky 1']", "Doprava");
    await page.waitForFunction(() => !document.querySelector("[data-testid=zivnosti-rada]"), null, { timeout: 5000 });

    await page.goto(base + "/app/zakazky/nova", { waitUntil: "networkidle" });
    await page.fill("input[aria-label='Popis práce']", "Obklady koupelny");
    await page.locator("[data-testid=zivnosti-rada]").waitFor({ timeout: 10000 });
    expect((await page.locator("[data-testid=zivnosti-rada]").innerText()).includes("Zednictví"), "zakázka: rada Zednictví");
    // rozepsaná zakázka se ukládá v prohlížeči – smazat, ať neovlivní další kroky
    await page.waitForTimeout(1000);
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("iremeslo-job-draft:")) localStorage.removeItem(k); });

    await page.goto(base + "/app/nastaveni#zivnosti", { waitUntil: "networkidle" });
    const sec = await page.locator("[data-testid=zivnosti]").innerText();
    expect(/nenašli/.test(sec) && /500 Kč/.test(sec), `nastavení: ${sec}`);
  }, page);
}

/** Klik do mapy krajů na bod v souřadnicích viewBoxu (0 0 1000 569). */
async function clickMapPoint(page, svg, x, y) {
  const pt = await svg.evaluate((el, [x, y]) => {
    el.scrollIntoView({ block: "center" });
    const m = el.getScreenCTM(); return { x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f };
  }, [x, y]);
  await page.mouse.click(pt.x, pt.y);
}

/** Specializace v nastavení (katalog služeb), oblast působení firmy, upozornění, filtr „Moje obory“; dřívější profese a průmysl jsou odstraněné. */
/**
 * Průvodce pro novou firmu na přehledu (081): kroky specializace → oblast působení → ověření IČO.
 * Před nastavením oborů jsou první dva kroky nehotové, po nich hotové (ověření IČO závisí na ARES, jen se zobrazí).
 */
/** Krátké „Jak to funguje“ na přehledu: nový uživatel ho vidí, „Rozumím, skrýt“ ho schová i po obnovení stránky. */
async function jakToFunguje(page, path, text) {
  await step(`Přehled ${path}: „Jak to funguje“ pro nové uživatele, skrytí`, async () => {
    await page.goto(base + path, { waitUntil: "networkidle" });
    const b = page.locator("[data-testid=jak-to-funguje]");
    await b.waitFor({ timeout: 15000 });
    expect((await b.locator("ol > li").count()) === 4 && (await b.innerText()).includes(text), `„Jak to funguje“: ${flat(await b.innerText()).slice(0, 200)}`);
    await b.locator("[data-testid=jak-to-funguje-skryt]").click();
    await b.waitFor({ state: "detached", timeout: 15000 });
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    expect(await page.locator("[data-testid=jak-to-funguje]").count() === 0, "„Jak to funguje“ se po skrytí znovu ukázal");
  }, page);
}

async function pruvodce(page, faze) {
  await step(`Přehled: průvodce „Začněte dostávat poptávky“ (${faze === "pred" ? "před nastavením" : "po nastavení"})`, async () => {
    await page.goto(base + "/app", { waitUntil: "networkidle" });
    const g = page.locator("[data-testid=pruvodce]");
    const stav = async (i) => (await g.locator(`[data-testid=pruvodce-krok-${i}]`).getAttribute("data-hotovo"));
    if (faze === "pred") {
      expect(await g.count() === 1, "nová firma nevidí průvodce na přehledu");
      expect((await stav(1)) === "ne" && (await stav(2)) === "ne", "průvodce: specializace a oblast mají být nehotové");
      expect(/Ověření IČO/.test(await g.innerText()), "průvodce: chybí krok ověření IČO");
      await g.locator("[data-testid=pruvodce-krok-1]").click();
      await page.waitForURL(/\/app\/nastaveni/, { timeout: 30000 });
      expect(await page.locator("#specializace").isVisible(), "průvodce nevede na specializace");
    } else if (await g.count()) {
      expect((await stav(1)) === "ano", "průvodce: specializace nejsou označené jako hotové");
      expect((await stav(2)) === "ano", "průvodce: oblast působení není označená jako hotová");
      expect((await stav(3)) === "ne", "průvodce: zobrazený, ač jsou všechny kroky hotové");
    }
  }, page);
}

async function obor(page) {
  await step("Nastavení: specializace z katalogu, oblast působení, upozornění, Moje obory", async () => {
    await page.goto(base + "/app/nastaveni#specializace", { waitUntil: "networkidle" });
    const alerts = await page.locator("#upozorneni").innerText();
    expect(!/Jak často/.test(alerts) && /ihned|jednou denně/i.test(alerts), `upozornění: volba „Jak často“ tam nemá být: ${alerts}`);
    // kraje = jedna „Oblast působení“ pro celou firmu (migrace 079), vidět i při vypnutých upozorněních
    expect(/Oblast působení/.test(await page.locator("#oblast-pusobeni legend").innerText()), "chybí „Oblast působení“");
    if (await page.locator("[data-testid=kraje-limit]").count()) {
      // kraje jen v mapě (bez tlačítek pod ní); oblast působení bez limitu (080): 6 krajů jde, jeden odebrat, pak zpět na celou ČR
      const up = page.locator("#upozorneni");
      const um = up.locator("[data-testid=mapa-kraju-upozorneni]");
      expect(await up.locator("button", { hasText: /^Jihočeský$/ }).count() === 0, "pod mapou zůstala tlačítka krajů");
      // Středočeský má uprostřed díru pro Prahu – klikáme na místo jeho popisku, jako člověk
      for (const k of ["praha", "stredocesky", "jihocesky", "plzensky", "karlovarsky", "vysocina"]) {
        if (k === "stredocesky") await clickMapPoint(page, um, 400, 318); else await um.locator(`[data-region=${k}]`).click();
        await page.waitForTimeout(150);
      }
      expect(await um.locator("[aria-checked=true]").count() === 6, "mapa neukazuje vybraných 6 krajů (víc než 5 musí jít)");
      expect(await um.locator("[aria-disabled=true]").count() === 0, "na mapě je zablokovaný kraj – oblast působení nemá limit");
      expect(/Praha, Středočeský, Jihočeský, Plzeňský, Karlovarský, Vysočina/.test(await up.locator("[data-testid=kraje-vybrano]").innerText()), "pod mapou chybí výčet vybraných krajů");
      await um.locator("[data-region=jihocesky]").click();
      await page.waitForTimeout(800);
      await up.locator("text=Uloženo").waitFor({ timeout: 10000 });
      await page.reload({ waitUntil: "networkidle" });
      const um2 = page.locator("#upozorneni [data-testid=mapa-kraju-upozorneni]");
      expect(await um2.locator("[aria-checked=true]").count() === 5 && await um2.locator("[data-region=jihocesky]").getAttribute("aria-checked") === "false"
        && await um2.locator("[data-region=vysocina]").getAttribute("aria-checked") === "true", "kraje z mapy se neuložily");
      await page.locator("#upozorneni button", { hasText: /^Celá ČR$/ }).click();
      await page.locator("#upozorneni").locator("text=Uloženo").waitFor({ timeout: 10000 });
    }
    const sec = page.locator("#specializace");
    // přidat službu přes našeptávač (bez diakritiky); kraje se u služby nevybírají
    await page.fill("#specializace-pridat", "malovani interieru");
    await page.locator("[role=option]", { hasText: "Malování interiérů" }).first().click({ timeout: 15000 });
    await page.fill("#specializace-pridat", "oprava dsg");
    await page.locator("[role=option]", { hasText: "DSG" }).first().click({ timeout: 15000 });
    const item = sec.locator("[data-testid=specializace-seznam] > li", { hasText: "DSG" });
    expect(await item.locator("button:has-text('Kraje')").count() === 0 && !/Kraje:/.test(await item.innerText()), "u specializace zůstal výběr krajů");
    await sec.locator("button:has-text('Uložit specializace')").click();
    await sec.locator("[role=status]:has-text('Uloženo')").waitFor({ timeout: 10000 });
    await page.reload({ waitUntil: "networkidle" });
    const list = await page.locator("[data-testid=specializace-seznam]").innerText();
    expect(/Malování interiérů/.test(list) && /DSG/.test(list), `specializace se neuložily: ${list}`);
    expect(/Malování interiérů/.test(await page.locator("#upozorneni").innerText()), "upozornění neukazují specializace");
    // už přidaná služba v našeptávači nezmizí – ukáže se jako „už máte“ a nejde přidat podruhé
    await page.fill("#specializace-pridat", "malovani interieru");
    const uz = page.locator("[data-testid=specializace-pridat-uz-mate]", { hasText: "Malování interiérů" }).first();
    await uz.waitFor({ timeout: 15000 });
    expect(/už máte/.test(await uz.innerText()) && await uz.getAttribute("aria-disabled") === "true", "přidaná specializace v našeptávači bez „už máte“");
    await uz.click({ force: true });
    expect(await page.locator("[data-testid=specializace-seznam] > li", { hasText: "Malování interiérů" }).count() === 1, "specializaci šlo přidat dvakrát");
    await page.fill("#specializace-pridat", "");
    // Moje obory v seznamu poptávek podle specializací
    await page.goto(base + "/poptavky?moje=1", { waitUntil: "networkidle" });
    expect(/moje=1/.test(page.url()) || /Moje obory/.test(await page.locator("main").innerText()), "filtr Moje obory");
    // odebrat DSG
    await page.goto(base + "/app/nastaveni#specializace", { waitUntil: "networkidle" });
    await page.locator("#specializace [data-testid=specializace-seznam] > li", { hasText: "DSG" }).locator("button:has-text('Odebrat')").click();
    await page.locator("#specializace button:has-text('Uložit specializace')").click();
    await page.locator("#specializace [role=status]:has-text('Uloženo')").waitFor({ timeout: 10000 });
    // dřívější „profese a průmysl“ jsou z nastavení pryč – obor firmy = jen specializace z katalogu
    expect(!/Profese|profesí|Průmysl/.test(await page.locator("main").innerText()), "v nastavení zůstaly profese nebo průmysl");
  }, page);
}

/** Kalendář: celý měsíc i na telefonu, termín na den (přidat, upravit, smazat), přehled, zakázka od dne, zakázka bez termínu. */
async function kalendar(page, errors, jobUrl, run) {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" }).format(new Date());
  const t = new Date(today + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + 1);
  const next = t.toISOString().slice(0, 10);
  const day = next.slice(0, 7) === today.slice(0, 7) ? next : today; // den v zobrazeném měsíci
  const title = `Obhlídka ${run}`, undatedTitle = `Bez termínu ${run}`;
  const panel = page.locator("section[data-testid=den]");
  const openDay = async () => {
    await page.goto(base + "/app/kalendar", { waitUntil: "networkidle" });
    await page.locator(`[data-day="${day}"] button`).click();
    await page.waitForFunction((d) => document.querySelector(`[data-day="${d}"] button`)?.getAttribute("aria-pressed") === "true", day);
  };

  await step("kalendář: celý měsíc na telefonu i na počítači", async () => {
    await checkPage(page, "/app/kalendar", errors);
    const cells = await page.locator("[data-day] button:visible").count();
    expect(cells >= 28, `na telefonu chybí měsíční mřížka (${cells} dní)`);
    await page.setViewportSize({ width: 1280, height: 900 });
    try { await checkPage(page, "/app/kalendar", errors, { width: 1280 }); } finally { await page.setViewportSize({ width: 390, height: 844 }); }
  }, page);

  await step("kalendář: zakázka bez termínu (příprava)", async () => {
    await page.goto(base + "/app/zakazky/nova", { waitUntil: "networkidle" });
    await page.fill("#title", undatedTitle);
    await Promise.all([page.waitForURL(/\/app\/zakazky\/[0-9a-f-]{36}$/, { timeout: 60000 }), visible(page, "button", /^Uložit( zakázku)?$/).click()]);
  }, page);

  await step("kalendář: termín na vybraný den (s časem a zakázkou)", async () => {
    await openDay();
    await panel.locator("button", { hasText: /^\+ Termín$/ }).click();
    await page.locator("label:has(input[name=ev-kind][value=prohlidka])").click();
    await page.fill("#ev-title", title);
    expect((await page.inputValue("#ev-day")) === day, "formulář nemá předvyplněný vybraný den");
    await page.fill("#ev-from", "09:30");
    await page.fill("#ev-to", "10:30");
    await page.selectOption("#ev-job", new URL(jobUrl).pathname.split("/").pop());
    await page.fill("#ev-note", "Vzít metr a vzorník");
    await page.click("button:has-text('Uložit termín')");
    await page.waitForSelector("#ev-title", { state: "detached", timeout: 30000 });
    await page.waitForFunction((t) => document.querySelector("section[data-testid=den]")?.innerText.includes(t), title, { timeout: 30000 });
    const text = await panel.innerText();
    expect(text.includes("9:30–10:30") && text.includes("Prohlídka") && text.includes("Vzít metr") && /Zakázka: Výmalba bytu/.test(text), `termín v detailu dne neúplný: ${text.replace(/\s+/g, " ").slice(0, 200)}`);
    // po načtení znovu: termín zůstal a den má v mřížce tečku
    await openDay();
    expect((await panel.innerText()).includes(title), "termín po načtení zmizel");
    expect(await page.locator(`[data-day="${day}"] [data-kind=event][data-type=prohlidka]:visible`).count() > 0, "den s prohlídkou nemá v mřížce tečku v barvě prohlídky");
  }, page);

  await step("kalendář: termín je v přehledu mezi nadcházejícími", async () => {
    await page.goto(base + "/app", { waitUntil: "networkidle" });
    const link = page.locator(`a[href="/app/kalendar?den=${day}"]`, { hasText: title });
    expect(await link.count() === 1, "termín chybí v přehledu „Nadcházející termíny“");
    await Promise.all([page.waitForURL(/\/app\/kalendar\?den=/), link.click()]);
    await page.waitForFunction((d) => document.querySelector(`[data-day="${d}"] button`)?.getAttribute("aria-pressed") === "true", day, { timeout: 15000 });
  }, page);

  await step("kalendář: úprava a smazání termínu", async () => {
    await openDay();
    await panel.locator("button", { hasText: /^Upravit$/ }).first().click();
    await page.fill("#ev-title", `${title} – posunuto`);
    await page.fill("#ev-from", "11:00");
    await page.fill("#ev-to", "");
    // realizace na dva dny (druhý den jen pokud je ve stejném měsíci)
    await page.locator("label:has(input[name=ev-kind][value=realizace])").click();
    const t2 = new Date(day + "T12:00:00Z"); t2.setUTCDate(t2.getUTCDate() + 1);
    const day2 = t2.toISOString().slice(0, 10).slice(0, 7) === day.slice(0, 7) ? t2.toISOString().slice(0, 10) : day;
    await page.fill("#ev-day-to", day2);
    await page.click("button:has-text('Uložit termín')");
    await page.waitForFunction((t) => { const x = document.querySelector("section[data-testid=den]")?.innerText ?? ""; return x.includes(t) && x.includes("11:00") && !x.includes("10:30"); }, `${title} – posunuto`, { timeout: 30000 })
      .catch(async () => { throw new Error(`úprava se neprojevila: ${(await panel.innerText()).replace(/\s+/g, " ").slice(0, 200)}`); });
    expect((await panel.innerText()).includes("Realizace"), "druh se nezměnil na realizaci");
    expect(await page.locator(`[data-day="${day2}"] [data-type=realizace]:visible`).count() > 0, "vícedenní realizace chybí v dalším dni");
    await panel.locator("button", { hasText: /^Upravit$/ }).first().click();
    page.once("dialog", (d) => d.accept());
    await panel.locator("button", { hasText: /^Smazat$/ }).click();
    await page.waitForFunction((t) => !document.querySelector("section[data-testid=den]")?.innerText.includes(t), title, { timeout: 30000 });
    await openDay();
    expect(!(await panel.innerText()).includes(title), "smazaný termín se vrátil");
  }, page);

  await step("kalendář: zakázku bez termínu naplánovat na den", async () => {
    await openDay();
    const opt = page.locator("#naplanovat option", { hasText: undatedTitle });
    expect(await opt.count() === 1, "zakázka bez termínu chybí v nabídce");
    await page.selectOption("#naplanovat", await opt.getAttribute("value"));
    await panel.locator("button", { hasText: /^Na tento den$/ }).click();
    await page.waitForSelector("section[data-testid=den] [role=status]:has-text('Zakázka začíná')", { timeout: 30000 });
    await page.waitForFunction((t) => document.querySelector("section[data-testid=den] ul")?.innerText.includes(t), undatedTitle, { timeout: 30000 });
    expect(await page.locator("#naplanovat option", { hasText: undatedTitle }).count() === 0, "naplánovaná zakázka je pořád mezi zakázkami bez termínu");
  }, page);

  await step("kalendář: nová zakázka od vybraného dne má předvyplněné datum", async () => {
    await openDay();
    await Promise.all([page.waitForURL(/\/app\/zakazky\/nova\?od=/), panel.locator("a", { hasText: "Nová zakázka od tohoto dne" }).click()]);
    await page.waitForSelector("#from");
    expect((await page.inputValue("#from")) === day, `datum zahájení není ${day}`);
  }, page);
}

// ---------------------------------------------------------------------------------------------
// Soubory pro testy se vyrábějí při běhu (žádné binární soubory v repozitáři).

/** Obrázek PNG nakreslený v prohlížeči (barevná plocha s textem, 800×600). */
async function pngFile(page, name, text = name) {
  const b64 = await page.evaluate((t) => {
    const c = document.createElement("canvas"); c.width = 800; c.height = 600;
    const g = c.getContext("2d"); g.fillStyle = "#c96"; g.fillRect(0, 0, 800, 600);
    g.fillStyle = "#123"; g.font = "48px sans-serif"; g.fillText(t, 40, 300);
    return c.toDataURL("image/png").split(",")[1];
  }, text);
  return { name, mimeType: "image/png", buffer: Buffer.from(b64, "base64") };
}
/** PDF s textovou vrstvou vytištěné z HTML. */
async function pdfFile(name, html) {
  const p = await browser.newPage();
  await p.setContent(`<html><body style="font-family:sans-serif;font-size:14px">${html}</body></html>`);
  const buffer = await p.pdf({ format: "A4" });
  await p.close();
  return { name, mimeType: "application/pdf", buffer };
}
const webRequire = createRequire(new URL("../apps/web/package.json", import.meta.url));
const czDate = (d) => `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
const daysAgo = (n) => new Date(Date.now() - n * 86400000);
const digitsOf = (t) => String(parseInt(t, 36)).slice(-8);

function anonClient() {
  const { createClient } = require("@supabase/supabase-js");
  const cfg = readFileSync(new URL("../apps/web/src/lib/supabase/config.ts", import.meta.url), "utf8");
  const url = cfg.match(/SUPABASE_URL = [^"]*"([^"]+)"/)[1], key = cfg.match(/SUPABASE_KEY = [^"]*"([^"]+)"/)[1];
  return createClient(url, key, { auth: { persistSession: false } });
}
async function supabaseAs(email) {
  const { createClient } = require("@supabase/supabase-js");
  const cfg = readFileSync(new URL("../apps/web/src/lib/supabase/config.ts", import.meta.url), "utf8");
  const url = cfg.match(/SUPABASE_URL = [^"]*"([^"]+)"/)[1], key = cfg.match(/SUPABASE_KEY = [^"]*"([^"]+)"/)[1];
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { error } = await sb.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return sb;
}
async function listFiles(sb, prefix) {
  const { data, error } = await sb.storage.from("files").list(prefix, { limit: 1000 });
  if (error) throw error;
  const out = [];
  for (const f of data ?? []) {
    if (f.id) out.push(`${prefix}/${f.name}`);
    else out.push(...await listFiles(sb, `${prefix}/${f.name}`));
  }
  return out;
}

/** Fotky u zakázky, účtenky (PDF s textem a obrázek s QR Platbou), import zákazníků a převzetí faktur. */
async function soubory(page, jobUrl, st, tag, errors) {
  const digits = String(Date.now()).slice(-6);
  page.on("dialog", (d) => d.accept());

  await step("zakázka: fotky před a po, smazání fotky", async () => {
    await page.goto(jobUrl, { waitUntil: "networkidle" });
    const det = page.locator("details", { hasText: "Fotky ze zakázky" }).first();
    if (!(await det.evaluate((d) => d.open))) await det.locator("summary").click();
    const inputs = det.locator("input[type=file]"); // jen fotky zakázky – komunikátor nad nimi má vlastní pole
    await inputs.nth(0).setInputFiles([await pngFile(page, "pred-1.png"), await pngFile(page, "pred-2.png")]);
    await page.waitForSelector("summary:has-text('Fotky ze zakázky (2)')", { timeout: 60000 });
    await inputs.nth(1).setInputFiles([await pngFile(page, "po-1.png")]);
    await page.waitForSelector("summary:has-text('Fotky ze zakázky (3)')", { timeout: 60000 });
    const imgs = page.locator("a[aria-label^='Fotka'] img");
    await imgs.first().waitFor();
    expect(await imgs.count() === 3, `fotek je ${await imgs.count()}, čekali jsme 3`);
    for (const i of await imgs.all()) await i.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => [...document.querySelectorAll("a[aria-label^='Fotka'] img")].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 30000 });
    await page.locator("button[aria-label='Smazat fotku']").first().click();
    await page.waitForSelector("summary:has-text('Fotky ze zakázky (2)')", { timeout: 30000 });
  }, page);

  await step("výdaj z PDF účtenky: přečte IČO, datum a částku, dodavatele z ARES", async () => {
    const date = daysAgo(3);
    const pdf = await pdfFile("uctenka.pdf", `<h2>ESTI INTERNATIONAL s.r.o.</h2><p>IČO 25020137</p>
      <p>Daňový doklad č. UC-${st.run}</p><p>Datum vystavení ${czDate(date)}</p>
      <p>Odběratel: TEST e2e (smazat)</p><p>IČO 00000019</p>
      <p>Barva malířská 2× 484,00</p><p>Kniha 242,00</p>
      <p>21 % 800,00 168,00</p><p>12 % 216,07 25,93</p><p>Celkem k úhradě 1 210,00 Kč</p><p>Zaplaceno kartou</p>`);
    await page.goto(base + "/app/vydaje/novy", { waitUntil: "networkidle" });
    await page.locator("input[type=file]").first().setInputFiles(pdf);
    await page.waitForSelector("text=📄 PDF nahráno", { timeout: 30000 });
    await page.waitForSelector("[role=status]:has-text('Přečteno')", { timeout: 60000 });
    expect(await page.inputValue("#e-ico") === "25020137", `IČO: ${await page.inputValue("#e-ico")}`);
    expect(/^1\s?210[,.]00$/.test(await page.inputValue("#e-total")), `částka: ${await page.inputValue("#e-total")}`);
    expect(await page.inputValue("#e-date") === date.toISOString().slice(0, 10), `datum: ${await page.inputValue("#e-date")}`);
    expect((await page.inputValue("#e-supplier")).length > 2, "dodavatel se nedoplnil");
    expect(await page.inputValue("#vr-rate-0") === "21" && await page.inputValue("#vr-base-0") === "800,00" && await page.inputValue("#vr-vat-0") === "168,00", "sazba 21 % se nepřečetla");
    expect(await page.inputValue("#vr-rate-1") === "12" && await page.inputValue("#vr-base-1") === "216,07", "sazba 12 % se nepřečetla");
    expect(await page.inputValue("#e-buyer-ico") === "00000019", `odběratel: ${await page.inputValue("#e-buyer-ico")}`);
    const sum = await page.locator("[aria-label=Souhrn]").innerText();
    expect(/1\s016,07/.test(sum) && /193,93/.test(sum) && /1\s210,00/.test(sum), `souhrn: ${sum.replace(/\s+/g, " ")}`);
    expect(await page.locator("[role=alert]:has-text('Rozpis dává')").count() === 0, "rozpis hlásí nesoulad, i když sedí");
    await Promise.all([page.waitForURL(/\/app\/vydaje$/, { timeout: 30000 }), visible(page, "button", /^Uložit výdaj$/).click()]);
  }, page);

  await step("výdaj z fotky s QR Platbou: přečte částku a variabilní symbol", async () => {
    const QR = webRequire("qrcode");
    const buffer = await QR.toBuffer("SPD*1.0*ACC:CZ6508000000192000145399*AM:1873.50*CC:CZK*X-VS:20260153*DT:20261202*MSG:Faktura", { width: 600, margin: 4 });
    await page.goto(base + "/app/vydaje/novy", { waitUntil: "networkidle" });
    await page.locator("input[type=file]").first().setInputFiles({ name: "faktura-qr.png", mimeType: "image/png", buffer });
    await page.waitForSelector("img[alt='Nahraná účtenka']", { timeout: 30000 });
    // čtení textu (OCR) poprvé stahuje češtinu – dáme mu čas
    await page.waitForFunction(() => document.querySelector("#e-total")?.value === "1873,50", null, { timeout: 180000 });
    expect(await page.inputValue("#e-doc") === "20260153", `číslo dokladu: ${await page.inputValue("#e-doc")}`);
    expect(await page.inputValue("#e-paid") === "bank", "platba má být převodem");
    expect(await page.inputValue("#e-supplier") === "", `z QR kódu se vymyslel dodavatel: „${await page.inputValue("#e-supplier")}“`);
    await page.fill("#e-supplier", "Dodavatel z QR test");
    await Promise.all([page.waitForURL(/\/app\/vydaje$/, { timeout: 30000 }), visible(page, "button", /^Uložit výdaj$/).click()]);
    expect((await page.locator("main").innerText()).includes("Dodavatel z QR test"), "výdaj chybí v seznamu");
  }, page);

  await step("dlouhá účtenka: 2 fotky najednou + další část → jeden doklad", async () => {
    await page.goto(base + "/app/vydaje/novy", { waitUntil: "networkidle" });
    const inputs = page.locator("input[type=file]");
    await inputs.nth(0).setInputFiles([await pngFile(page, "horni.png", "Lidl Česká republika"), await pngFile(page, "stred.png", "Rohlík 3,90")]);
    await page.waitForSelector("text=Spojeno z 2 fotek", { timeout: 60000 });
    await page.waitForFunction(() => !document.body.innerText.includes("Čtu doklad"), null, { timeout: 180000 });
    await visible(page, "button", /^\+ Další část účtenky$/).click().catch(() => {});
    await inputs.nth(1).setInputFiles([await pngFile(page, "spodni.png", "Celkem 99,90")]);
    await page.waitForSelector("text=Spojeno z 3 fotek", { timeout: 60000 });
    const img = page.locator("img[alt='Nahraná účtenka']");
    const size = await img.evaluate((i) => i.complete ? { w: i.naturalWidth, h: i.naturalHeight } : new Promise((ok) => { i.onload = () => ok({ w: i.naturalWidth, h: i.naturalHeight }); }));
    expect(size.w === 800 && size.h === 1800, `spojená fotka má ${size.w}×${size.h}, čekali jsme 800×1800`);
    await page.waitForFunction(() => !document.body.innerText.includes("Čtu doklad"), null, { timeout: 180000 });
    await page.fill("#e-supplier", `Dlouhá účtenka ${tag}`);
    await page.fill("#e-total", "99,90");
    await Promise.all([page.waitForURL(/\/app\/vydaje$/, { timeout: 30000 }), visible(page, "button", /^Uložit výdaj$/).click()]);
    expect((await page.locator("main").innerText()).includes(`Dlouhá účtenka ${tag}`), "výdaj chybí v seznamu");
  }, page);

  await step("hromadné nahrání: 3 účtenky najednou, kontrola, přiřazení k zakázce, uložit vše", async () => {
    const date = daysAgo(2);
    const pdf = await pdfFile("hromadne-1.pdf", `<h2>ESTI INTERNATIONAL s.r.o.</h2><p>IČO 25020137</p><p>Daňový doklad č. HR-${tag}</p>
      <p>Datum vystavení ${czDate(date)}</p><p>21 % 500,00 105,00</p><p>Celkem k úhradě 605,00 Kč</p>`);
    const QR = webRequire("qrcode");
    const qr = { name: "hromadne-2.png", mimeType: "image/png", buffer: await QR.toBuffer(`SPD*1.0*ACC:CZ6508000000192000145399*AM:2420.00*CC:CZK*X-VS:${digitsOf(tag)}`, { width: 600, margin: 4 }) };
    const photo = await pngFile(page, "hromadne-3.png", "Účtenka");
    await page.goto(base + "/app/vydaje/hromadne", { waitUntil: "networkidle" });
    await page.getByLabel("Vybrat účtenky").setInputFiles([pdf, qr, photo, await pngFile(page, "omylem.png", "omylem")]);
    await page.waitForSelector("button:has-text('Uložit vše (4)')", { timeout: 240000 });
    await page.click("button[aria-label='Odebrat účtenku 4']");
    await page.waitForSelector("button:has-text('Uložit vše (3)')", { timeout: 10000 });
    expect(/ESTI/i.test(await page.inputValue("#b-supplier-0")), `dodavatel z PDF: ${await page.inputValue("#b-supplier-0")}`);
    expect(/^605[,.]00$/.test(await page.inputValue("#b-total-0")), `částka z PDF: ${await page.inputValue("#b-total-0")}`);
    expect(await page.inputValue("#b-date-0") === date.toISOString().slice(0, 10), "datum z PDF");
    expect(await page.inputValue("#b-total-1") === "2420,00", `částka z QR: ${await page.inputValue("#b-total-1")}`);
    expect(await page.inputValue("#b-supplier-1") === "", `z obrázku s QR kódem nemá vzniknout vymyšlený dodavatel: „${await page.inputValue("#b-supplier-1")}“`);
    await page.fill("#b-supplier-1", `QR dodavatel ${tag}`);
    await page.fill("#b-supplier-2", `Foto dodavatel ${tag}`);
    await page.fill("#b-total-2", "150");
    const foot = (await page.locator("p:has-text('· celkem')").last().innerText()).replace(/\s+/g, " ");
    expect(/3 účtenky · celkem 3 175,00/.test(foot), `souhrn: ${foot}`);
    const job = await page.locator("#b-job-all option").nth(1).getAttribute("value");
    await page.selectOption("#b-job-all", job);
    expect(await page.inputValue("#b-job-2") === job, "přiřazení k zakázce se nepropsalo do účtenek");
    await Promise.all([page.waitForURL(/\/app\/vydaje$/, { timeout: 60000 }), page.click("button:has-text('Uložit vše (3)')")]);
    const list = await page.locator("main").innerText();
    for (const n of [`QR dodavatel ${tag}`, `Foto dodavatel ${tag}`]) expect(list.includes(n), `v seznamu chybí ${n}`);
  }, page);

  await step("archiv účtenek: období, hledání, kategorie, náhledy, detail s fotkou", async () => {
    const year = new Date().getFullYear();
    await checkPage(page, `/app/vydaje?obdobi=${year}`, errors);
    const sumText = (await page.locator("[aria-label=Souhrn]").innerText()).replace(/\s+/g, " ");
    expect(/bez DPH .*Kč · DPH .*Kč/.test(sumText), `souhrn bez DPH / DPH chybí: ${sumText.slice(0, 160)}`);
    expect(/DPH 21 %: základ/.test(sumText), "chybí součet DPH po sazbách");
    const thumbs = page.locator("[aria-label=Účtenky] img");
    expect(await thumbs.count() >= 3, `náhledů fotek je ${await thumbs.count()}`);
    await thumbs.first().scrollIntoViewIfNeeded();
    await thumbs.first().evaluate((i) => i.complete && i.naturalWidth > 0 ? null : new Promise((ok, ko) => { i.onload = ok; i.onerror = () => ko(new Error("náhled účtenky se nenačetl")); }));
    await checkPage(page, `/app/vydaje?obdobi=${year}&q=${encodeURIComponent(`QR dodavatel ${tag}`)}`, errors);
    expect(await page.locator("[aria-label=Účtenky] li").count() === 1, `hledání vrátilo ${await page.locator("[aria-label=Účtenky] li").count()} řádků`);
    await checkPage(page, `/app/vydaje?obdobi=${year}&kategorie=phm&q=${encodeURIComponent(`QR dodavatel ${tag}`)}`, errors);
    expect(await page.locator("text=Žádný výdaj neodpovídá filtru").count() === 1, "filtr kategorie nefunguje");
    await checkPage(page, `/app/vydaje?obdobi=${year}&q=${encodeURIComponent(`Foto dodavatel ${tag}`)}`, errors);
    await page.click(`a:has-text("Foto dodavatel ${tag}")`);
    const img = page.locator("img[alt='Účtenka']");
    await img.waitFor({ timeout: 15000 });
    await img.evaluate((i) => i.complete && i.naturalWidth > 0 ? null : new Promise((ok, ko) => { i.onload = ok; i.onerror = () => ko(new Error("fotka účtenky v detailu se nenačetla")); }));
  }, page);

  await step("souhrn pro účetní: součty, Excel, PDF a ZIP s účtenkami", async () => {
    const year = new Date().getFullYear();
    await checkPage(page, `/app/vydaje/souhrn?obdobi=${year}`, errors);
    const t = await page.locator("main").innerText();
    for (const h of ["Celkem s DPH", "Podle kategorií", "DPH po sazbách", "Doklady"]) expect(t.includes(h), `souhrn: chybí „${h}“`);
    const { unzipSync, strFromU8 } = webRequire("fflate");
    const grab = async (label) => {
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), page.click(`button:has-text('${label}')`)]);
      return { name: dl.suggestedFilename(), buf: readFileSync(await dl.path()) };
    };
    const x = await grab("Excel");
    expect(x.name === `vydaje_${year}.xlsx`, `název Excelu: ${x.name}`);
    const sheet = strFromU8(unzipSync(new Uint8Array(x.buf))["xl/worksheets/sheet1.xml"]);
    for (const n of [`QR dodavatel ${tag}`, `Foto dodavatel ${tag}`, "Celkem (CZK)", "DPH 21 %"]) expect(sheet.includes(n), `Excel: chybí ${n}`);
    const p = await grab("PDF přehled");
    expect(p.buf.subarray(0, 5).toString() === "%PDF-" && p.buf.length > 3000, `PDF přehled je vadný (${p.buf.length} B)`);
    const z = await grab("Stáhnout vše (ZIP)");
    const zip = unzipSync(new Uint8Array(z.buf));
    const names = Object.keys(zip);
    expect(names.includes(`vydaje_${year}.xlsx`) && names.includes(`vydaje_${year}.pdf`), `ZIP: ${names.slice(0, 5).join(", ")}`);
    const receipts = names.filter((n) => n.startsWith("uctenky/"));
    expect(receipts.length >= 4, `v ZIPu je ${receipts.length} účtenek`);
    expect(receipts.some((n) => n.includes(`Foto-dodavatel-${tag}`)), `soubor není pojmenovaný podle dodavatele: ${receipts.join(", ").slice(0, 200)}`);
    expect(receipts.every((n) => zip[n].length > 500), "některá účtenka v ZIPu je prázdná");
    await page.waitForSelector("[role=status]:has-text('ZIP stažen')", { timeout: 10000 });
  }, page);

  await step("import zákazníků: vCard + CSV + Excel, podruhé bez duplicit", async () => {
    const { zipSync, strToU8 } = webRequire("fflate");
    const vcf = { name: "kontakty.vcf", mimeType: "text/vcard", buffer: Buffer.from(
      `BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Import Vcard ${tag}\r\nTEL:+420602${digits}\r\nEMAIL:delivered+e2e-vcf-${tag}@resend.dev\r\nADR:;;Lipová 1;Brno;;60200;Česko\r\nEND:VCARD\r\n`) };
    const csv = { name: "kontakty.csv", mimeType: "text/csv", buffer: Buffer.from(
      `Jméno nebo název;IČO;Telefon;E-mail;Obec\nImport Csv ${tag};;603${digits};delivered+e2e-csv-${tag}@resend.dev;Praha\n`) };
    const sheet = `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Název</t></is></c><c r="B1" t="inlineStr"><is><t>Obec</t></is></c></row>` +
      `<row r="2"><c r="A2" t="inlineStr"><is><t>Import Excel ${tag} s.r.o.</t></is></c><c r="B2" t="inlineStr"><is><t>Ostrava</t></is></c></row></sheetData></worksheet>`;
    const xlsx = { name: "kontakty.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.from(zipSync({ "xl/worksheets/sheet1.xml": strToU8(sheet) })) };
    for (const round of [1, 2]) {
      await page.goto(base + "/app/zakaznici/import-export", { waitUntil: "networkidle" });
      await page.getByLabel("Vybrat soubor s kontakty").setInputFiles([vcf, csv, xlsx]);
      const btn = visible(page, "button", /^Importovat 3 kontakt/);
      await btn.waitFor({ timeout: 30000 });
      await btn.click();
      const msg = await page.waitForSelector("[role=status]:has-text('Uloženo')", { timeout: 30000 });
      const t = await msg.innerText();
      if (round === 1) expect(/Uloženo 3 zákazník/.test(t), `první import: ${t}`);
      else expect(/Uloženo 0 zákazník.*3 už jste měli/.test(t), `druhý import nemá uložit duplicity: ${t}`);
    }
    await page.goto(base + "/app/zakaznici", { waitUntil: "networkidle" });
    const list = await page.locator("main").innerText();
    for (const n of [`Import Vcard ${tag}`, `Import Csv ${tag}`, `Import Excel ${tag} s.r.o.`]) expect(list.includes(n), `v seznamu chybí ${n}`);
  }, page);

  await step("převzetí faktur z jiného programu: ISDOC + PDF", async () => {
    const isdoc = { name: `faktura-${tag}.isdoc`, mimeType: "application/xml", buffer: Buffer.from(
      `<?xml version="1.0" encoding="UTF-8"?><Invoice xmlns="http://isdoc.cz/namespace/2013" version="6.0.2"><DocumentType>1</DocumentType>` +
      `<ID>ISD-${tag}</ID><IssuingSystem>e2e</IssuingSystem><IssueDate>${daysAgo(10).toISOString().slice(0, 10)}</IssueDate><VATApplicable>false</VATApplicable>` +
      `<AccountingCustomerParty><Party><PartyIdentification><ID>25020137</ID></PartyIdentification><PartyName><Name>Odběratel ISDOC s.r.o.</Name></PartyName></Party></AccountingCustomerParty>` +
      `<PaymentMeans><Payment><Details><PaymentDueDate>${daysAgo(-4).toISOString().slice(0, 10)}</PaymentDueDate></Details></Payment></PaymentMeans>` +
      `<LegalMonetaryTotal><PayableAmount>1210.00</PayableAmount></LegalMonetaryTotal></Invoice>`) };
    const pdf = await pdfFile(`jina-${tag}.pdf`, `<h1>Faktura č. PDF-${tag}</h1>
      <table style="width:100%"><tr><td style="width:50%"><b>DODAVATEL</b></td><td><b>ODBĚRATEL</b></td></tr>
      <tr><td>Malíř Novák</td><td>Odběratel PDF test</td></tr><tr><td>IČO 00000019</td><td>Brno</td></tr></table>
      <p>Datum vystavení ${czDate(daysAgo(8))}</p><p>Datum splatnosti ${czDate(daysAgo(-6))}</p><p>Variabilní symbol: 770012345</p><p>Neplátce DPH</p>
      <p>Celkem k úhradě 2 500,00 Kč</p>`);
    await page.goto(base + "/app/faktury/import", { waitUntil: "networkidle" });
    await page.getByLabel("Vybrat faktury k převzetí").setInputFiles([isdoc, pdf]);
    const btn = visible(page, "button", /^Uložit 2 faktur/);
    await btn.waitFor({ timeout: 60000 });
    const table = await page.locator("main").innerText();
    expect(table.includes(`ISD-${tag}`) || (await page.locator(`input[value='ISD-${tag}']`).count()) > 0, "v náhledu chybí faktura z ISDOC");
    expect(table.includes(`PDF-${tag}`) || (await page.locator(`input[value='PDF-${tag}']`).count()) > 0, "v náhledu chybí faktura z PDF");
    await btn.click();
    const msg = await page.waitForSelector("[role=status]:has-text('Uloženo 2 faktur')", { timeout: 60000 });
    expect(!/nepodařilo/.test(await msg.innerText()), await msg.innerText());
    await page.goto(base + "/app/faktury", { waitUntil: "networkidle" });
    const list = await page.locator("main").innerText();
    expect(/Převzaté\s*2/.test(list), "chybí filtr Převzaté s počtem převzatých faktur");
    for (const n of [`ISD-${tag}`, `PDF-${tag}`]) expect(list.includes(n), `v seznamu chybí převzatá faktura ${n}`);
  }, page);

  await step("převzaté faktury v přehledu: součty, filtry, stav platby, údaje z PDF", async () => {
    await page.goto(base + "/app/faktury", { waitUntil: "networkidle" });
    const celkem = await page.getByTestId("faktury-celkem").innerText();
    expect(/Fakturováno celkem \(\d+\)\s+[\d\s\u00a0\u202f]+,\d\d/.test(celkem), `chybí celkový součet: ${celkem}`);
    const notice = await page.getByTestId("prevzate-neovereno").innerText();
    expect(/2 převzaté faktury za 3\s710,00 Kč nemají/.test(notice.replace(/[\u00a0\u202f]/g, " ")), `upozornění na neověřený stav: ${notice}`);
    // údaje přečtené z PDF (variabilní symbol)
    const pdfRow = page.getByTestId("prevzata-faktura").filter({ hasText: `PDF-${tag}` });
    expect(/VS 770012345/.test(await pdfRow.innerText()), "u převzaté faktury chybí variabilní symbol z PDF");
    // telefon: nic nepřetéká do strany, jméno odběratele je celé vidět, řádek se nerozpadá
    const desk = page.viewportSize();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + "/app/faktury?f=prevzate", { waitUntil: "networkidle" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow <= 1, `stránka Faktury na telefonu přetéká do strany o ${overflow} px`);
    const cut = await page.getByTestId("faktury-souhrn").locator(".card p").evaluateAll((ps) => ps.filter((p) => p.scrollWidth > p.parentElement.clientWidth).map((p) => p.textContent));
    expect(cut.length === 0, `částky v souhrnu na telefonu přetékají z karty: ${cut.join(", ")}`);
    const name = page.getByTestId("prevzata-odberatel").filter({ hasText: "Odběratel PDF test" });
    expect(await name.isVisible(), "na telefonu není vidět jméno odběratele");
    expect(await name.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), "jméno odběratele je na telefonu oříznuté");
    const numBox = await page.getByTestId("prevzata-faktura").filter({ hasText: `PDF-${tag}` }).locator("p").nth(1).boundingBox();
    expect(numBox && numBox.width > 150, `řádek s číslem faktury je na telefonu příliš úzký (${numBox?.width} px)`);
    mkdirSync(new URL("./out/", import.meta.url), { recursive: true });
    await page.screenshot({ path: new URL("./out/faktury-mobil.png", import.meta.url).pathname, fullPage: false });
    await page.setViewportSize(desk ?? { width: 1280, height: 800 });
    // filtr „Platba neověřena“ → označit ISDOC fakturu jako zaplacenou
    await page.goto(base + "/app/faktury?f=neovereno", { waitUntil: "networkidle" });
    await page.getByLabel(`Vybrat fakturu ISD-${tag}`).check();
    await page.getByTestId("prevzate-hromadne").getByRole("button", { name: "Zaplaceno", exact: true }).click();
    await page.waitForSelector("[data-testid=prevzate-hromadne] [role=status]:has-text('Změněno 1')", { timeout: 30000 });
    await page.goto(base + "/app/faktury?f=zaplacene", { waitUntil: "networkidle" });
    const paid = await page.locator("main").innerText();
    expect(paid.includes(`ISD-${tag}`), "zaplacená převzatá faktura není ve filtru Zaplacené");
    expect(!paid.includes(`PDF-${tag}`), "neověřená faktura nemá být mezi zaplacenými");
    // druhou označit jako „čeká na platbu“ → objeví se v Čeká na platbu i v součtu na úvodu
    await page.goto(base + "/app/faktury?f=neovereno", { waitUntil: "networkidle" });
    await page.getByLabel(`Vybrat fakturu PDF-${tag}`).check();
    await page.getByTestId("prevzate-hromadne").getByRole("button", { name: "Čeká na platbu" }).click();
    await page.waitForSelector("[data-testid=prevzate-hromadne] [role=status]:has-text('Změněno 1')", { timeout: 30000 });
    await page.goto(base + "/app/faktury?f=nezaplacene", { waitUntil: "networkidle" });
    expect((await page.locator("main").innerText()).includes(`PDF-${tag}`), "faktura označená jako nezaplacená chybí v Čeká na platbu");
    expect(await page.getByTestId("prevzate-neovereno").count() === 0, "po označení nemá zůstat upozornění na neověřené faktury");
    const pdfOpen = page.getByTestId("prevzata-faktura").filter({ hasText: `PDF-${tag}` });
    expect(/splatnost za [5-7] dní/.test(await pdfOpen.innerText()), `chybí počet dní do splatnosti: ${await pdfOpen.innerText()}`);
    // tlačítko „Doplnit údaje z PDF“ projde bez chyby
    await page.getByTestId("prevzate-precist").click();
    await page.waitForSelector("p[role=status]:has-text('Přečteno')", { timeout: 60000 });
    // rychlé „Zaplaceno“ přímo v řádku (s datem úhrady)
    await page.getByRole("button", { name: `Označit fakturu PDF-${tag} jako zaplacenou` }).click();
    await page.getByTestId("rychle-zaplaceno").getByRole("button", { name: "Potvrdit" }).click();
    await page.waitForSelector("[data-testid=rychle-zaplaceno]", { state: "detached", timeout: 30000 });
    await page.goto(base + "/app/faktury?f=zaplacene", { waitUntil: "networkidle" });
    expect((await page.locator("main").innerText()).includes(`PDF-${tag}`), "po rychlém Zaplaceno chybí faktura mezi zaplacenými");
  }, page);
}

/** Podpis v dialogu: tah prstem po ploše, jméno, souhlas, potvrzení. */
async function signInDialog(page, name) {
  const canvas = page.locator("canvas[aria-label='Plocha pro podpis prstem']");
  await canvas.waitFor({ timeout: 15000 });
  const b = await canvas.boundingBox();
  await page.mouse.move(b.x + 30, b.y + 60);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(b.x + 30 + i * 20, b.y + 60 + (i % 2 ? 50 : 0), { steps: 3 });
  await page.mouse.up();
  await page.fill("#sign-name", name);
  await page.locator("[role=dialog] input[type=checkbox]").check();
  await page.click("[role=dialog] button:has-text('Potvrdit podpis')");
  await page.waitForSelector("canvas[aria-label='Plocha pro podpis prstem']", { state: "detached", timeout: 30000 });
}

/** Viditelný prvek s daným textem (na telefonu a počítači bývá totéž tlačítko dvakrát, jedno skryté). */
function visible(page, selector, text) {
  return page.locator(`${selector}:visible`).filter({ hasText: text }).first();
}

async function pdfDownload(page) {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 90000 }), visible(page, "button, a", /Stáhnout PDF/).click()]);
  const buf = readFileSync(await dl.path());
  expect(buf.subarray(0, 5).toString() === "%PDF-" && buf.length > 5000, `PDF je vadné (${buf.length} B)`);
}

// ---------------------------------------------------------------------------------------------
browser = await chromium.launch();
try {
  if (phase === "verejne") await verejne();
  else if (phase === "priprava") await priprava();
  else if (phase === "testy") await testy();
  else { console.error("Použití: node e2e/celek.mjs verejne|priprava|testy [url]"); process.exit(2); }
} finally {
  await browser.close();
}
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} kroků v pořádku${bad.length ? " – SELHALO:" : "."}`);
for (const r of bad) console.log(`  ✗ ${r.name}: ${r.msg}`);
process.exit(bad.length ? 1 : 0);
