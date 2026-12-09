import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCompany } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { JobChat } from "@/components/JobChat";
import { JobPhotos } from "@/components/JobPhotos";
import { loadJobPhotos } from "@/lib/job-photos";
import { loadThread } from "@/lib/job-messages";
import type { WorkerJob } from "../page";

export const metadata: Metadata = { title: "Zakázka – zprávy a fotky" };

/** Pracovník: jedna přiřazená zakázka – termín, adresa, zprávy s vedoucím a fotky. */
export default async function WorkerJobPage({ params }: PageProps<"/app/moje-zakazky/[id]">) {
  const { id } = await params;
  const company = await requireCompany();
  const supabase = await createClient();
  const { data } = await supabase.rpc("worker_jobs");
  const job = ((data ?? []) as WorkerJob[]).find((j) => j.id === id);
  if (!job) notFound();
  const [messages, photoMap] = await Promise.all([loadThread(id), loadJobPhotos(company.id, [id])]);
  const photos = photoMap.get(id) ?? [];
  const time = [job.time_from?.slice(0, 5), job.time_to?.slice(0, 5)].filter(Boolean).join("–");

  return (
    <div className="space-y-4">
      <div>
        <Link href="/app/moje-zakazky" className="inline-flex min-h-11 items-center text-[14px] text-muted hover:text-ink">← Moje zakázky</Link>
        <p className="num text-[13px] text-muted">{job.number}</p>
        <h1 className="font-display text-[24px] font-extrabold leading-tight">{job.title}</h1>
        <p className="mt-1 text-[14px] text-muted">{formatDate(job.date_from)} – {formatDate(job.date_to)}{time ? ` · ${time}` : ""}</p>
        {job.site_address && (
          <a className="mt-1 inline-block text-[15px] text-accent-ink" target="_blank" rel="noreferrer" href={`https://mapy.cz/zakladni?q=${encodeURIComponent(job.site_address)}`}>
            {job.site_address}
          </a>
        )}
        {job.note && <p className="mt-2 whitespace-pre-line rounded-xl bg-paper px-3 py-2 text-[14px]">{job.note}</p>}
      </div>

      <section className="card p-4" aria-labelledby="zpravy-nadpis">
        <h2 id="zpravy-nadpis" className="mb-3 text-[15px] font-semibold">Zprávy s vedoucím</h2>
        <JobChat companyId={company.id} jobId={id} messages={messages ?? []}
          placeholder="Zatím žádné zprávy. Napište vedoucímu, pošlete fotku před prací, po ní nebo dokumentaci a na konci dne popis práce." />
      </section>

      <section className="card p-4" aria-labelledby="fotky-nadpis">
        <h2 id="fotky-nadpis" className="mb-3 text-[15px] font-semibold">Všechny fotky ze zakázky ({photos.length})</h2>
        <JobPhotos companyId={company.id} jobId={id} photos={photos} canDelete={false} />
      </section>
    </div>
  );
}
