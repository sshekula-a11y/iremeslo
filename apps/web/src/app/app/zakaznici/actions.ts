"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isValidIco, isValidIban, normalizeIban, parseCzAccount } from "@iremeslo/core";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  kind: z.enum(["person", "company"]),
  first: z.string().trim().max(100),
  last: z.string().trim().max(100),
  name: z.string().trim().max(200),
  ico: z.string().trim().refine((v) => v === "" || isValidIco(v)),
  dic: z.string().trim().toUpperCase().max(14),
  phone: z.string().trim().max(40),
  email: z.union([z.literal(""), z.string().trim().email()]),
  account: z.string().max(60),
  street: z.string().trim().max(200),
  city: z.string().trim().max(100),
  zip: z.string().trim().max(10),
  consent: z.boolean(),
});

export type ClientState = { ok?: boolean; error?: string; message?: string };

/** Číslo účtu: český účet [předčíslí-]číslo/kód banky (kontrola modulo 11) nebo IBAN. Vrací uložitelný tvar, nebo chybu. */
async function normalizeClientAccount(raw: string): Promise<{ value: string | null } | { error: string }> {
  const s = raw.replace(/\s/g, "");
  if (!s) return { value: null };
  if (/^[A-Za-z]{2}\d/.test(s)) {
    const iban = normalizeIban(s);
    return isValidIban(iban) ? { value: iban } : { error: "IBAN zákazníka není platný." };
  }
  try {
    const a = parseCzAccount(s);
    return { value: `${a.prefix ? `${a.prefix}-` : ""}${a.number}/${a.bankCode}` };
  } catch (e) {
    return { error: `Číslo účtu: ${e instanceof Error ? e.message : "neplatné"}.` };
  }
}

/**
 * Nový zákazník z formuláře na /app/zakaznici. Soukromá osoba: jméno + příjmení (uloží se jako „Jméno Příjmení“), adresa.
 * Firma: povinné IČO (název, DIČ a sídlo doplní ARES). Obojí: telefon, e-mail, číslo účtu.
 * Chyby vrací jako text – formulář zůstane vyplněný.
 */
export async function addClient(_: ClientState, form: FormData): Promise<ClientState> {
  const company = await requireStaff();
  const str = (k: string) => String(form.get(k) ?? "");
  const parsed = schema.safeParse({
    kind: form.get("kind") ?? "person",
    first: str("first_name"), last: str("last_name"), name: str("name"),
    ico: str("ico"), dic: str("dic"), phone: str("phone"), email: str("email"), account: str("bank_account"),
    street: str("street"), city: str("city"), zip: str("zip"),
    consent: form.get("consent") === "on",
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { error: field === "ico" ? "IČO nemá správný tvar – zkontrolujte, prosím, všech 8 číslic."
      : field === "email" ? "E-mail nemá správný tvar."
      : "Zkontrolujte, prosím, vyplněné údaje." };
  }
  const v = parsed.data;
  const isCompany = v.kind === "company";
  if (isCompany && !v.ico) return { error: "U firmy vyplňte IČO – název a sídlo podle něj načteme z ARES." };
  if (isCompany && !v.name) return { error: "Vyplňte název firmy (načte se z ARES podle IČO)." };
  if (!isCompany && (!v.first || !v.last)) return { error: "Vyplňte jméno i příjmení zákazníka." };
  const name = isCompany ? v.name : `${v.first} ${v.last}`.slice(0, 200);
  const acc = await normalizeClientAccount(v.account);
  if ("error" in acc) return { error: acc.error };

  const supabase = await createClient();
  const { error } = await supabase.from("clients").insert({
    company_id: company.id,
    kind: v.kind,
    name,
    ico: isCompany && v.ico ? v.ico.padStart(8, "0") : null,
    dic: isCompany && v.dic ? v.dic : null,
    phone: v.phone || null,
    email: v.email || null,
    bank_account: acc.value,
    street: v.street || null,
    city: v.city || null,
    zip: v.zip || null,
    marketing_consent: v.consent,
    marketing_consent_at: v.consent ? new Date().toISOString() : null,
  });
  if (error) return { error: "Zákazníka se nepodařilo uložit. Zkuste to prosím znovu." };
  revalidatePath("/app/zakaznici");
  return { ok: true, message: `Uloženo: ${name}` };
}

// ---------------------------------------------------------------------------
// Import a export zákazníků (soubory čte a skládá prohlížeč – lib/contacts-io.ts)
// ---------------------------------------------------------------------------

export interface ImportRow {
  kind: "person" | "company"; name: string; ico: string; dic: string; phone: string; email: string;
  street: string; city: string; zip: string; contact_person: string; note: string; bank_account?: string;
}
export type ImportResult = { ok: true; inserted: number; duplicates: number; fixed: number } | { ok: false; error: string };

const MAX_IMPORT = 2000;
const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "").slice(-9);
const lower = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/** Uloží zákazníky ze souboru. Duplicity (stejné IČO, e-mail, telefon, nebo jméno + obec) přeskočí. */
export async function importClients(rows: ImportRow[]): Promise<ImportResult> {
  const company = await requireStaff();
  if (!Array.isArray(rows) || rows.length === 0) return { ok: false, error: "Soubor neobsahuje žádné kontakty." };
  if (rows.length > MAX_IMPORT) return { ok: false, error: `Najednou jde nahrát nejvýš ${MAX_IMPORT} kontaktů.` };
  const supabase = await createClient();
  const { data: existing, error: e1 } = await supabase.from("clients").select("name, ico, email, phone, city").eq("company_id", company.id);
  if (e1) return { ok: false, error: "Zákazníky se nepodařilo načíst." };

  const seen = new Set<string>();
  const keys = (r: { name: string; ico: string | null; email: string | null; phone: string | null; city: string | null }) => [
    r.ico ? `i:${r.ico}` : "", r.email ? `e:${lower(r.email)}` : "", digits(r.phone).length >= 9 ? `p:${digits(r.phone)}` : "",
    `n:${lower(r.name)}|${lower(r.city)}`,
  ].filter(Boolean);
  for (const c of existing ?? []) for (const k of keys(c)) seen.add(k);

  const email = z.string().email();
  let duplicates = 0, fixed = 0;
  const insert: Record<string, unknown>[] = [];
  for (const raw of rows) {
    const s = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
    const name = s(raw.name, 200);
    if (!name) continue;
    let ico = s(raw.ico, 12).replace(/\D/g, "");
    if (ico && !isValidIco(ico)) { ico = ""; fixed++; }
    if (ico) ico = ico.padStart(8, "0");
    let mail = s(raw.email, 254).toLowerCase();
    if (mail && !email.safeParse(mail).success) { mail = ""; fixed++; }
    const row = {
      kind: raw.kind === "company" ? "company" : "person",
      name, ico: ico || null, dic: s(raw.dic, 14).toUpperCase() || null, phone: s(raw.phone, 40) || null, email: mail || null,
      street: s(raw.street, 200) || null, city: s(raw.city, 100) || null, zip: s(raw.zip, 10) || null,
      contact_person: s(raw.contact_person, 200) || null, note: s(raw.note, 1000) || null,
      bank_account: null as string | null,
    };
    if (raw.bank_account) {
      const acc = await normalizeClientAccount(s(raw.bank_account, 60));
      if ("error" in acc) fixed++; else row.bank_account = acc.value;
    }
    const k = keys(row);
    if (k.some((x) => seen.has(x))) { duplicates++; continue; }
    for (const x of k) seen.add(x);
    insert.push({ ...row, company_id: company.id, marketing_consent: false });
  }
  for (let i = 0; i < insert.length; i += 500) {
    const { error } = await supabase.from("clients").insert(insert.slice(i, i + 500));
    if (error) return { ok: false, error: i ? `Uloženo ${i} kontaktů, zbytek se nepodařilo uložit.` : "Kontakty se nepodařilo uložit." };
  }
  revalidatePath("/app/zakaznici");
  return { ok: true, inserted: insert.length, duplicates, fixed };
}

/** Všichni zákazníci firmy pro export do vCard / Excelu. */
export async function exportClients(): Promise<ImportRow[]> {
  const company = await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase.from("clients")
    .select("kind, name, ico, dic, phone, email, street, city, zip, contact_person, note, bank_account")
    .eq("company_id", company.id).order("name");
  return (data ?? []).map((c) => ({
    kind: c.kind as ImportRow["kind"], name: c.name, ico: c.ico ?? "", dic: c.dic ?? "", phone: c.phone ?? "", email: c.email ?? "",
    street: c.street ?? "", city: c.city ?? "", zip: c.zip ?? "", contact_person: c.contact_person ?? "", note: c.note ?? "", bank_account: c.bank_account ?? "",
  }));
}
