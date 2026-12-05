import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/Logo";
import { ReportForm } from "./ReportForm";

export const metadata: Metadata = { title: "Nahlásit závadu v domě", robots: { index: false, follow: false } };

export default async function ReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = /^[0-9a-f]{32}$/.test(token) ? await supabase.rpc("svj_report_info", { p_token: token }) : { data: null };
  const info = data as { building: string; street: string; city: string; svj: string } | null;
  return (
    <main className="min-h-dvh bg-paper px-4 py-6">
      <div className="mx-auto max-w-xl">
        <Link href="/" aria-label="iRemeslo.cz"><Logo height={26} /></Link>
        {!info ? (
          <div className="card mt-6 p-6">
            <h1 className="font-display text-[24px] font-extrabold">Odkaz pro hlášení neplatí</h1>
            <p className="mt-2 text-muted">Výbor mohl vydat nový odkaz nebo hlášení vypnout. Podívejte se na aktuální plakát ve vchodu, nebo se obraťte přímo na výbor.</p>
          </div>
        ) : (
          <>
            <p className="mt-6 text-[14px] font-semibold text-muted">{info.svj}</p>
            <h1 className="font-display text-[26px] font-extrabold leading-tight">Nahlásit závadu v domě</h1>
            <p className="mt-1 text-[15px]">{info.building !== info.street ? `${info.building} – ` : ""}{info.street}, {info.city}</p>
            <div className="card mt-4 p-5"><ReportForm token={token} /></div>
            <p className="mt-4 text-[13px] text-muted">
              Hlášení dostane výbor společenství e-mailem. Kontakt použije jen k vyřízení závady.{" "}
              <Link href="/ochrana-osobnich-udaju#svj-aplikace" className="underline">Ochrana osobních údajů</Link>
            </p>
          </>
        )}
      </div>
    </main>
  );
}
