import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { createClient } from "@/lib/supabase/server";
import { NewPasswordForm } from "./NewPasswordForm";

export const metadata: Metadata = { title: "Nové heslo", robots: { index: false, follow: false } };

export default async function NewPasswordPage({ searchParams }: PageProps<"/prihlaseni/nove-heslo">) {
  const t = (await searchParams).t;
  const token = typeof t === "string" && /^[0-9a-f]{64}$/.test(t) ? t : "";
  const supabase = await createClient();
  const { data } = token ? await supabase.rpc("password_reset_info", { p_token: token }) : { data: null };
  const info = (data ?? { ok: false }) as { ok: boolean; email?: string; reason?: string };
  return (
    <main className="min-h-dvh bg-paper px-5 py-8">
      <div className="mx-auto max-w-md">
        <Link href="/" className="inline-block"><Logo variant="full" height={44} priority /></Link>
        <h1 className="mb-2 mt-8 font-display text-[28px] font-extrabold">Nové heslo</h1>
        {info.ok ? (
          <>
            <p className="mb-6 text-[15px] text-muted">Pro účet <strong className="text-ink">{info.email}</strong>. Po změně vás odhlásíme na ostatních zařízeních.</p>
            <div className="card p-5 sm:p-6"><NewPasswordForm token={token} /></div>
          </>
        ) : (
          <div className="card p-5 sm:p-6">
            <p className="text-[15px]">{info.reason === "used" ? "Tento odkaz už byl použitý." : "Odkaz je neplatný nebo vypršel (platí 1 hodinu)."}</p>
            <Link href="/prihlaseni/zapomenute-heslo" className="btn-primary mt-4 w-full">Poslat nový odkaz</Link>
          </div>
        )}
      </div>
    </main>
  );
}
