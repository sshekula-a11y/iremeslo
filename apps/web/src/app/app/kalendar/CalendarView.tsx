"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { STATUS_COLORS, STATUS_DOTS } from "@/components/StatusBadge";
import { JOB_STATUSES, type JobStatus } from "@/lib/labels";
import { MONTHS, WEEKDAYS, addDays, coversDay, dayLabel, monthGrid, monthKey, shiftMonth, weekday } from "@/lib/calendar";
import { EVENT_KINDS, EVENT_KIND_KEYS, eventName, type EventKind } from "@/lib/calendar-events";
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
  /** poslední den vícedenního termínu, prázdné = jeden den */
  dayTo: string;
  kind: EventKind;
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
const PLACEHOLDER: Record<EventKind, string> = {
  schuzka: "např. Novák – cenová nabídka",
  prohlidka: "např. koupelna, Lipová 12",
  realizace: "např. obklady v koupelně",
  jine: "např. dovoz materiálu",
};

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
  const eventsOn = (day: string) => events.filter((e) => coversDay(e.day, e.dayTo || null, day));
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
  const newEvent = () => setEditing({ day: selected, dayTo: "", kind: "schuzka", title: "", timeFrom: "", timeTo: "", note: "", jobId: "" });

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
                          <span key={c.key} data-kind={c.kind} data-type={c.kind === "event" ? c.e.kind : undefined} className={`size-1.5 rounded-full ${c.kind === "event" ? EVENT_KINDS[c.e.kind].dot : STATUS_DOTS[c.j.status]}`} />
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
                            <span title={`${EVENT_KINDS[c.e.kind].label}${c.e.title ? ": " + c.e.title : ""}`}
                              className={`block truncate rounded-md border-l-[3px] bg-white px-1.5 py-0.5 text-[12px] font-semibold ring-1 ring-line ${EVENT_KINDS[c.e.kind].border}`}>
                              {c.e.timeFrom && c.e.day === day && <span className={`num mr-1 ${EVENT_KINDS[c.e.kind].text}`}>{time(c.e.timeFrom)}</span>}{eventName(c.e)}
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
        <div className="space-y-1">
          <ul className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Termíny">
            <li className="font-semibold text-ink">Termíny:</li>
            {EVENT_KIND_KEYS.map((k) => (
              <li key={k} className="flex items-center gap-1.5"><span className={`size-2.5 rounded-full ${EVENT_KINDS[k].dot}`} />{EVENT_KINDS[k].label}</li>
            ))}
          </ul>
          <ul className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Zakázky">
            <li className="font-semibold text-ink">Zakázky:</li>
            {(["inquiry", "quote_sent", "approved", "in_progress", "done"] as const).map((s) => (
              <li key={s} className="flex items-center gap-1.5"><span className={`size-2.5 rounded-full ${STATUS_DOTS[s]}`} />{JOB_STATUSES[s]}</li>
            ))}
          </ul>
        </div>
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
              <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${EVENT_KINDS[e.kind].dot}`} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {timeRange(e) && <span className={`num mr-1.5 ${EVENT_KINDS[e.kind].text}`}>{timeRange(e)}</span>}{eventName(e)}
                </p>
                {(e.title || e.dayTo) && (
                  <p className="text-[13px] font-semibold">
                    {e.title && <span className={EVENT_KINDS[e.kind].text}>{EVENT_KINDS[e.kind].label}</span>}
                    {e.title && e.dayTo && <span className="text-muted"> · </span>}
                    {e.dayTo && <span className="num text-muted">{short(e.day)}&nbsp;–&nbsp;{short(e.dayTo)}</span>}
                  </p>
                )}
                {e.note && <p className="whitespace-pre-line text-[13px] text-muted">{e.note}</p>}
                {e.jobId && e.jobTitle && <Link href={`/app/zakazky/${e.jobId}`} className="text-[13px] font-semibold text-accent-ink hover:underline">Zakázka: {e.jobTitle}</Link>}
              </div>
              <button type="button" className="shrink-0 text-[14px] font-semibold text-muted hover:text-ink hover:underline"
                onClick={() => setEditing({ id: e.id, day: e.day, dayTo: e.dayTo, kind: e.kind, title: e.title, timeFrom: e.timeFrom, timeTo: e.timeTo, note: e.note, jobId: e.jobId })}
                aria-label={`Upravit termín ${eventName(e)}`}>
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
  // „Do dne“: hned u realizace a u vícedenního termínu, jinak po klepnutí na „+ Na víc dní“
  const [multiOpen, setMulti] = useState(!!initial.dayTo);
  const multi = multiOpen || v.kind === "realizace";
  const set = (k: keyof EventInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await saveEvent(multi ? v : { ...v, dayTo: "" });
      if (!r.ok) { setError(r.error); return; }
      // Termín přesunutý do jiného měsíce: otevřeme ten měsíc s vybraným dnem.
      if (v.day.slice(0, 7) !== initial.day.slice(0, 7)) router.push(`/app/kalendar?m=${v.day.slice(0, 7)}&den=${v.day}`);
      else router.refresh();
      onDone(v.day);
    });
  };
  const remove = () => {
    if (!v.id || !confirm(`Smazat termín „${eventName(v)}“?`)) return;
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
      <fieldset>
        <legend className="label">Druh termínu</legend>
        <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Druh termínu">
          {EVENT_KIND_KEYS.map((k) => (
            <label key={k} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-white px-3 text-[14px] font-semibold ring-1 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-ink ${v.kind === k ? "ring-2 ring-ink" : "ring-line"}`}>
              <input type="radio" name="ev-kind" value={k} className="sr-only" checked={v.kind === k} onChange={() => setV({ ...v, kind: k })} />
              <span className={`size-3 shrink-0 rounded-full ${EVENT_KINDS[k].dot}`} aria-hidden="true" />{EVENT_KINDS[k].label}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label className="label" htmlFor="ev-title">Název (nepovinné)</label>
        <input id="ev-title" className="field" value={v.title} onChange={set("title")} maxLength={200} placeholder={PLACEHOLDER[v.kind]} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2">
          <label className="label" htmlFor="ev-day">{multi ? "Od dne" : "Den"}</label>
          <input id="ev-day" type="date" className="field" value={v.day} onChange={set("day")} required />
        </div>
        {multi ? (
          <div className="col-span-2">
            <label className="label" htmlFor="ev-day-to">Do dne</label>
            <input id="ev-day-to" type="date" className="field" min={v.day} value={v.dayTo} onChange={set("dayTo")} />
          </div>
        ) : (
          <button type="button" className="col-span-2 justify-self-start text-[14px] font-semibold text-accent-ink hover:underline" onClick={() => setMulti(true)}>
            + Na víc dní
          </button>
        )}
        <div>
          <label className="label" htmlFor="ev-from">Čas od</label>
          <input id="ev-from" type="time" className="field px-2" value={v.timeFrom} onChange={set("timeFrom")} />
        </div>
        <div>
          <label className="label" htmlFor="ev-to">Čas do</label>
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
