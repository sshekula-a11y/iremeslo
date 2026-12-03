"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { STATUS_COLORS, STATUS_DOTS } from "@/components/StatusBadge";
import { JOB_STATUSES, type JobStatus } from "@/lib/labels";
import { MONTHS, WEEKDAYS, addDays, coversDay, dayLabel, monthGrid, monthKey, shiftMonth, weekday } from "@/lib/calendar";
import { deleteEvent, saveEvent, scheduleJob, type EventInput } from "./actions";

export interface CalendarJob {
  id: string;
  title: string;
  status: JobStatus;
  dateFrom: string;
  dateTo: string | null;
  client: string | null;
  people: string[];
}

export interface CalendarEvent {
  id: string;
  day: string;
  timeFrom: string;
  timeTo: string;
  title: string;
  note: string;
  jobId: string;
  jobTitle: string | null;
}

export interface JobOption { id: string; label: string }

const MAX_IN_CELL = 3;
const MAX_DOTS = 4;
const EVENT_DOT = "bg-[#c2255c]";
const QUICK_TITLES = ["Obhlídka", "Schůzka se zákazníkem", "Předání díla", "Dovoz materiálu"];

/** "09:30" → "9:30" */
const time = (t: string) => t.replace(/^0(\d)/, "$1");
const timeRange = (e: CalendarEvent) => (e.timeFrom ? (e.timeTo ? `${time(e.timeFrom)}–${time(e.timeTo)}` : time(e.timeFrom)) : "");
const short = (iso: string) => `${Number(iso.slice(8, 10))}. ${Number(iso.slice(5, 7))}.`;

export function CalendarView(props: {
  year: number; month: number; today: string; initialDay: string;
  jobs: CalendarJob[]; events: CalendarEvent[];
  undated: number; undatedJobs: JobOption[]; jobOptions: JobOption[];
}) {
  const { year, month, today, jobs, events, undated, undatedJobs, jobOptions } = props;
  const { first, last, days } = monthGrid(year, month);
  const [selected, setSelected] = useState(props.initialDay);
  const [editing, setEditing] = useState<EventInput | null>(null);
  const panelRef = useRef<HTMLElement>(null);

  const jobsOn = (day: string) => jobs.filter((j) => coversDay(j.dateFrom, j.dateTo, day));
  const eventsOn = (day: string) => events.filter((e) => e.day === day);
  const thisMonth = monthKey(year, month) === today.slice(0, 7);

  // Na telefonu je detail dne pod mřížkou – posuneme ho do zorného pole (jen nejnutnější kus).
  const showPanel = () => {
    if (window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    }
  };
  const pick = (day: string) => {
    setSelected(day);
    setEditing(null);
    showPanel();
  };
  const newEvent = () => setEditing({ day: selected, title: "", timeFrom: "", timeTo: "", note: "", jobId: "" });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[26px] font-extrabold">
          Kalendář <span className="font-bold text-muted">· {MONTHS[month - 1]} {year}</span>
        </h1>
        <nav className="flex items-center gap-2" aria-label="Měsíc">
          <Link className="btn-ghost px-3" href={`?m=${shiftMonth(year, month, -1)}`} aria-label="Předchozí měsíc">←</Link>
          {!thisMonth && <Link className="btn-ghost" href="?">Dnes</Link>}
          <Link className="btn-ghost px-3" href={`?m=${shiftMonth(year, month, 1)}`} aria-label="Další měsíc">→</Link>
          <button type="button" className="btn-primary" onClick={() => { newEvent(); showPanel(); }}>+ Termín</button>
        </nav>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        {/* Celý měsíc – na telefonu s tečkami, na větší obrazovce s názvy */}
        <div className="card overflow-hidden p-0">
          <div className="grid grid-cols-7 border-b border-line bg-paper text-center text-[12px] font-semibold text-muted md:text-left">
            {WEEKDAYS.map((w) => <div key={w} className="px-1 py-1.5 md:px-2">{w}</div>)}
          </div>
          <div className="grid grid-cols-7" role="group" aria-label={`Dny – ${MONTHS[month - 1]} ${year}`}>
            {days.map((day) => {
              const dayJobs = jobsOn(day);
              const dayEvents = eventsOn(day);
              const count = dayJobs.length + dayEvents.length;
              const outside = day < first || day > last;
              const weekend = weekday(day) >= 5;
              const isSelected = day === selected;
              const chips = [
                ...dayEvents.map((e) => ({ key: e.id, kind: "event" as const, e })),
                ...dayJobs.map((j) => ({ key: j.id, kind: "job" as const, j })),
              ];
              return (
                <div key={day} data-day={day}
                  className={`relative min-h-16 border-b border-r border-line p-1 md:min-h-28 md:p-1.5 [&:nth-child(7n)]:border-r-0 ${isSelected ? "bg-accent-soft" : outside ? "bg-paper/70" : weekend ? "bg-paper/40" : ""}`}>
                  <button type="button" onClick={() => pick(day)} aria-pressed={isSelected}
                    aria-label={`${dayLabel(day)}${day === today ? " (dnes)" : ""}${count ? ` – ${count} ${count === 1 ? "položka" : count < 5 ? "položky" : "položek"}` : ""}`}
                    className="absolute inset-0 z-0 cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-ink" />
                  <div className="pointer-events-none relative flex flex-col items-center md:items-start">
                    <span className={`num inline-flex size-7 items-center justify-center rounded-full text-[13px] md:size-6 ${day === today ? "bg-accent font-bold text-ink" : isSelected ? "font-bold text-ink ring-2 ring-accent-ink" : outside ? "text-muted/60" : "text-muted"}`}>
                      {Number(day.slice(8, 10))}
                    </span>
                    {/* telefon: barevné tečky */}
                    {count > 0 && (
                      <span className="mt-1 flex flex-wrap justify-center gap-0.5 md:hidden" aria-hidden="true">
                        {chips.slice(0, MAX_DOTS).map((c) => (
                          <span key={c.key} data-kind={c.kind} className={`size-1.5 rounded-full ${c.kind === "event" ? EVENT_DOT : STATUS_DOTS[c.j.status]}`} />
                        ))}
                        {count > MAX_DOTS && <span className="text-[9px] font-bold leading-[6px] text-muted">+</span>}
                      </span>
                    )}
                    {/* počítač: názvy */}
                    <ul className="mt-1 hidden w-full space-y-1 md:block">
                      {chips.slice(0, MAX_IN_CELL).map((c) => (
                        <li key={c.key}>
                          {c.kind === "job" ? (
                            <Link href={`/app/zakazky/${c.j.id}`} title={`${c.j.title}${c.j.people.length ? " · " + c.j.people.join(", ") : ""}`}
                              className={`pointer-events-auto relative z-10 block truncate rounded-md px-1.5 py-0.5 text-[12px] font-semibold ${STATUS_COLORS[c.j.status]}`}>
                              {c.j.title}
                            </Link>
                          ) : (
                            <span title={c.e.title} className="block truncate rounded-md bg-white px-1.5 py-0.5 text-[12px] font-semibold ring-1 ring-line">
                              {c.e.timeFrom && <span className="num mr-1 text-accent-ink">{time(c.e.timeFrom)}</span>}{c.e.title}
                            </span>
                          )}
                        </li>
                      ))}
                      {count > MAX_IN_CELL && <li className="px-1.5 text-[12px] text-muted">+ {count - MAX_IN_CELL} další</li>}
                    </ul>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <DayPanel
          ref={panelRef}
          day={selected} today={today}
          jobs={jobsOn(selected)} events={eventsOn(selected)}
          editing={editing} setEditing={setEditing} newEvent={newEvent}
          jobOptions={jobOptions} undatedJobs={undatedJobs}
          onMoved={(day) => { if (day >= days[0]! && day <= days[days.length - 1]!) setSelected(day); }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-muted">
        <ul className="flex flex-wrap gap-x-3 gap-y-1">
          <li className="flex items-center gap-1.5"><span className={`size-2.5 rounded-full ${EVENT_DOT}`} />Termín</li>
          {(["inquiry", "quote_sent", "approved", "in_progress", "done"] as const).map((s) => (
            <li key={s} className="flex items-center gap-1.5"><span className={`size-2.5 rounded-full ${STATUS_DOTS[s]}`} />{JOB_STATUSES[s]}</li>
          ))}
        </ul>
        {undated > 0 && (
          <Link className="inline-flex min-h-11 items-center text-accent-ink underline sm:min-h-0" href="/app/zakazky">Bez termínu: {undated} {undated === 1 ? "zakázka" : undated < 5 ? "zakázky" : "zakázek"}</Link>
        )}
      </div>
    </div>
  );
}

function DayPanel({ ref, day, today, jobs, events, editing, setEditing, newEvent, jobOptions, undatedJobs, onMoved }: {
  ref: React.Ref<HTMLElement>;
  day: string; today: string; jobs: CalendarJob[]; events: CalendarEvent[];
  editing: EventInput | null; setEditing: (e: EventInput | null) => void; newEvent: () => void;
  jobOptions: JobOption[]; undatedJobs: JobOption[]; onMoved: (day: string) => void;
}) {
  const label = day === today ? `Dnes, ${dayLabel(day)}` : day === addDays(today, 1) ? `Zítra, ${dayLabel(day)}` : dayLabel(day);
  const empty = jobs.length === 0 && events.length === 0;
  return (
    <section ref={ref} className="card scroll-mt-20 p-0 lg:sticky lg:top-4" aria-labelledby="vybrany-den" data-testid="den">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 id="vybrany-den" className="font-display text-[18px] font-extrabold first-letter:uppercase">{label}</h2>
        {!editing && <button type="button" className="btn-dark min-h-10 shrink-0 px-3" onClick={newEvent}>+ Termín</button>}
      </div>

      {editing && (
        <EventForm key={editing.id ?? `new-${editing.day}`} initial={editing} jobOptions={jobOptions}
          onDone={(saved) => { setEditing(null); if (saved) onMoved(saved); }} />
      )}

      {empty && !editing ? (
        <p className="px-4 py-6 text-center text-[14px] text-muted">Na tento den nemáte nic naplánováno.</p>
      ) : (
        <ul className="divide-y divide-line">
          {events.map((e) => (
            <li key={e.id} className="flex items-start gap-3 px-4 py-3">
              <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${EVENT_DOT}`} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {timeRange(e) && <span className="num mr-1.5 text-accent-ink">{timeRange(e)}</span>}{e.title}
                </p>
                {e.note && <p className="whitespace-pre-line text-[13px] text-muted">{e.note}</p>}
                {e.jobId && e.jobTitle && <Link href={`/app/zakazky/${e.jobId}`} className="text-[13px] font-semibold text-accent-ink hover:underline">Zakázka: {e.jobTitle}</Link>}
              </div>
              <button type="button" className="shrink-0 text-[14px] font-semibold text-muted hover:text-ink hover:underline"
                onClick={() => setEditing({ id: e.id, day: e.day, title: e.title, timeFrom: e.timeFrom, timeTo: e.timeTo, note: e.note, jobId: e.jobId })}
                aria-label={`Upravit termín ${e.title}`}>
                Upravit
              </button>
            </li>
          ))}
          {jobs.map((j) => <JobLine key={j.id} job={j} />)}
        </ul>
      )}

      <div className="space-y-3 border-t border-line px-4 py-3">
        <Link href={`/app/zakazky/nova?od=${day}`} className="inline-flex min-h-11 items-center text-[14px] font-semibold text-accent-ink hover:underline sm:min-h-0">
          + Nová zakázka od tohoto dne
        </Link>
        <ScheduleJob key={day} day={day} jobs={undatedJobs} />
      </div>
    </section>
  );
}

function EventForm({ initial, jobOptions, onDone }: { initial: EventInput; jobOptions: JobOption[]; onDone: (savedDay: string | null) => void }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof EventInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await saveEvent(v);
      if (!r.ok) { setError(r.error); return; }
      // Termín přesunutý do jiného měsíce: otevřeme ten měsíc s vybraným dnem.
      if (v.day.slice(0, 7) !== initial.day.slice(0, 7)) router.push(`/app/kalendar?m=${v.day.slice(0, 7)}&den=${v.day}`);
      else router.refresh();
      onDone(v.day);
    });
  };
  const remove = () => {
    if (!v.id || !confirm(`Smazat termín „${v.title}“?`)) return;
    setError(null);
    start(async () => {
      const r = await deleteEvent(v.id!);
      if (!r.ok) { setError(r.error); return; }
      router.refresh();
      onDone(null);
    });
  };

  return (
    <form onSubmit={submit} className="space-y-3 border-b border-line bg-paper/60 px-4 py-3" aria-label={v.id ? "Upravit termín" : "Nový termín"}>
      <div>
        <label className="label" htmlFor="ev-title">Co se děje</label>
        <input id="ev-title" className="field" value={v.title} onChange={set("title")} maxLength={200} required autoFocus placeholder="např. Obhlídka u zákazníka" />
        {!v.id && !v.title && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {QUICK_TITLES.map((t) => (
              <button key={t} type="button" onClick={() => setV({ ...v, title: t })}
                className="min-h-8 rounded-full bg-white px-2.5 text-[13px] font-semibold ring-1 ring-line hover:ring-ink">{t}</button>
            ))}
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2">
          <label className="label" htmlFor="ev-day">Den</label>
          <input id="ev-day" type="date" className="field" value={v.day} onChange={set("day")} required />
        </div>
        <div>
          <label className="label" htmlFor="ev-from">Od</label>
          <input id="ev-from" type="time" className="field px-2" value={v.timeFrom} onChange={set("timeFrom")} />
        </div>
        <div>
          <label className="label" htmlFor="ev-to">Do</label>
          <input id="ev-to" type="time" className="field px-2" value={v.timeTo} onChange={set("timeTo")} />
        </div>
      </div>
      {jobOptions.length > 0 && (
        <div>
          <label className="label" htmlFor="ev-job">Zakázka (nepovinné)</label>
          <select id="ev-job" className="field" value={v.jobId} onChange={set("jobId")}>
            <option value="">— bez zakázky —</option>
            {v.jobId && !jobOptions.some((j) => j.id === v.jobId) && <option value={v.jobId}>(současná zakázka)</option>}
            {jobOptions.map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}
          </select>
        </div>
      )}
      <div>
        <label className="label" htmlFor="ev-note">Poznámka (nepovinné)</label>
        <textarea id="ev-note" className="field min-h-16" value={v.note} onChange={set("note")} maxLength={2000} rows={2} placeholder="adresa, telefon, co vzít s sebou…" />
      </div>
      {error && <p role="alert" className="rounded-lg bg-warn-soft px-3 py-2 text-[14px] text-warn">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className="btn-primary" disabled={pending}>{pending ? "Ukládám…" : "Uložit termín"}</button>
        <button type="button" className="btn-ghost" disabled={pending} onClick={() => onDone(null)}>Zrušit</button>
        {v.id && <button type="button" className="ml-auto text-[14px] font-semibold text-warn hover:underline" disabled={pending} onClick={remove}>Smazat</button>}
      </div>
    </form>
  );
}

/** Zakázka bez termínu → začne v tento den. */
function ScheduleJob({ day, jobs }: { day: string; jobs: JobOption[] }) {
  const router = useRouter();
  const [jobId, setJobId] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  if (jobs.length === 0 && !msg) return null;
  const run = () => {
    setMsg(null);
    start(async () => {
      const r = await scheduleJob(jobId, day);
      if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
      setMsg({ ok: true, text: `Zakázka začíná ${short(day)}` });
      setJobId("");
      router.refresh();
    });
  };
  return (
    <div>
      {jobs.length > 0 && <label className="label" htmlFor="naplanovat">Naplánovat zakázku bez termínu</label>}
      {jobs.length > 0 && <div className="flex gap-2">
        <select id="naplanovat" className="field min-w-0 flex-1" value={jobId} onChange={(e) => setJobId(e.target.value)}>
          <option value="">Vyberte zakázku…</option>
          {jobs.map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}
        </select>
        <button type="button" className="btn-ghost shrink-0" disabled={!jobId || pending} onClick={run}>{pending ? "…" : "Na tento den"}</button>
      </div>}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-1 text-[13px] font-medium ${msg.ok ? "text-ok" : "text-warn"}`}>{msg.text}</p>}
    </div>
  );
}

function JobLine({ job }: { job: CalendarJob }) {
  const range = job.dateTo && job.dateTo !== job.dateFrom ? `${short(job.dateFrom)} – ${short(job.dateTo)}` : null;
  return (
    <li>
      <Link href={`/app/zakazky/${job.id}`} className="flex items-start gap-3 px-4 py-3 hover:bg-paper active:bg-paper">
        <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${STATUS_DOTS[job.status]}`} aria-hidden="true" />
        <div className="min-w-0">
          <p className="truncate font-semibold">{job.title}</p>
          <p className="text-[13px] text-muted">
            {[JOB_STATUSES[job.status], job.client, job.people.join(", ") || null, range].filter(Boolean).join(" · ")}
          </p>
        </div>
      </Link>
    </li>
  );
}
