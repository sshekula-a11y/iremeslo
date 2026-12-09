import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { loadUnread } from "@/lib/job-messages";

export const metadata: Metadata = { title: "Zprávy od pracovníků" };

/** Přehled vláken u zakázek: nejnovější nahoře, nepřečtené zvýrazněné. */
export default async function MessagesPage() {
  const company = await requireStaff();
  const unread = await loadUnread(company.id);
  const threads = [...unread.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  const supabase = await createClient();
  const { data } = threads.length
    ? await supabase.from("jobs").select("id, number, title").eq("company_id", company.id).in("id", threads.map((t) => t.jobId))
    : { data: [] };
  const jobs = new Map(((data ?? []) as { id: string; number: string; title: string }[]).map((j) => [j.id, j]));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="font-display text-[24px] font-extrabold">Zprávy od pracovníků</h1>
        <p className="text-[14px] text-muted">Zprávy, fotky a popisy práce k zakázkám. Psát můžete u každé zakázky v části „Zprávy s pracovníky“.</p>
      </div>
      {threads.length === 0 ? (
        <p className="card px-4 py-10 text-center text-muted">Zatím žádné zprávy. Otevřete zakázku s přiřazeným pracovníkem a napište mu.</p>
      ) : (
        <ul className="card divide-y divide-line" data-testid="vlakna">
          {threads.map((t) => {
            const j = jobs.get(t.jobId);
            if (!j) return null;
            return (
              <li key={t.jobId}>
                <Link href={`/app/zakazky/${t.jobId}#zpravy`} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-paper">
                  <span className="min-w-0 flex-1">
                    <span className="num block text-[12px] text-muted">{j.number}</span>
                    <span className={`block truncate ${t.unread ? "font-bold" : ""}`}>{j.title}</span>
                  </span>
                  <span className="shrink-0 text-[13px] text-muted">
                    {new Date(t.lastAt).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Prague" })}
                  </span>
                  {t.unread > 0 && <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[12px] font-bold text-ink">{t.unread}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
