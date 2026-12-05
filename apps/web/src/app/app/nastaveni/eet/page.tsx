import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { eetConfigured } from "@/lib/eet/secret";
import { certExpiresSoon, eetMissing, loadEet } from "@/lib/eet/service";
import { EetSettingsForm, EetVerify } from "./EetSettingsForm";

export const metadata: Metadata = { title: "EET – evidence tržeb" };

export default async function EetSettingsPage() {
  const company = await requireStaff();
  const s = await loadEet(company.id);
  const configured = eetConfigured();
  const missing = eetMissing(s);
  const isOwner = company.role === "owner";
  const expiresSoon = certExpiresSoon(s);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <p className="text-[13px]"><Link href="/app/eet" className="font-semibold text-accent-ink underline">← Evidované tržby</Link></p>
        <h1 className="mt-1 font-display text-[24px] font-extrabold">EET – evidence tržeb</h1>
        <p className="text-[14px] text-muted">
          Od 1. 1. 2027 se evidují platby přijaté při osobním kontaktu se zákazníkem – hotově, kartou i QR platbou na místě.
          Platby převodem na účet bez osobního kontaktu se neevidují. Aplikace pošle tržbu do EET sama, když u faktury
          zadáte „Zaplaceno hotově / kartou“ nebo vystavíte příjmový pokladní doklad.
        </p>
      </div>

      {!configured ? (
        <div className="card p-4 text-[14px]" role="status">
          EET zatím není v aplikaci zapnuté – provozovatel ještě nenastavil šifrovací klíč pro bezpečné uložení certifikátů.
        </div>
      ) : (
        <>
          <div className={`card p-4 text-[14px] ${s?.enabled && !missing ? "" : "bg-paper"}`} data-testid="eet-stav">
            {s?.enabled && !missing
              ? <p><strong className="text-ok">Evidence je zapnutá</strong> – {s.environment === "playground" ? "zkušební prostředí (playground, tržby se nepočítají)" : "ostré prostředí Finanční správy"}.</p>
              : <p><strong>Evidence je vypnutá.</strong> {missing && missing !== "EET není nastavené." ? missing : "Platby se do EET neposílají."}</p>}
            {s?.cert_der && (
              <p className="mt-1 text-muted">
                Certifikát: <span className="num">{s.eic}</span>, platí do {s.cert_not_after ? formatDate(s.cert_not_after.slice(0, 10)) : "?"}
                {expiresSoon && <strong className="text-warn"> – brzy skončí, vygenerujte v DIS+ nový</strong>}.
              </p>
            )}
          </div>

          {isOwner
            ? <EetSettingsForm initial={{
                enabled: s?.enabled ?? false, environment: s?.environment ?? "production", unitId: s?.unit_id ? String(s.unit_id) : "",
                registerId: s?.register_id ?? "iRemeslo", timeoutS: String((s?.timeout_ms ?? 5000) / 1000), hasCert: !!s?.cert_der,
              }} />
            : <p className="text-[14px] text-muted">Nastavení EET a certifikát mění majitel firmy.</p>}
          {s?.cert_der && <EetVerify />}

          <details className="card p-4 text-[14px]">
            <summary className="cursor-pointer font-semibold">Jak získat certifikát a označení evidenční jednotky</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>Přihlaste se na portál <strong>MOJE daně</strong> do Daňové informační schránky (<strong>DIS+</strong>).</li>
              <li>V části Evidence tržeb oznamte <strong>evidenční jednotku</strong> (provozovnu, nebo „podnikání mimo provozovnu“ – typicky řemeslník na zakázkách). DIS+ jí přidělí číslo – to vyplňte výše.</li>
              <li>Vygenerujte <strong>pokladní certifikát</strong> (zdarma), stáhněte soubor .p12 a zapamatujte si heslo. Nahrajte ho sem.</li>
              <li>Klikněte na <strong>Ověřit spojení</strong> – pošle se zkušební zpráva, která se nikam nezapočítá.</li>
              <li>Zapněte evidenci. Při výpadku internetu se tržba uloží a odešle dodatečně (zákon dává 48 hodin).</li>
            </ol>
            <p className="mt-2 text-muted">
              Soukromý klíč certifikátu ukládáme zašifrovaný a používá ho jen server při odeslání tržby. Účtenku zákazníkovi
              EET 2.0 tisknout nepožaduje. Nejmenší podnikatelé v 1. pásmu paušální daně si mohou zvolit režim bez evidence (EET OFF).
            </p>
          </details>
        </>
      )}
    </div>
  );
}
