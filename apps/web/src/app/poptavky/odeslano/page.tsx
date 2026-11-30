import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { DataLayerEvent } from "@/components/DataLayerEvent";
import { SentEmail } from "./SentEmail";

export const metadata: Metadata = { title: "Poptávka vytvořena", robots: { index: false, follow: false } };

export default function InquirySentPage() {
  return (
    <main>
      <SiteHeader current="poptavky" />
      <DataLayerEvent name="generate_lead" />
      <div className="mx-auto max-w-lg px-5 py-10 sm:py-14">
        <section className="card overflow-hidden text-center">
          <div className="bg-ok-soft px-6 py-8">
            <span className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-ok text-[32px] text-white" aria-hidden="true">✓</span>
            <h1 className="font-display text-[30px] font-extrabold leading-tight sm:text-[36px]">Vaše poptávka byla vytvořena</h1>
            <p className="mt-3 text-[17px] font-semibold text-ink">Zveřejní se hned po potvrzení e-mailu.</p>
          </div>
          <div className="space-y-4 p-6">
            <div className="rounded-2xl bg-accent-soft p-4">
              <p className="text-[16px]"><span aria-hidden="true">✉ </span>Poslali jsme vám na e-mail odkaz k potvrzení:</p>
              <SentEmail />
              <p className="mt-2 text-[15px] text-muted">Otevřete e-mail a klikněte na <strong className="text-ink">Potvrdit a zveřejnit poptávku</strong>. Hned potom ji uvidí řemeslníci z vašeho oboru a kraje.</p>
            </div>
            <p className="text-[14px] text-muted">E-mail nevidíte? Podívejte se i do složky Spam nebo Hromadné. Odkaz platí 3 dny.</p>
            <div className="border-t border-line pt-4">
              <p className="text-[14px] text-muted">Vaše poptávka se v seznamu objeví až po potvrzení e-mailu.</p>
              <Link href="/poptavky" className="btn-ghost mt-2">Prohlédnout ostatní poptávky</Link>
            </div>
          </div>
        </section>
      </div>
      <SiteFooter />
    </main>
  );
}
