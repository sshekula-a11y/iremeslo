import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { MyProfile, ProfileStats } from "@/lib/profile";
import { CompanyProfileView } from "@/components/CompanyProfileView";
import { ProfileEditor } from "./ProfileEditor";
import { DataLayerEvent } from "@/components/DataLayerEvent";
import { requireUser } from "@/lib/data";

export const metadata: Metadata = { title: "Veřejný profil firmy" };

const n = (v: number) => v.toLocaleString("cs-CZ");

function StatRow({ label, s, id }: { label: string; s: ProfileStats; id: string }) {
  const items: [string, number][] = [["Zobrazení profilu", s.views], ["Kliknutí na telefon", s.phone], ["Kliknutí na e-mail", s.email], ["Kliknutí na web", s.web]];
  return (
    <div>
      <p className="text-[14px] font-semibold text-muted">{label}</p>
      <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {items.map(([t, v]) => (
          <div key={t} className="rounded-xl bg-paper p-3">
            <dt className="text-[13px] text-muted">{t}</dt>
            <dd className="num font-display text-[24px] font-extrabold" data-testid={`profil-stat-${id}-${t === "Zobrazení profilu" ? "zobrazeni" : t.split(" ").pop()}`}>{n(v)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default async function ProfilePage({ searchParams }: PageProps<"/app/profil">) {
  const company = await requireStaff();
  const justAdded = (await searchParams).pridano === "1";
  const user = justAdded ? await requireUser() : null;
  const supabase = await createClient();
  const [{ data, error }, { data: c }] = await Promise.all([
    supabase.rpc("my_company_profile", { p_company: company.id }),
    supabase.from("companies").select("logo_path, phone, email, web").eq("id", company.id).single(),
  ]);
  if (error || !data) throw new Error("Profil se nepodařilo načíst.");
  const p = data as MyProfile;
  const canEdit = company.role === "owner";
  const missing = [!c?.phone && "telefon", !c?.email && "e-mail", !c?.web && "web"].filter(Boolean) as string[];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="font-display text-[26px] font-extrabold">Veřejný profil firmy</h1>
        <p className="text-[14px] text-muted">Zdarma. Zákazníci vás najdou podle oboru a místa, uvidí logo, fotky prací, kontakt a ověřená hodnocení.</p>
      </div>

      {justAdded && (
        <section className="card overflow-hidden" aria-labelledby="firma-pridana" data-testid="profil-pridano">
          <DataLayerEvent name="sign_up" />
          <div className="bg-ink px-5 py-5 text-white">
            <h2 id="firma-pridana" className="font-display text-[22px] font-extrabold leading-tight">Firma {p.name} je přidaná</h2>
            <p className="mt-1 text-[15px] text-white/75">Teď doplňte logo, popis činnosti a fotky prací – profil se zveřejní sám, jakmile ověříme IČO v ARES.</p>
          </div>
          <p className="flex gap-3 px-5 py-4 text-[14px]">
            <span aria-hidden="true" className="text-[18px] leading-5">✉</span>
            <span>
              Účet jsme vám založili automaticky. Na <strong className="break-all">{user?.email}</strong> jsme poslali přihlašovací e-mail a odkaz
              „Nastavit heslo“ – bez hesla se příště nepřihlásíte. Odkaz zároveň potvrdí e-mail a platí 7 dní.
            </span>
          </p>
        </section>
      )}

      {p.live ? (
        <p className="rounded-xl bg-ok-soft px-4 py-3 text-[15px] text-ok" data-testid="profil-stav">
          <strong>Profil je zveřejněný</strong> na adrese{" "}
          <Link href={`/firma/${p.ico}`} target="_blank" className="font-semibold underline" data-testid="profil-odkaz">iremeslo.cz/firma/{p.ico}</Link>.
        </p>
      ) : p.published && !p.verified ? (
        <p className="rounded-xl bg-warn-soft px-4 py-3 text-[15px] text-warn" data-testid="profil-stav">
          <strong>Profil se zveřejní, jakmile bude IČO ověřené v ARES.</strong> Ověření běží samo, obvykle do dvou minut. Stav uvidíte v <Link href="/app/nastaveni" className="underline">Nastavení firmy</Link>.
        </p>
      ) : (
        <p className="rounded-xl bg-paper px-4 py-3 text-[15px] ring-1 ring-line" data-testid="profil-stav">
          Profil zatím <strong>není zveřejněný</strong>. Vyplňte ho a zaškrtněte „Zveřejnit profil firmy“.
        </p>
      )}

      <section className="card space-y-4 p-4 sm:p-5" aria-labelledby="profil-statistiky" data-testid="profil-statistiky">
        <h2 id="profil-statistiky" className="font-display text-[19px] font-bold">Statistiky</h2>
        <StatRow label="Posledních 30 dní" s={p.stats_30d} id="30" />
        <StatRow label="Celkem" s={p.stats_total} id="celkem" />
        <p className="text-[13px] text-muted">
          Počítá se nejvýš jedno zobrazení a jedno kliknutí od jednoho návštěvníka za návštěvu. Hodnocení: {p.rating.count ? `${String(p.rating.avg).replace(".", ",")} z 5 (${p.rating.count})` : "zatím žádné"}.{" "}
          <Link href="/poptavky" className="font-semibold text-accent-ink underline">Prohlédnout poptávky</Link>
        </p>
      </section>

      {missing.length > 0 && (
        <p className="rounded-xl bg-accent-soft px-4 py-3 text-[14px]">
          Na profilu chybí {missing.join(", ")}. Doplníte je v <Link href="/app/nastaveni" className="font-semibold underline">Nastavení firmy</Link>.
        </p>
      )}

      <ProfileEditor
        companyId={company.id}
        canEdit={canEdit}
        initial={{ published: p.published, about: p.about ?? "", showPhone: p.show_phone, showEmail: p.show_email }}
        logo={p.logo}
        gallery={p.gallery}
        hasInvoiceLogo={!!c?.logo_path}
      />
      {!canEdit && <p className="text-[14px] text-muted">Profil upravuje majitel firmy.</p>}

      <section aria-labelledby="profil-nahled" className="space-y-3">
        <h2 id="profil-nahled" className="font-display text-[22px] font-extrabold">Náhled profilu</h2>
        <div className="rounded-2xl bg-paper p-3 ring-1 ring-line sm:p-4">
          <h3 className="mb-3 font-display text-[24px] font-extrabold">{p.name}</h3>
          <CompanyProfileView p={p} preview />
        </div>
      </section>
    </div>
  );
}
