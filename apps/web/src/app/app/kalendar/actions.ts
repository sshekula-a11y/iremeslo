"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { isEventKind, type EventKind } from "@/lib/calendar-events";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface EventInput {
  id?: string;
  day: string;
  /** poslední den vícedenního termínu (prázdné = jen jeden den) */
  dayTo: string;
  kind: EventKind;
  title: string;
  timeFrom: string;
  timeTo: string;
  note: string;
  jobId: string;
}

type Result = { ok: true } | { ok: false; error: string };

const dbError = (message: string, fallback: string) =>
  message.includes("row-level security") || message.includes("jen pro čtení") ? "Účet je v režimu jen pro čtení." : fallback;

function revalidate() {
  revalidatePath("/app/kalendar");
  revalidatePath("/app");
}

/** Nový nebo upravený termín v kalendáři. */
export async function saveEvent(input: EventInput): Promise<Result> {
  const company = await requireStaff();
  const title = input.title.trim();
  const note = input.note.trim();
  if (!DAY_RE.test(input.day)) return { ok: false, error: "Vyberte den." };
  if (!isEventKind(input.kind)) return { ok: false, error: "Vyberte druh termínu." };
  const dayTo = input.dayTo && input.dayTo !== input.day ? input.dayTo : null;
  if (dayTo && !DAY_RE.test(dayTo)) return { ok: false, error: "Neplatné datum „do“." };
  if (dayTo && dayTo < input.day) return { ok: false, error: "Konec nemůže být dřív než začátek." };
  if (dayTo && (Date.parse(dayTo) - Date.parse(input.day)) / 86400000 > 366) return { ok: false, error: "Termín může trvat nejvýš rok." };
  if (title.length > 200) return { ok: false, error: "Název je moc dlouhý (nejvýš 200 znaků)." };
  if (note.length > 2000) return { ok: false, error: "Poznámka je moc dlouhá (nejvýš 2000 znaků)." };
  const timeFrom = input.timeFrom || null;
  const timeTo = input.timeTo || null;
  if ((timeFrom && !TIME_RE.test(timeFrom)) || (timeTo && !TIME_RE.test(timeTo))) return { ok: false, error: "Čas zadejte jako 9:00." };
  if (timeTo && !timeFrom) return { ok: false, error: "Doplňte i čas začátku." };
  if (timeFrom && timeTo && timeTo < timeFrom) return { ok: false, error: "Konec nemůže být dřív než začátek." };
  const jobId = input.jobId || null;
  if (jobId && !UUID_RE.test(jobId)) return { ok: false, error: "Neplatná zakázka." };

  const row = { day: input.day, day_to: dayTo, kind: input.kind, title: title || null, note: note || null, time_from: timeFrom, time_to: timeTo, job_id: jobId };
  const supabase = await createClient();
  if (input.id) {
    if (!UUID_RE.test(input.id)) return { ok: false, error: "Neplatný termín." };
    const { data, error } = await supabase.from("calendar_events").update(row).eq("company_id", company.id).eq("id", input.id).select("id");
    if (error) return { ok: false, error: dbError(error.message, "Termín se nepodařilo uložit.") };
    if (!data?.length) return { ok: false, error: "Termín už neexistuje." };
  } else {
    const { error } = await supabase.from("calendar_events").insert({ ...row, company_id: company.id });
    if (error) return { ok: false, error: dbError(error.message, "Termín se nepodařilo uložit.") };
  }
  revalidate();
  return { ok: true };
}

export async function deleteEvent(id: string): Promise<Result> {
  const company = await requireStaff();
  if (!UUID_RE.test(id)) return { ok: false, error: "Neplatný termín." };
  const supabase = await createClient();
  const { error } = await supabase.from("calendar_events").delete().eq("company_id", company.id).eq("id", id);
  if (error) return { ok: false, error: dbError(error.message, "Termín se nepodařilo smazat.") };
  revalidate();
  return { ok: true };
}

/** Zakázce bez termínu nastaví den zahájení (jen když ho ještě nemá – nic jiného se nemění). */
export async function scheduleJob(jobId: string, day: string): Promise<Result> {
  const company = await requireStaff();
  if (!UUID_RE.test(jobId)) return { ok: false, error: "Vyberte zakázku." };
  if (!DAY_RE.test(day)) return { ok: false, error: "Vyberte den." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("jobs").update({ date_from: day })
    .eq("company_id", company.id).eq("id", jobId).is("date_from", null).select("id");
  if (error) return { ok: false, error: dbError(error.message, "Termín zakázky se nepodařilo uložit.") };
  if (!data?.length) return { ok: false, error: "Zakázka už termín má – změňte ho v zakázce." };
  revalidate();
  revalidatePath("/app/zakazky");
  revalidatePath(`/app/zakazky/${jobId}`);
  return { ok: true };
}
