import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { requireSvj, svjBuildings } from "@/lib/svj";
import { SITE_URL } from "@/lib/site";
import { PrintButton } from "./PrintButton";

export const metadata: Metadata = { title: "Plakát pro hlášení závad" };

export default async function Poster({ params }: { params: Promise<{ id: string }> }) {
  const svj = await requireSvj();
  const { id } = await params;
  const b = (await svjBuildings(svj.id)).find((x) => x.id === id);
  if (!b) notFound();
  const url = `${SITE_URL}/zavada/${b.report_token}`;
  const svg = await QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
        <PrintButton />
        <p className="text-[14px] text-muted">Vytiskněte na A4 a vyvěste ve vchodu nebo na nástěnce.</p>
      </div>
      <article className="mx-auto max-w-[180mm] rounded-2xl border border-line bg-white p-10 text-center print:border-0 print:p-0" data-testid="plakat">
        <p className="text-[18px] font-semibold text-muted">{svj.name}</p>
        <h1 className="mt-4 font-display text-[44px] font-extrabold leading-tight">Vidíte závadu v domě?</h1>
        <p className="mt-3 text-[22px]">Nahlaste ji výboru i s fotkou – stačí naskenovat QR kód telefonem.</p>
        <div className="mx-auto mt-8 w-[90mm] [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="mt-6 break-all text-[15px] text-muted">{url}</p>
        <p className="mt-6 text-[18px]">Kape voda, nesvítí světlo na chodbě, nejde výtah, rozbité dveře…<br />Bez registrace, zabere to minutu.</p>
        <p className="mt-8 text-[16px] font-semibold">{b.street}, {b.city}</p>
        <p className="mt-2 text-[13px] text-muted">Při havárii (voda, plyn, elektřina) volejte také pohotovost.</p>
      </article>
    </div>
  );
}
