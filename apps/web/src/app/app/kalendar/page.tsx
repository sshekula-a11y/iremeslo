import type { Metadata } from "next";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { monthGrid, monthKey, parseMonth, todayInPrague } from "@/lib/calendar";
import type { JobStatus } from "@/lib/labels";
import { isEventKind } from "@/lib/calendar-events";
import { CalendarView, type CalendarEvent, type CalendarJob, type JobOption } from "./CalendarView";

export const metadata: Metadata = { title: "Kalendář" };

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export default async function CalendarPage({ searchParams }: PageProps<"/app/kalendar">) {
  const company = await requireStaff();
  const sp = await searchParams;
  const today = todayInPrague();
  const den = typeof sp.den === "string" && DAY_RE.test(sp.den) ? sp.den : null;
  // ?den=2026-12-10 bez ?m= otevře rovnou měsíc toho dne
  const { year, month } = parseMonth(typeof sp.m === "string" ? sp.m : den?.slice(0, 7), today);
  const { first, last, days } = monthGrid(year, month);
  const start = days[0]!;
  const end = days[days.length - 1]!;

  const supabase = await createClient();
  const [{ data }, { data: undatedRows, count: undated }, { data: events }, { data: openJobs }] = await Promise.all([
    supabase
      .from("jobs")
      .select("id, title, status, date_from, date_to, clients(name), job_labor(employees(name))")
      .eq("company_id", company.id)
      .neq("status", "rejected")
      .not("date_from", "is", null)
      .lte("date_from", end)
      // Zakázka zasahuje do zobrazeného období: končí až po začátku, nebo nemá konec a začíná v něm.
      .or(`date_to.gte.${start},and(date_to.is.null,date_from.gte.${start})`)
      .order("date_from"),
    supabase
      .from("jobs")
      .select("id, title, clients(name)", { count: "exact" })
      .eq("company_id", company.id)
      .is("date_from", null)
      .not("status", "in", "(rejected,paid,invoiced,done)")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("calendar_events")
      .select("id, day, day_to, kind, time_from, time_to, title, note, job_id, jobs(title)")
      .eq("company_id", company.id)
      .lte("day", end)
      // termín zasahuje do zobrazeného období (vícedenní realizace může začít dřív)
      .or(`day_to.gte.${start},and(day_to.is.null,day.gte.${start})`)
      .order("day")
      .order("time_from", { nullsFirst: true }),
    supabase
      .from("jobs")
      .select("id, title, clients(name)")
      .eq("company_id", company.id)
      .neq("status", "rejected")
      .order("updated_at", { ascending: false })
      .limit(150),
  ]);

  type Row = {
    id: string; title: string; status: string; date_from: string; date_to: string | null;
    clients: { name: string } | null; job_labor: { employees: { name: string } | null }[];
  };
  const jobs: CalendarJob[] = ((data ?? []) as unknown as Row[]).map((j) => ({
    id: j.id,
    title: j.title,
    status: j.status as JobStatus,
    dateFrom: j.date_from,
    dateTo: j.date_to,
    client: j.clients?.name ?? null,
    people: [...new Set(j.job_labor.map((l) => l.employees?.name).filter((n): n is string => !!n))],
  }));

  type EventRow = { id: string; day: string; day_to: string | null; kind: string; time_from: string | null; time_to: string | null; title: string | null; note: string | null; job_id: string | null; jobs: { title: string } | null };
  const hm = (t: string | null) => (t ? t.slice(0, 5) : "");
  const calendarEvents: CalendarEvent[] = ((events ?? []) as unknown as EventRow[]).map((e) => ({
    id: e.id, day: e.day, dayTo: e.day_to ?? "", kind: isEventKind(e.kind) ? e.kind : "jine", timeFrom: hm(e.time_from), timeTo: hm(e.time_to), title: e.title ?? "", note: e.note ?? "",
    jobId: e.job_id ?? "", jobTitle: e.jobs?.title ?? null,
  }));

  type OptRow = { id: string; title: string; clients: { name: string } | null };
  const option = (j: OptRow): JobOption => ({ id: j.id, label: j.clients?.name ? `${j.title} · ${j.clients.name}` : j.title });

  // Vybraný den: z odkazu (?den=), jinak dnešek v aktuálním měsíci, jinak první den měsíce.
  const initialDay = den && den >= first && den <= last ? den : monthKey(year, month) === today.slice(0, 7) ? today : first;

  return (
    <CalendarView
      key={`${monthKey(year, month)}-${initialDay}`}
      year={year} month={month} today={today} initialDay={initialDay}
      jobs={jobs} events={calendarEvents}
      undated={undated ?? 0} undatedJobs={((undatedRows ?? []) as unknown as OptRow[]).map(option)}
      jobOptions={((openJobs ?? []) as unknown as OptRow[]).map(option)}
    />
  );
}
