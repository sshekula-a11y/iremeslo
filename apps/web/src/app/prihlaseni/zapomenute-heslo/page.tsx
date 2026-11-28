import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { ResetRequestForm } from "./ResetRequestForm";

export const metadata: Metadata = { title: "Zapomenuté heslo", robots: { index: false, follow: false } };

export default async function ForgotPasswordPage({ searchParams }: PageProps<"/prihlaseni/zapomenute-heslo">) {
  const e = (await searchParams).email;
  return (
    <main className="min-h-dvh bg-paper px-5 py-8">
      <div className="mx-auto max-w-md">
        <Link href="/" className="inline-block"><Logo variant="full" height={44} priority /></Link>
        <h1 className="mb-2 mt-8 font-display text-[28px] font-extrabold">Zapomenuté heslo</h1>
        <p className="mb-6 text-[15px] text-muted">Pošleme vám e-mailem odkaz, kterým si nastavíte nové heslo.</p>
        <div className="card p-5 sm:p-6"><ResetRequestForm initialEmail={typeof e === "string" ? e.slice(0, 254) : ""} /></div>
        <Link href="/prihlaseni" className="mt-4 inline-flex min-h-11 items-center text-[14px] font-semibold text-accent-ink hover:underline">← Zpět na přihlášení</Link>
      </div>
    </main>
  );
}
