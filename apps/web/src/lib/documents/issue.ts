import "server-only";
import { createClient } from "@/lib/supabase/server";
import { todayInPrague } from "@/lib/calendar";
import type { ActiveCompany } from "@/lib/data";
import { DEFAULT_SERIES, manualNumberError, previewNextNumber, type DocumentType } from "@iremeslo/core";

export type CreateResult = { ok: true; id: string } | { ok: false; error: string };

export async function currentUser() {
  const supabase = await createClient();
  return (await supabase.auth.getClaims()).data?.claims?.sub ?? null;
}

/**
 * Založí koncept a hned ho vystaví funkcí issue_document (číslo z řady, data, zámek).
 * Když vystavení selže, koncept se smaže, ať v seznamu nestraší.
 */
export async function insertAndIssue(
  company: ActiveCompany,
  row: Record<string, unknown>,
  afterInsert?: (id: string) => Promise<string | null>,
  /** ruční číslo dokladu; prázdné = další číslo z řady */
  number = "",
  /** datum vystavení (YYYY-MM-DD); prázdné = dnes. Kontrolu rozsahu dělá volající. */
  issueDate = "",
): Promise<CreateResult> {
  const manual = number.trim();
  if (manual) {
    const bad = manualNumberError(manual);
    if (bad) return { ok: false, error: bad };
  }
  const supabase = await createClient();
  const { data: doc, error } = await supabase
    .from("documents")
    .insert({ company_id: company.id, created_by: await currentUser(), ...row })
    .select("id")
    .single();
  if (error || !doc) return { ok: false, error: "Doklad se nepodařilo uložit." };

  const fail = async (text: string): Promise<CreateResult> => {
    await supabase.from("documents").delete().eq("company_id", company.id).eq("id", doc.id);
    return { ok: false, error: text };
  };
  if (afterInsert) {
    const err = await afterInsert(doc.id);
    if (err) return fail(err);
  }
  const { error: issueError } = await supabase.rpc("issue_document", {
    p_document: doc.id, p_issue_date: issueDate || todayInPrague(), ...(manual ? { p_number: manual } : {}),
  });
  if (issueError) {
    if (issueError.message.includes("už má jiný doklad")) return fail(`Číslo ${manual} už má jiná faktura. Zadejte jiné, nebo pole nechte prázdné.`);
    if (issueError.message.includes("potvrďte svůj e-mail")) {
      return fail("Fakturu vystavíte po potvrzení e-mailu. Klikněte na odkaz, který jsme vám poslali (nahoře můžete poslat nový).");
    }
    return fail("Doklad se nepodařilo vystavit: " + issueError.message);
  }
  return { ok: true, id: doc.id };
}


/** Číslo, které by dostal příští doklad z řady (jen náhled, nic nepřiděluje). */
export async function nextNumberPreview(companyId: string, type: DocumentType, issueDate: string): Promise<string> {
  const year = Number(issueDate.slice(0, 4));
  const supabase = await createClient();
  const [{ data: series }, { data: custom }] = await Promise.all([
    supabase.from("number_series").select("format, next_seq").eq("company_id", companyId).eq("doc_type", type).eq("year", year).maybeSingle(),
    supabase.from("series_formats").select("format").eq("company_id", companyId).eq("doc_type", type).maybeSingle(),
  ]);
  return previewNextNumber(series?.format ?? custom?.format ?? DEFAULT_SERIES[type], year, series?.next_seq ?? 1);
}

/**
 * Kontrola ručního čísla ještě před uložením čehokoli (tvar + jestli ho už nemá jiný doklad).
 * Databáze při vystavení hlídá totéž; tady jde o srozumitelnou chybu dřív, než vznikne koncept nebo zakázka.
 */
export async function manualNumberProblem(companyId: string, type: DocumentType, number: unknown): Promise<string | null> {
  if (typeof number !== "string" || number.length > 60) return "Neplatné číslo faktury.";
  const manual = number.trim();
  if (!manual) return null;
  const bad = manualNumberError(manual);
  if (bad) return bad;
  const supabase = await createClient();
  const { count } = await supabase.from("documents").select("id", { count: "exact", head: true })
    .eq("company_id", companyId).eq("type", type).eq("number", manual);
  return count ? `Číslo ${manual} už má jiná faktura. Zadejte jiné, nebo pole nechte prázdné.` : null;
}

/**
 * Datum vystavení, které smí zadat neplátce DPH (zapomenutá faktura): kdykoli v letošním roce (1. 1.–31. 12.).
 * Plátce DPH ho zadat nemůže – daňový doklad nese skutečný den vystavení (lhůtu hlídá DUZP).
 * Vrací chybu, nebo null.
 */
export function issueDateProblem(issueDate: string, vatPayer: boolean, today = todayInPrague()): string | null {
  if (!issueDate || issueDate === today) return null;
  if (vatPayer) return "Plátce DPH vystavuje fakturu s dnešním datem – zadejte jen datum zdanitelného plnění.";
  const d = new Date(issueDate + "T12:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(issueDate) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== issueDate) return "Neplatné datum vystavení.";
  if (issueDate.slice(0, 4) !== today.slice(0, 4)) return `Datum vystavení musí být v letošním roce (1. 1. – 31. 12. ${today.slice(0, 4)}).`;
  return null;
}
