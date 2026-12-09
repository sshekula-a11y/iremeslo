import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { createClient } from "@/lib/supabase/server";
import { acceptInvitation, signOutToInvitation } from "./actions";

export const metadata: Metadata = { title: "Pozvánka do firmy", robots: { index: false, follow: false } };

interface Info { ok: boolean; company?: string; email?: string; role?: "office" | "worker"; reason?: string }

/** Sem vede odkaz z e-mailu s pozvánkou. Nepřihlášený se přihlásí nebo zaregistruje a vrátí se sem. */
export default async function InvitationPage({ searchParams }: PageProps<"/pozvanka">) {
  const sp = await searchParams;
  const token = typeof sp.t === "string" && /^[0-9a-f]{40,64}$/.test(sp.t) ? sp.t : "";
  const supabase = await createClient();
  const { data } = token ? await supabase.rpc("invitation_info", { p_token: token }) : { data: null };
  const info = (data ?? { ok: false, reason: "invalid" }) as Info;
  const { data: claims } = await supabase.auth.getClaims();
  const myEmail = (claims?.claims?.email as string | undefined)?.toLowerCase() ?? null;
  const back = `/pozvanka?t=${token}`;
  const roleText = info.role === "worker" ? "Uvidíte své zakázky, termíny a adresy prací. Ceny, zisk ani kontakty na zákazníky neuvidíte." : "Budete spravovat zakázky, zákazníky a doklady firmy. Kontakty z poptávek vidí jen majitel.";

  return (
    <main className="min-h-dvh bg-paper px-5 py-8">
      <div className="mx-auto max-w-md">
        <Link href="/" className="inline-block"><Logo variant="full" height={44} priority /></Link>
        <div className="card mt-8 p-5 sm:p-6">
          {!info.ok ? (
            <>
              <h1 className="font-display text-[24px] font-extrabold">Pozvánka neplatí</h1>
              <p className="mt-2 text-[15px] text-muted">
                {info.reason === "accepted" ? "Pozvánka už byla přijata – stačí se přihlásit." : info.reason === "expired" ? "Pozvánka vypršela (platí 7 dní). Požádejte majitele firmy o novou." : "Odkaz je neúplný nebo neplatný."}
              </p>
              <Link href="/prihlaseni" className="btn-primary mt-5 w-full">Přihlásit se</Link>
            </>
          ) : (
            <>
              <h1 className="font-display text-[24px] font-extrabold leading-tight">Pozvánka do firmy {info.company}</h1>
              <p className="mt-2 text-[15px] text-muted">Pozvánka pro <strong className="text-ink">{info.email}</strong>. {roleText}</p>
              {sp.chyba && <p className="mt-4 rounded-xl bg-warn-soft px-3 py-2.5 text-[14px] text-warn" role="alert">{sp.chyba === "email" ? "Jste přihlášení jiným e-mailem, než pro který je pozvánka." : "Pozvánku se nepodařilo přijmout. Zkuste to prosím znovu."}</p>}
              {myEmail === info.email ? (
                <form action={acceptInvitation} className="mt-5">
                  <input type="hidden" name="t" value={token} />
                  <button className="btn-primary w-full">Přijmout pozvánku</button>
                </form>
              ) : myEmail ? (
                <div className="mt-5 space-y-3">
                  <p className="text-[14px]">Jste přihlášení jako <strong>{myEmail}</strong>. Pro přijetí se odhlaste a přihlaste se e-mailem {info.email}.</p>
                  <form action={signOutToInvitation}><input type="hidden" name="t" value={token} /><button className="btn-ghost w-full">Odhlásit se</button></form>
                </div>
              ) : (
                <div className="mt-5 space-y-3">
                  <Link href={`/prihlaseni?rezim=registrace&email=${encodeURIComponent(info.email ?? "")}&next=${encodeURIComponent(back)}`} className="btn-primary w-full">Vytvořit účet zdarma</Link>
                  <Link href={`/prihlaseni?email=${encodeURIComponent(info.email ?? "")}&next=${encodeURIComponent(back)}`} className="btn-ghost w-full">Už mám účet – přihlásit se</Link>
                  <p className="text-[13px] text-muted">Účet pro zaměstnance je zdarma – platí firma, která vás pozvala.</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
