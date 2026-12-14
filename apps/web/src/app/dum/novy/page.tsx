import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/Logo";
import { createSvj } from "../actions";
import { SvjForm } from "../SvjForm";
import { SvjAresFields } from "./SvjAresFields";

export const metadata: Metadata = { title: "Založit společenství · iRemeslo SVJ", robots: { index: false } };

export default async function NewSvjPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { count } = await supabase.from("svj_members").select("svj_id", { count: "exact", head: true }).eq("user_id", user.id);
  return (
    <main className="min-h-dvh bg-paper px-4 py-8">
      <div className="mx-auto max-w-xl">
        <Link href="/" aria-label="iRemeslo.cz"><Logo height={30} /></Link>
        <h1 className="mt-6 font-display text-[28px] font-extrabold leading-tight">Založte své společenství</h1>
        <p className="mt-2 text-[15px] text-muted">
          iRemeslo SVJ je v betaverzi <strong className="text-ink">zdarma</strong>. Cenu oznámíme s předstihem, než začne platit – nic se neobjedná samo.
          Jednotky, vlastníky a další domy doplníte potom.
        </p>
        <div className="card mt-5 p-5">
          <SvjForm action={createSvj} submit="Založit a pokračovat" testid="svj-novy">
            <SvjAresFields />
            <label className="block">
              <span className="label">Vaše role</span>
              <select name="role" className="field" defaultValue="vybor">
                <option value="vybor">Člen výboru / předseda</option>
                <option value="spravce">Správce domu</option>
              </select>
            </label>
          </SvjForm>
        </div>
        {(count ?? 0) > 0 && <p className="mt-4 text-[14px]"><Link href="/dum" className="font-semibold text-accent-ink">← Zpět do společenství</Link></p>}
        <p className="mt-4 text-[13px] text-muted">
          Údaje o vlastnících spravujete vy (jako správce osobních údajů); my je zpracováváme jen pro vás.
          Více v <Link href="/ochrana-osobnich-udaju#svj-aplikace" className="underline">ochraně osobních údajů</Link>.
        </p>
      </div>
    </main>
  );
}
