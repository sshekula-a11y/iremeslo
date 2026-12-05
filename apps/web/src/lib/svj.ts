import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/data";

export const SVJ_COOKIE = "dum";

export interface ActiveSvj { id: string; name: string; ico: string | null; role: "spravce" | "vybor"; all: { id: string; name: string }[] }
export interface Building { id: string; name: string; street: string; city: string; zip: string | null; report_token: string; report_enabled: boolean }

/** Společenství, ve kterém uživatel pracuje (víc SVJ = výběr v menu, pamatuje se v cookie). Bez SVJ → založení. */
export async function requireSvj(): Promise<ActiveSvj> {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("svj_members").select("role, svj(id, name, ico)").eq("user_id", user.id);
  if (error) throw new Error(error.message);
  const rows = (data ?? []).filter((r) => r.svj) as unknown as { role: ActiveSvj["role"]; svj: { id: string; name: string; ico: string | null } }[];
  if (rows.length === 0) redirect("/dum/novy");
  const wanted = (await cookies()).get(SVJ_COOKIE)?.value;
  const row = rows.find((r) => r.svj.id === wanted) ?? rows[0]!;
  return {
    id: row.svj.id, name: row.svj.name, ico: row.svj.ico, role: row.role,
    all: rows.map((r) => ({ id: r.svj.id, name: r.svj.name })).sort((a, b) => a.name.localeCompare(b.name, "cs")),
  };
}

export async function svjBuildings(svjId: string): Promise<Building[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("svj_buildings").select("id, name, street, city, zip, report_token, report_enabled").eq("svj_id", svjId).order("created_at");
  return (data ?? []) as Building[];
}
