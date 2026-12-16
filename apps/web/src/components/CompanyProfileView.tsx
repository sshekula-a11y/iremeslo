import Link from "next/link";
import { Stars } from "@/components/Stars";
import { REGION_LABEL } from "@/lib/inquiries";
import { profileImageUrl, webHref, webLabel, type CompanyProfile } from "@/lib/profile";
import { TrackedLink } from "@/app/firma/[ico]/ProfileTracker";

const czDate = (iso: string) => new Date(iso).toLocaleDateString("cs-CZ", { month: "long", year: "numeric" });

/**
 * Veřejný profil registrované firmy: logo, popis, kontakt, web, obory, oblast, fotogalerie a reference.
 * Používá ho stránka /firma/[IČO] i náhled v aplikaci (preview = kliknutí se nepočítají do statistik).
 */
export function CompanyProfileView({ p, preview = false }: { p: CompanyProfile; preview?: boolean }) {
  const web = webHref(p.web);
  const phoneHref = p.phone ? `tel:${p.phone.replace(/[^\d+]/g, "")}` : null;
  const link = (kind: "web" | "phone" | "email", href: string, label: React.ReactNode, cls: string, external = false) =>
    preview
      ? <a href={href} className={cls} {...(external ? { target: "_blank", rel: "nofollow noopener" } : {})}>{label}</a>
      : <TrackedLink ico={p.ico} kind={kind} href={href} className={cls} external={external}>{label}</TrackedLink>;
  const regions = p.regions.length === 0 ? "celá Česká republika" : p.regions.map((r) => REGION_LABEL[r] ?? r).join(", ");

  return (
    <div className="space-y-6" data-testid="profil-firmy">
      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start gap-4">
          {p.logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profileImageUrl(p.logo)} alt={`Logo ${p.name}`} data-testid="profil-logo"
              className="size-20 shrink-0 rounded-xl bg-white object-contain p-1 ring-1 ring-line sm:size-24" />
          )}
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-[14px]">
              {p.verified && <span className="rounded-full bg-ok-soft px-2.5 py-0.5 font-semibold text-ok">✓ IČO ověřené v ARES</span>}
              <span className="text-muted">Na iRemeslo od {czDate(p.since)}</span>
            </p>
            {p.rating.count > 0 && (
              <p className="mt-2 flex items-center gap-2 text-[15px]" data-testid="profil-hodnoceni">
                <Stars value={p.rating.avg ?? 0} size={18} />
                <strong>{String(p.rating.avg ?? "").replace(".", ",")}</strong>
                <span className="text-muted">· počet hodnocení: {p.rating.count}</span>
              </p>
            )}
            {p.about && <p className="mt-3 whitespace-pre-line text-[16px] leading-relaxed" data-testid="profil-popis">{p.about}</p>}
          </div>
        </div>

        {(phoneHref || p.email || web) && (
          <div className="mt-5 flex flex-wrap gap-2" data-testid="profil-kontakt">
            {phoneHref && link("phone", phoneHref, <>📞 {p.phone}</>, "btn-primary")}
            {p.email && link("email", `mailto:${p.email}`, <>✉ {p.email}</>, "btn-ghost")}
            {web && link("web", web, <>🌐 {webLabel(p.web!)}</>, "btn-ghost", true)}
          </div>
        )}
      </section>

      {(p.categories.length > 0 || p.city) && (
        <section className="card p-5" aria-labelledby="profil-obory">
          <h2 id="profil-obory" className="font-display text-[20px] font-extrabold">Co firma dělá</h2>
          {p.categories.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {p.categories.map((c) => <li key={c} className="rounded-full bg-paper px-3 py-1 text-[14px] ring-1 ring-line">{c}</li>)}
            </ul>
          )}
          <dl className="mt-3 space-y-1 text-[15px]">
            {p.city && <div><dt className="inline text-muted">Sídlo: </dt><dd className="inline">{p.city}</dd></div>}
            <div><dt className="inline text-muted">Oblast působení: </dt><dd className="inline">{regions}</dd></div>
          </dl>
        </section>
      )}

      {p.gallery.length > 0 && (
        <section aria-labelledby="profil-galerie" className="space-y-3">
          <h2 id="profil-galerie" className="font-display text-[22px] font-extrabold">Ukázky prací</h2>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="profil-galerie">
            {p.gallery.map((g, i) => (
              <li key={g}>
                <a href={profileImageUrl(g)} target="_blank" rel="noopener" className="block overflow-hidden rounded-xl ring-1 ring-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={profileImageUrl(g)} alt={`${p.name} – ukázka práce ${i + 1}`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                </a>
              </li>
            ))}
          </ul>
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
              <li key={i} className="card p-4">
                <p className="flex flex-wrap items-center gap-2 text-[14px]">
                  <Stars value={r.rating} />
                  <span className="font-semibold">{r.author}</span>
                  {r.city && <span className="text-muted">· {r.city}</span>}
                  <span className="text-muted">· {new Date(r.created_at).toLocaleDateString("cs-CZ")}</span>
                </p>
                {r.category && <p className="mt-1 text-[13px] text-muted">{r.category}</p>}
                {r.text && <p className="mt-2 text-[15px]">{r.text}</p>}
                {r.reply && <p className="mt-2 rounded-lg bg-paper p-3 text-[14px]"><strong>Odpověď firmy:</strong> {r.reply}</p>}
              </li>
            ))}
          </ul>
        )}
        <p className="text-[13px] text-muted">Hodnocení jsou ověřená: napsat je může jen zákazník po zakázce zadané přes iRemeslo.</p>
      </section>

      {!preview && (
        <section className="card flex flex-wrap items-center justify-between gap-4 bg-accent-soft p-5" aria-labelledby="poptat-firmu">
          <div>
            <h2 id="poptat-firmu" className="font-display text-[20px] font-extrabold">Potřebujete udělat práci?</h2>
            <p className="text-[15px] text-muted">Zadejte poptávku zdarma – ozvou se vám ověření řemeslníci z vašeho kraje.</p>
          </div>
          <Link href="/poptavky/nova" className="btn-primary">Zadat poptávku zdarma</Link>
        </section>
      )}
    </div>
  );
}
