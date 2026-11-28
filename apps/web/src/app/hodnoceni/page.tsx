import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { REVIEW_VERIFIED_NOTE } from "@/components/Stars";
import { createClient } from "@/lib/supabase/server";
import { ReviewForm } from "./ReviewForm";

export const metadata: Metadata = { title: "Ohodnoťte firmu", robots: { index: false, follow: false } };

interface Form {
  ok: boolean; reason?: string; firm?: string; title?: string; city?: string; name_preview?: string;
  review?: { rating: number; text: string | null; show_name: boolean; editable: boolean } | null;
}

/** Sem vede odkaz z e-mailu „Jak jste byli spokojeni?“ a ze správy poptávky. */
export default async function ReviewPage({ searchParams }: PageProps<"/hodnoceni">) {
  const t = (await searchParams).t;
  const token = typeof t === "string" ? t : "";
  const supabase = await createClient();
  const { data } = /^[0-9a-f]{64}$/.test(token) ? await supabase.rpc("review_form", { p_token: token }) : { data: null };
  const f = (data ?? { ok: false, reason: "invalid" }) as Form;
  return (
    <main>
      <SiteHeader />
      <div className="mx-auto max-w-xl px-5 py-12">
        {!f.ok ? (
          <section className="card p-6">
            <h1 className="font-display text-[24px] font-extrabold">Odkaz nefunguje</h1>
            <p className="mt-2 text-[15px] text-muted">
              {f.reason === "no_offer" ? "Hodnotit lze jen firmu, jejíž nabídku jste u poptávky vybrali." : "Odkaz je neúplný nebo už neplatí."}
            </p>
            <Link href="/" className="btn-ghost mt-5">Na úvod</Link>
          </section>
        ) : (
          <section className="card p-5 sm:p-6">
            <h1 className="font-display text-[26px] font-extrabold leading-tight">Ohodnoťte firmu {f.firm}</h1>
            <p className="mt-1 text-[15px] text-muted">Poptávka „{f.title}“, {f.city}</p>
            <div className="mt-5">
              {f.review && !f.review.editable ? (
                <p className="rounded-xl bg-paper p-4 text-[15px]">Hodnocení jste už napsali: {"★".repeat(f.review.rating)} ({f.review.rating} z 5). Děkujeme!</p>
              ) : (
                <ReviewForm token={token} namePreview={f.name_preview ?? "Zákazník"} initial={f.review ?? null} />
              )}
            </div>
            <p className="mt-6 text-[13px] text-muted">
              {REVIEW_VERIFIED_NOTE} Hodnocení uvidí zákazníci u nabídek firmy; firma na něj může odpovědět. Nevhodná hodnocení
              (urážky, osobní údaje, reklama) skryjeme. Více v <Link href="/ochrana-osobnich-udaju" className="underline">zásadách ochrany osobních údajů</Link>.
            </p>
          </section>
        )}
      </div>
      <SiteFooter />
    </main>
  );
}
