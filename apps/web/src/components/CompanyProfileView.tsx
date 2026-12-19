import Link from "next/link";
import { Stars } from "@/components/Stars";
import { ProfileGallery } from "@/components/ProfileGallery";
import { REGION_LABEL } from "@/lib/inquiries";
import { profileImageUrl, publicImagePath, webHref, webLabel, type CompanyProfile } from "@/lib/profile";
import { TrackedLink } from "@/app/firma/[ico]/ProfileTracker";

const czDate = (iso: string) => new Date(iso).toLocaleDateString("cs-CZ", { month: "long", year: "numeric" });
const krajePlural = (n: number) => (n === 1 ? "kraj" : n < 5 ? "kraje" : "krajů");
const avgLabel = (a: number | null) => (a ?? 0).toLocaleString("cs-CZ", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Veřejný profil registrované firmy: titulní fotka, velké logo, rychlé údaje, kontakt, popis,
 * ukázky prací (zvětšení na stránce), obory, oblast a ověřená hodnocení.
 * Používá ho stránka /firma/[IČO] i náhled v aplikaci (preview = kliknutí se nepočítají do statistik,
 * obrázky z úložiště, protože nezveřejněný profil na čitelných adresách /firma/IČO/foto/N není).
 */
export function CompanyProfileView({ p, preview = false }: { p: CompanyProfile; preview?: boolean }) {
  const web = webHref(p.web);
  const phoneHref = p.phone ? `tel:${p.phone.replace(/[^\d+]/g, "")}` : null;
  const img = (file: string, index?: number) => (preview ? profileImageUrl(file) : publicImagePath(p.ico, file, index));
  const link = (kind: "web" | "phone" | "email", href: string, label: React.ReactNode, cls: string, external = false) =>
    preview
      ? <a href={href} className={cls} {...(external ? { target: "_blank", rel: "nofollow noopener" } : {})}>{label}</a>
      : <TrackedLink ico={p.ico} kind={kind} href={href} className={cls} external={external}>{label}</TrackedLink>;
  const regionNames = p.regions.map((r) => REGION_LABEL[r] ?? r);
  const cover = p.gallery[0];
  const Name = preview ? "p" : "h1";
  const gallery = p.gallery.map((g, i) => ({ src: img(g, i), href: img(g, i), alt: `${p.name} – ukázka práce ${i + 1}` }));
  const facts: [string, React.ReactNode, string][] = [
    ["Hodnocení", p.rating.count > 0 ? <>{avgLabel(p.rating.avg)} <span className="text-accent">★</span></> : "Nová firma",
      p.rating.count > 0 ? `ověřených hodnocení: ${p.rating.count}` : "zatím bez hodnocení"],
    ["Oblast působení", p.regions.length === 0 ? "Celá ČR" : `${p.regions.length} ${krajePlural(p.regions.length)}`,
      p.regions.length === 0 ? "pracuje po celé republice" : regionNames.slice(0, 2).join(", ") + (regionNames.length > 2 ? "…" : "")],
    ["Ukázky prací", String(p.gallery.length), p.gallery.length ? "fotek hotových zakázek" : "zatím bez fotek"],
    ["Na iRemeslo od", czDate(p.since), "profil spravuje sama firma"],
  ];

  return (
    <div className="space-y-6" data-testid="profil-firmy">
      {/* úvodní karta */}
      <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line" data-testid="profil-hlavicka">
        <div className="relative h-36 bg-gradient-to-br from-ink via-ink-2 to-ink sm:h-60">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={img(cover, 0)} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div aria-hidden="true" className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_20%_30%,#fe820d_0,transparent_40%),radial-gradient(circle_at_85%_70%,#ffffff_0,transparent_35%)]" />
          )}
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
          {p.verified && (
            <span className="absolute right-3 top-3 rounded-full bg-white/95 px-3 py-1 text-[13px] font-semibold text-ok shadow sm:right-5 sm:top-5">✓ Ověřená firma</span>
          )}
        </div>

        <div className="px-5 pb-6 sm:px-8 sm:pb-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-6">
            {p.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={img(p.logo)} alt={`Logo ${p.name}`} data-testid="profil-logo"
                className="relative z-10 -mt-16 size-32 shrink-0 rounded-2xl bg-white object-contain p-2 shadow-lg ring-4 ring-white sm:-mt-24 sm:size-44" />
            ) : (
              <span aria-hidden="true"
                className="relative z-10 -mt-16 grid size-32 shrink-0 place-items-center rounded-2xl bg-accent font-display text-[56px] font-extrabold text-white shadow-lg ring-4 ring-white sm:-mt-24 sm:size-44 sm:text-[72px]">
                {p.name.trim().charAt(0).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1 sm:pb-1">
              <Name className="font-display text-[28px] font-extrabold leading-[1.1] tracking-tight sm:text-[38px]" {...(preview ? {} : { "data-testid": "firma-nazev" })}>
                {p.name}
              </Name>
              <p className="num mt-1.5 text-[15px] text-muted">
                IČO {p.ico}{p.city ? ` · ${p.city}` : ""}
              </p>
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px]">
                {p.verified && <span className="rounded-full bg-ok-soft px-2.5 py-0.5 font-semibold text-ok">✓ IČO ověřené v ARES</span>}
                {p.rating.count > 0 && (
                  <span className="inline-flex items-center gap-1.5" data-testid="profil-hodnoceni">
                    <Stars value={p.rating.avg ?? 0} size={17} />
                    <strong>{avgLabel(p.rating.avg)}</strong>
                    <span className="text-muted">({p.rating.count})</span>
                  </span>
                )}
              </p>
            </div>
          </div>

          {p.categories.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2" aria-label="Obory firmy">
              {p.categories.slice(0, 6).map((c) => <li key={c} className="rounded-full bg-accent-soft px-3 py-1 text-[14px] font-semibold text-accent-ink">{c}</li>)}
              {p.categories.length > 6 && <li className="rounded-full bg-paper px-3 py-1 text-[14px] text-muted ring-1 ring-line">+{p.categories.length - 6}</li>}
            </ul>
          )}

          {(phoneHref || p.email || web) && (
            <div className="mt-5 flex flex-wrap gap-2" data-testid="profil-kontakt">
              {phoneHref && link("phone", phoneHref, <>📞 {p.phone}</>, "btn-primary")}
              {p.email && link("email", `mailto:${p.email}`, <>✉ {p.email}</>, "btn-ghost")}
              {web && link("web", web, <>🌐 {webLabel(p.web!)}</>, "btn-ghost", true)}
            </div>
          )}
        </div>
      </section>

      {/* rychlé údaje */}
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="profil-udaje">
        {facts.map(([k, v, sub]) => (
          <div key={k} className="card p-4">
            <dt className="text-[13px] font-semibold uppercase tracking-wide text-muted">{k}</dt>
            <dd className="mt-1 font-display text-[22px] font-extrabold leading-tight first-letter:uppercase">{v}</dd>
            <dd className="mt-0.5 truncate text-[13px] text-muted">{sub}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          {p.about && (
            <section className="card p-5 sm:p-6" aria-labelledby="profil-o-firme">
              <h2 id="profil-o-firme" className="font-display text-[22px] font-extrabold">O firmě</h2>
              <p className="mt-3 whitespace-pre-line text-[16px] leading-relaxed" data-testid="profil-popis">{p.about}</p>
            </section>
          )}

          {gallery.length > 0 && (
            <section aria-labelledby="profil-galerie-nadpis" className="space-y-3">
              <h2 id="profil-galerie-nadpis" className="font-display text-[22px] font-extrabold">
                Ukázky prací <span className="text-[16px] font-semibold text-muted">({gallery.length})</span>
              </h2>
              <ProfileGallery images={gallery} />
            </section>
          )}

          <section aria-labelledby="profil-reference" className="space-y-3">
            <h2 id="profil-reference" className="font-display text-[22px] font-extrabold">Reference</h2>
            {p.reviews.length === 0 ? (
              <p className="card p-5 text-[15px] text-muted" data-testid="profil-bez-referenci">
                Zatím bez hodnocení. Hodnotit mohou jen zákazníci, kteří firmě zadali zakázku přes iRemeslo – recenze tu proto nejdou koupit ani napsat předem.
              </p>
            ) : (
              <ul className="space-y-3" data-testid="profil-reference">
                {p.reviews.map((r, i) => (
                  <li key={i} className="card p-4 sm:p-5">
                    <p className="flex flex-wrap items-center gap-2 text-[14px]">
                      <Stars value={r.rating} />
                      <span className="font-semibold">{r.author}</span>
                      {r.city && <span className="text-muted">· {r.city}</span>}
                      <span className="text-muted">· {new Date(r.created_at).toLocaleDateString("cs-CZ")}</span>
                    </p>
                    {r.category && <p className="mt-1 text-[13px] text-muted">{r.category}</p>}
                    {r.text && <p className="mt-2 text-[15px] leading-relaxed">„{r.text}“</p>}
                    {r.reply && <p className="mt-3 rounded-lg bg-paper p-3 text-[14px]"><strong>Odpověď firmy:</strong> {r.reply}</p>}
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[13px] text-muted">Hodnocení jsou ověřená: napsat je může jen zákazník po zakázce zadané přes iRemeslo.</p>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          {(p.categories.length > 0 || p.city) && (
            <section className="card p-5" aria-labelledby="profil-obory">
              <h2 id="profil-obory" className="font-display text-[18px] font-extrabold">Co firma dělá</h2>
              {p.categories.length > 0 && (
                <ul className="mt-3 space-y-1.5 text-[15px]">
                  {p.categories.map((c) => <li key={c} className="flex gap-2"><span aria-hidden="true" className="text-accent">✓</span>{c}</li>)}
                </ul>
              )}
            </section>
          )}
          <section className="card p-5" aria-labelledby="profil-oblast">
            <h2 id="profil-oblast" className="font-display text-[18px] font-extrabold">Kde působí</h2>
            <dl className="mt-3 space-y-1.5 text-[15px]">
              {p.city && <div><dt className="inline text-muted">Sídlo: </dt><dd className="inline font-semibold">{p.city}</dd></div>}
              <div><dt className="inline text-muted">Oblast: </dt><dd className="inline">{regionNames.length ? regionNames.join(", ") : "celá Česká republika"}</dd></div>
            </dl>
          </section>
          {!preview && (
            <section className="card bg-accent-soft p-5" aria-labelledby="poptat-firmu">
              <h2 id="poptat-firmu" className="font-display text-[18px] font-extrabold">Potřebujete udělat práci?</h2>
              <p className="mt-1 text-[14px] text-muted">Zadejte poptávku zdarma – ozvou se vám ověření řemeslníci z vašeho kraje.</p>
              <Link href="/poptavky/nova" className="btn-primary mt-3 w-full justify-center">Zadat poptávku zdarma</Link>
            </section>
          )}
        </aside>
      </div>

      {!preview && (phoneHref || p.email) && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-line bg-white/95 p-3 backdrop-blur sm:hidden" data-testid="profil-lista">
          {phoneHref && link("phone", phoneHref, <>📞 Zavolat</>, "btn-primary flex-1 justify-center")}
          {p.email && link("email", `mailto:${p.email}`, <>✉ Napsat</>, `${phoneHref ? "btn-ghost" : "btn-primary"} flex-1 justify-center`)}
        </div>
      )}
    </div>
  );
}
