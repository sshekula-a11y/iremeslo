import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/Logo";
import { createSvj } from "../actions";
import { Field, SvjForm } from "../SvjForm";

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
            <Field label="Název společenství" name="name" required minLength={2} maxLength={200} placeholder="Společenství vlastníků Lipová 12, Brno" />
            <Field label="IČO (nepovinné)" name="ico" inputMode="numeric" maxLength={10} placeholder="8 číslic" />
            <fieldset className="space-y-3 border-t border-line pt-3">
              <legend className="label pt-3">První dům</legend>
              <Field label="Ulice a číslo domu" name="street" required minLength={2} maxLength={200} placeholder="Lipová 12" />
              <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
                <Field label="Obec" name="city" required minLength={2} maxLength={100} placeholder="Brno" />
                <Field label="PSČ" name="zip" inputMode="numeric" maxLength={6} placeholder="602 00" />
              </div>
              <Field label="Název domu (nepovinné)" name="building" maxLength={120} placeholder="např. Vchod A" hint="Když má SVJ víc vchodů nebo domů, pojmenujte je – každý dostane vlastní odkaz pro hlášení závad." />
            </fieldset>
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
