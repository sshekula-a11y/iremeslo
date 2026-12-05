"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/data";
import { SVJ_COOKIE, requireSvj } from "@/lib/svj";
import { parseInput, fromHundredths } from "@/lib/money";
import { DEFECT_PRIORITY, DEFECT_STATUS, PERSON_ROLE, REPAIR_STATUS, REVISION_KIND, UNIT_KIND } from "@/lib/svj-labels";

export type SvjState = { ok?: boolean; error?: string; message?: string };

const t = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const opt = (f: FormData, k: string, max = 200) => t(f, k, max) || null;
const date = (f: FormData, k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(t(f, k, 10)) ? t(f, k, 10) : null);
const money = (f: FormData, k: string) => (t(f, k, 20) ? fromHundredths(Math.max(0, parseInput(t(f, k, 20)))) : null);
const has = <T extends object>(o: T, k: string): k is Extract<keyof T, string> => Object.prototype.hasOwnProperty.call(o, k);

/** Chyba z databáze → věta pro uživatele (texty z migrace jsou česky, technické hlášky schováme). */
function dbError(e: { message: string; code?: string } | null, fallback = "Uložení se nezdařilo. Zkuste to prosím znovu."): string {
  if (!e) return fallback;
  if (e.code === "23505") return "Takový záznam už existuje (např. stejné označení jednotky v domě).";
  if (/^[a-zěščřžýáíéúůťďňó]/i.test(e.message) && /[ěščřžýáíéúůťďň]/i.test(e.message) && !/violates|permission|relation/.test(e.message)) {
    return e.message.charAt(0).toUpperCase() + e.message.slice(1) + ".";
  }
  return fallback;
}

async function ctx() {
  const svj = await requireSvj();
  const supabase = await createClient();
  return { svj, supabase };
}

// ── Společenství ───────────────────────────────────────────────────────────
export async function switchSvj(form: FormData) {
  const svj = await requireSvj();
  const id = t(form, "svj", 40);
  if (svj.all.some((a) => a.id === id)) (await cookies()).set(SVJ_COOKIE, id, { path: "/", httpOnly: true, sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 * 365 });
  redirect("/dum");
}

export async function createSvj(_prev: SvjState, form: FormData): Promise<SvjState> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("svj_create", {
    p_name: t(form, "name"), p_ico: t(form, "ico", 12), p_building: t(form, "building", 120), p_street: t(form, "street"),
    p_city: t(form, "city", 100), p_zip: t(form, "zip", 6), p_role: t(form, "role", 10) === "spravce" ? "spravce" : "vybor",
  });
  if (error || !data) return { error: dbError(error, "Společenství se nepodařilo založit.") };
  (await cookies()).set(SVJ_COOKIE, String(data), { path: "/", httpOnly: true, sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 * 365 });
  redirect("/dum?vitejte=1");
}

export async function saveSvj(_prev: SvjState, form: FormData): Promise<SvjState> {
  const { svj, supabase } = await ctx();
  const ico = t(form, "ico", 12).replace(/\s/g, "");
  if (ico && !/^\d{8}$/.test(ico)) return { error: "IČO má 8 číslic." };
  const { error } = await supabase.from("svj").update({ name: t(form, "name"), ico: ico || null }).eq("id", svj.id);
  if (error) return { error: dbError(error) };
  revalidatePath("/dum", "layout");
  return { ok: true, message: "Uloženo." };
}

export async function saveBuilding(_prev: SvjState, form: FormData): Promise<SvjState> {
  const { svj, supabase } = await ctx();
  const zip = t(form, "zip", 6);
  if (zip && !/^\d{3} ?\d{2}$/.test(zip)) return { error: "PSČ zadejte jako 5 číslic." };
  const row = { name: t(form, "name", 120) || t(form, "street"), street: t(form, "street"), city: t(form, "city", 100), zip: zip || null };
  if (row.street.length < 2 || row.city.length < 2) return { error: "Vyplňte ulici s číslem domu a obec." };
  const id = t(form, "id", 40);
  const { error } = id
    ? await supabase.from("svj_buildings").update(row).eq("id", id).eq("svj_id", svj.id)
    : await supabase.from("svj_buildings").insert({ ...row, svj_id: svj.id });
  if (error) return { error: dbError(error) };
  revalidatePath("/dum", "layout");
  return { ok: true, message: id ? "Uloženo." : "Dům přidán." };
}

export async function newReportLink(form: FormData) {
  const { supabase } = await ctx();
  await supabase.rpc("svj_new_report_link", { p_building: t(form, "id", 40) });
  revalidatePath("/dum", "layout");
}

export async function toggleReport(form: FormData) {
  const { svj, supabase } = await ctx();
  await supabase.from("svj_buildings").update({ report_enabled: t(form, "on", 2) === "1" }).eq("id", t(form, "id", 40)).eq("svj_id", svj.id);
  revalidatePath("/dum", "layout");
}

// ── Jednotky a lidé ────────────────────────────────────────────────────────
function share(f: FormData): { num: number | null; den: number | null } | { error: string } {
  const raw = t(f, "share", 30).replace(/\s/g, "");
  if (!raw) return { num: null, den: null };
  const m = /^(\d{1,9})\/(\d{1,9})$/.exec(raw);
  if (!m) return { error: "Podíl zadejte jako zlomek, např. 6123/100000." };
  const num = Number(m[1]), den = Number(m[2]);
  if (num <= 0 || den <= 0 || num > den) return { error: "Podíl musí být kladný a nejvýš 1 (čitatel ≤ jmenovatel)." };
  return { num, den };
}

export async function saveUnit(_prev: SvjState, form: FormData): Promise<SvjState> {
  const { svj, supabase } = await ctx();
  const s = share(form);
  if ("error" in s) return { error: s.error };
  const kind = t(form, "kind", 10);
  const area = t(form, "area", 12).replace(",", ".");
  if (area && !(Number(area) > 0)) return { error: "Plochu zadejte v m², např. 68,5." };
  const row = {
    label: t(form, "label", 40), kind: has(UNIT_KIND, kind) ? kind : "byt", floor: opt(form, "floor", 20),
    area_m2: area ? Number(area) : null, share_num: s.num, share_den: s.den, note: opt(form, "note", 500),
  };
  if (!row.label) return { error: "Vyplňte označení jednotky, např. 1234/5 nebo Byt 12." };
  const id = t(form, "id", 40);
  const { error } = id
    ? await supabase.from("svj_units").update(row).eq("id", id).eq("svj_id", svj.id)
    : await supabase.from("svj_units").insert({ ...row, svj_id: svj.id, building_id: t(form, "building", 40) });
  if (error) return { error: dbError(error) };
  revalidatePath("/dum/jednotky");
  return { ok: true, message: id ? "Uloženo." : "Jednotka přidána." };
}

export async function deleteUnit(form: FormData) {
  const { svj, supabase } = await ctx();
  await supabase.from("svj_units").delete().eq("id", t(form, "id", 40)).eq("svj_id", svj.id);
  revalidatePath("/dum/jednotky");
}

export async function savePerson(_prev: SvjState, form: FormData): Promise<SvjState> {
  const { svj, supabase } = await ctx();
  const role = t(form, "role", 15);
  const email = t(form, "email", 254).toLowerCase();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Zkontrolujte e-mail." };
  const row = { name: t(form, "name", 120), role: has(PERSON_ROLE, role) ? role : "vlastnik", email: email || null, phone: opt(form, "phone", 30), note: opt(form, "note", 500) };
  if (row.name.length < 2) return { error: "Vyplňte jméno." };
  const id = t(form, "id", 40);
  const { error } = id
    ? await supabase.from("svj_people").update(row).eq("id", id).eq("svj_id", svj.id)
    : await supabase.from("svj_people").insert({ ...row, svj_id: svj.id, unit_id: t(form, "unit", 40) });
  if (error) return { error: dbError(error) };
  revalidatePath("/dum/jednotky");
  return { ok: true, message: id ? "Uloženo." : "Přidáno." };
}

export async function deletePerson(form: FormData) {
  const { svj, supabase } = await ctx();
  await supabase.from("svj_people").delete().eq("id", t(form, "id", 40)).eq("svj_id", svj.id);
  revalidatePath("/dum/jednotky");
}

// ── Závady ─────────────────────────────────────────────────────────────────
export async function createDefect(_prev: SvjState, form: FormData): Promise<SvjState> {
  const { svj, supabase } = await ctx();
  const prio = t(form, "priority", 10);
  const folder = t(form, "photos_folder", 40);
  const row = {
    svj_id: svj.id, building_id: t(form, "building", 40), unit_id: opt(form, "unit", 40), title: t(form, "title", 120),
    description: t(form, "description", 4000), location: opt(form, "location", 120), priority: has(DEFECT_PRIORITY, prio) ? prio : "bezna",
    reporter_name: opt(form, "reporter_name", 120), reporter_phone: opt(form, "reporter_phone", 30),
    photos_folder: /^[0-9a-f-]{36}$/.test(folder) ? folder : null,
  };
  if (row.title.length < 3) return { error: "Napište stručně, co je za závadu (aspoň 3 znaky)." };
  const { data, error } = await supabase.from("svj_defects").insert(row).select("id").single();
  if (error || !data) return { error: dbError(error) };
  await supabase.rpc("svj_notify_defect", { p_defect: data.id });
  redirect(`/dum/zavady/${data.id}`);
}

export async function setDefectStatus(form: FormData) {
  const { svj, supabase } = await ctx();
  const status = t(form, "status", 12), prio = t(form, "priority", 10), id = t(form, "id", 40);
  const patch: Record<string, string> = {};
  if (has(DEFECT_STATUS, status)) patch.status = status;
  if (has(DEFECT_PRIORITY, prio)) patch.priority = prio;
  if (Object.keys(patch).length) await supabase.from("svj_defects").update(patch).eq("id", id).eq("svj_id", svj.id);
  revalidatePath(`/dum/zavady/${id}`);
  revalidatePath("/dum/zavady");
}

export async function addDefectNote(_prev: SvjState, form: FormData): Promise<SvjState> {
  const { svj, supabase } = await ctx();
  const user = await requireUser();
  const text = t(form, "text", 2000), id = t(form, "id", 40);
  if (!text) return { error: "Napište poznámku." };
  const { error } = await supabase.from("svj_defect_events").insert({ svj_id: svj.id, defect_id: id, kind: "poznamka", text, user_id: user.id });
  if (error) return { error: dbError(error) };
  revalidatePath(`/dum/zavady/${id}`);
  return { ok: true };
}

export async function tellReporter(_prev: SvjState, form: FormData): Promise<SvjState> {
  const { supabase } = await ctx();
  const id = t(form, "id", 40);
  const { data, error } = await supabase.rpc("svj_tell_reporter", { p_defect: id, p_message: t(form, "message", 1500) });
  if (error) return { error: dbError(error, "E-mail se nepodařilo odeslat.") };
  if (!data) return { error: "Nahlašovatel nezadal e-mail." };
  revalidatePath(`/dum/zavady/${id}`);
  return { ok: true, message: "E-mail odeslán." };
}

export async function deleteDefect(form: FormData) {
  const { svj, supabase } = await ctx();
  await supabase.from("svj_defects").delete().eq("id", t(form, "id", 40)).eq("svj_id", svj.id);
  revalidatePath("/dum/zavady");
  redirect("/dum/zavady");
}

// ── Opravy ─────────────────────────────────────────────────────────────────
export async function createRepair(_prev: SvjState, form: FormData): Promise<SvjState> {
  const { svj, supabase } = await ctx();
  const user = await requireUser();
  const defect = opt(form, "defect", 40);
  let building = t(form, "building", 40);
  let title = t(form, "title", 120), description = t(form, "description", 4000);
  if (defect) {
    const { data: d } = await supabase.from("svj_defects").select("id, building_id, title, description, location").eq("id", defect).eq("svj_id", svj.id).single();
    if (!d) return { error: "Závada nenalezena." };
    building = d.building_id;
    title ||= `Oprava: ${d.title}`.slice(0, 120);
    description ||= [d.description, d.location ? `Místo: ${d.location}` : ""].filter(Boolean).join("\n");
  }
  if (title.length < 3) return { error: "Vyplňte název opravy." };
  const { data, error } = await supabase.from("svj_repairs").insert({ svj_id: svj.id, building_id: building, defect_id: defect, title, description }).select("id").single();
  if (error || !data) return { error: dbError(error) };
  if (defect) {
    await supabase.from("svj_defects").update({ status: "resi_se" }).eq("id", defect).eq("svj_id", svj.id).eq("status", "nova");
    await supabase.from("svj_defect_events").insert({ svj_id: svj.id, defect_id: defect, kind: "oprava", text: `Založena oprava: ${title}`, user_id: user.id });
  }
  redirect(`/dum/opravy/${data.id}`);
}

export async function saveRepair(_prev: SvjState, form: FormData): Promise<SvjState> {
  const { svj, supabase } = await ctx();
  const status = t(form, "status", 15), ico = t(form, "supplier_ico", 12).replace(/\s/g, ""), email = t(form, "supplier_email", 254).toLowerCase();
  if (ico && !/^\d{8}$/.test(ico)) return { error: "IČO dodavatele má 8 číslic." };
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Zkontrolujte e-mail dodavatele." };
  const row = {
    title: t(form, "title", 120), description: t(form, "description", 4000), status: has(REPAIR_STATUS, status) ? status : "pripravuje_se",
    supplier_name: opt(form, "supplier_name"), supplier_ico: ico || null, supplier_email: email || null, supplier_phone: opt(form, "supplier_phone", 30),
    price_estimate: money(form, "price_estimate"), price_final: money(form, "price_final"),
    ordered_on: date(form, "ordered_on"), planned_on: date(form, "planned_on"), handed_over_on: date(form, "handed_over_on"),
    invoice_number: opt(form, "invoice_number", 40), invoice_date: date(form, "invoice_date"), invoice_due: date(form, "invoice_due"),
    paid_on: date(form, "paid_on"), note: opt(form, "note", 2000),
  };
  if (row.title.length < 3) return { error: "Vyplňte název opravy." };
  // Doplnění stavu podle dat, ať se nemusí přepínat ručně.
  if (row.paid_on && row.status !== "zruseno") row.status = "zaplaceno";
  else if (row.handed_over_on && ["pripravuje_se", "poptavka", "objednano", "probiha"].includes(row.status)) row.status = "predano";
  const id = t(form, "id", 40);
  const { error } = await supabase.from("svj_repairs").update(row).eq("id", id).eq("svj_id", svj.id);
  if (error) return { error: dbError(error) };
  // Hotová oprava uzavře i závadu.
  if (["predano", "zaplaceno"].includes(row.status)) {
    const { data: r } = await supabase.from("svj_repairs").select("defect_id").eq("id", id).single();
    if (r?.defect_id) await supabase.from("svj_defects").update({ status: "vyreseno" }).eq("id", r.defect_id).in("status", ["nova", "resi_se"]);
  }
  revalidatePath(`/dum/opravy/${id}`);
  revalidatePath("/dum/opravy");
  return { ok: true, message: "Uloženo." };
}

export async function deleteRepair(form: FormData) {
  const { svj, supabase } = await ctx();
  await supabase.from("svj_repairs").delete().eq("id", t(form, "id", 40)).eq("svj_id", svj.id);
  revalidatePath("/dum/opravy");
  redirect("/dum/opravy");
}

export async function acceptOffer(_prev: SvjState, form: FormData): Promise<SvjState> {
  const { supabase } = await ctx();
  const id = t(form, "repair", 40);
  const { error } = await supabase.rpc("svj_repair_accept_offer", { p_repair: id, p_offer: t(form, "offer", 40) });
  if (error) return { error: dbError(error, "Nabídku se nepodařilo přijmout.") };
  revalidatePath(`/dum/opravy/${id}`);
  return { ok: true, message: "Dodavatel vybrán – firmě jsme poslali e-mail s vaším kontaktem." };
}

// ── Revize ─────────────────────────────────────────────────────────────────
export async function saveRevision(_prev: SvjState, form: FormData): Promise<SvjState> {
  const { svj, supabase } = await ctx();
  const kind = t(form, "kind", 12);
  const months = Number(t(form, "interval_months", 4));
  if (!Number.isInteger(months) || months < 1 || months > 240) return { error: "Interval zadejte v měsících (1–240)." };
  const email = t(form, "supplier_email", 254).toLowerCase();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Zkontrolujte e-mail revizního technika." };
  const k = has(REVISION_KIND, kind) ? kind : "jine";
  const row = {
    kind: k, title: t(form, "title", 120) || REVISION_KIND[k].label, interval_months: months,
    last_on: date(form, "last_on"), next_on: date(form, "next_on"),
    supplier_name: opt(form, "supplier_name"), supplier_email: email || null, supplier_phone: opt(form, "supplier_phone", 30), note: opt(form, "note", 2000),
  };
  if (!row.last_on && !row.next_on) return { error: "Zadejte datum poslední revize, nebo příští termín." };
  const id = t(form, "id", 40);
  const { error } = id
    ? await supabase.from("svj_revisions").update(row).eq("id", id).eq("svj_id", svj.id)
    : await supabase.from("svj_revisions").insert({ ...row, next_on: row.next_on ?? row.last_on, svj_id: svj.id, building_id: t(form, "building", 40) });
  if (error) return { error: dbError(error) };
  revalidatePath("/dum/revize");
  return { ok: true, message: id ? "Uloženo." : "Revize přidána – upozorníme vás 30 a 7 dní předem." };
}

export async function revisionDone(_prev: SvjState, form: FormData): Promise<SvjState> {
  const { svj, supabase } = await ctx();
  const d = date(form, "done_on");
  if (!d) return { error: "Zadejte datum provedení." };
  const { error } = await supabase.from("svj_revisions").update({ last_on: d }).eq("id", t(form, "id", 40)).eq("svj_id", svj.id);
  if (error) return { error: dbError(error) };
  revalidatePath("/dum/revize");
  return { ok: true, message: "Zapsáno, příští termín je spočítaný." };
}

export async function deleteRevision(form: FormData) {
  const { svj, supabase } = await ctx();
  await supabase.from("svj_revisions").delete().eq("id", t(form, "id", 40)).eq("svj_id", svj.id);
  revalidatePath("/dum/revize");
}

// ── Přílohy ────────────────────────────────────────────────────────────────
export async function addFile(input: { path: string; name: string; size: number; repair?: string; revision?: string }): Promise<SvjState> {
  const { svj, supabase } = await ctx();
  if (!input.path.startsWith(svj.id + "/")) return { error: "Neplatná příloha." };
  const { error } = await supabase.from("svj_files").insert({
    svj_id: svj.id, path: input.path, name: input.name.slice(0, 200) || "příloha", size: Math.max(1, Math.round(input.size)),
    repair_id: input.repair ?? null, revision_id: input.revision ?? null,
  });
  if (error) {
    await supabase.storage.from("svj-files").remove([input.path]);
    return { error: dbError(error) };
  }
  revalidatePath(input.repair ? `/dum/opravy/${input.repair}` : "/dum/revize");
  return { ok: true };
}

export async function deleteFile(form: FormData) {
  const { svj, supabase } = await ctx();
  const { data } = await supabase.from("svj_files").delete().eq("id", t(form, "id", 40)).eq("svj_id", svj.id).select("path, repair_id").single();
  if (data) {
    await supabase.storage.from("svj-files").remove([data.path]);
    revalidatePath(data.repair_id ? `/dum/opravy/${data.repair_id}` : "/dum/revize");
  }
}
