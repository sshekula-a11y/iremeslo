import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin";
import { mapyConfigured, searchMapy } from "@/lib/mapy";

export const metadata: Metadata = { title: "Mapy.com" };

/** Stav napojení na Mapy.com (firmy z firmy.cz ve výsledcích /hledat). */
export default async function AdminMapy() {
  await requireAdmin();
  const on = mapyConfigured();
  const probe = on ? await searchMapy("Autoservis", "Brno", 3) : [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[26px] font-extrabold">Mapy.com</h1>
        <p className="mt-1 text-[14px] text-muted">Na stránce hledání (/hledat) se pod firmami z registru zobrazí i provozovny z Mapy.com (data firmy.cz).</p>
      </div>

      <div className={`rounded-2xl px-4 py-3 text-[14px] ${on && probe.length ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`} role="status" data-testid="mapy-stav">
        {!on
          ? <><strong>Vypnuto</strong> – na Vercelu chybí proměnná <span className="num">MAPY_API_KEY</span>.</>
          : probe.length
            ? <>Zapnuto – zkušební dotaz „Autoservis Brno“ vrátil {probe.map((p) => p.name).join(", ")}.</>
            : <><strong>Klíč je nastavený, ale Mapy.com nic nevrátily</strong> – zkontrolujte klíč a limit na developer.mapy.com (chyba je v protokolu Vercelu).</>}
      </div>

      <section className="card space-y-2 p-4 text-[14px]" aria-labelledby="zapnout">
        <h2 id="zapnout" className="font-display text-[17px] font-bold">Jak zapnout</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Na <a className="underline" href="https://developer.mapy.com" target="_blank" rel="noopener noreferrer">developer.mapy.com</a> se přihlaste účtem Seznam a vytvořte projekt a API klíč.</li>
          <li>Ve Vercelu: projekt iremeslo → Settings → Environment Variables → přidat <span className="num">MAPY_API_KEY</span> (Production).</li>
          <li>Vercel → Deployments → poslední nasazení → Redeploy. Pak obnovte tuto stránku.</li>
        </ol>
        <p className="text-muted">Klíč nikam jinam nepište (do chatu ani do kódu). Výsledky se ukládají na 24 hodin, takže stejný dotaz nespotřebuje kredit znovu.</p>
      </section>
    </div>
  );
}
