import type { Metadata } from "next";
import Link from "next/link";
import { requireCompany } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { loadUnread } from "@/lib/job-messages";

export const metadata: Metadata = { title: "Moje zakázky" };

export interface WorkerJob {
  id: string; number: string; title: string; note: string | null; site_address: string | null; map_url: string | null;
  date_from: string | null; date_to: string | null; time_from: string | null; time_to: string | null;
}

/** Pracovník v terénu: jen přiřazené zakázky – termín, adresa a zprávy od vedoucího. Bez cen, zisku a kontaktu na zákazníka. */
export default async function WorkerJobsPage() {
  const company = await requireCompany();
  const supabase = await createClient();
  const [{ data }, unread] = await Promise.all([supabase.rpc("worker_jobs"), loadUnread(company.id)]);
  const jobs = (data ?? []) as WorkerJob[];

  return (
    <div className="space-y-4">
      <h1 className="font-display text-[26px] font-extrabold">Moje zakázky</h1>
      <div className="space-y-3">
        {jobs.length > 0 ? (
          jobs.map((j) => {
            const n = unread.get(j.id)?.unread ?? 0;
            return (
              <article key={j.id} className="card p-4" data-testid="moje-zakazka">
                <p className="num text-[13px] text-muted">{j.number}</p>
                <h2 className="font-display text-[18px] font-bold">{j.title}</h2>
                <p className="mt-1 text-[14px] text-muted">{formatDate(j.date_from)} – {formatDate(j.date_to)}</p>
                {j.site_address && (
                  <a className="mt-2 inline-block text-[15px] text-accent-ink" target="_blank" rel="noreferrer" href={`https://mapy.cz/zakladni?q=${encodeURIComponent(j.site_address)}`}>
                    {j.site_address}
                  </a>
                )}
                <div className="mt-3 border-t border-line pt-3">
                  <Link href={`/app/moje-zakazky/${j.id}`} className="btn-dark min-h-11 gap-2" data-testid="moje-zakazka-zpravy">
                    Zprávy a fotky
                    {n > 0 && <span className="rounded-full bg-accent px-2 py-0.5 text-[12px] font-bold text-ink" data-testid="neprectene">{n} {n === 1 ? "nová" : n < 5 ? "nové" : "nových"}</span>}
                  </Link>
                </div>
              </article>
            );
          })
        ) : (
          <p className="card px-4 py-10 text-center text-muted">Zatím vám nikdo nepřiřadil žádnou zakázku.</p>
        )}
      </div>
    </div>
  );
}
