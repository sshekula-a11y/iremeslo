import "server-only";
import { createClient } from "@/lib/supabase/server";

export interface JobPhoto { id: string; jobId: string; kind: "photo_before" | "photo_after" | "photo_doc"; url: string; path: string; createdAt: string }

/**
 * Fotky zakázek (tabulka attachments + soukromé úložiště files/<firma>/jobs/<zakázka>/…).
 * Odkazy se podepisují s právy přihlášeného (pracovník vidí jen fotky svých zakázek) a platí hodinu.
 */
export async function loadJobPhotos(companyId: string, jobIds: string[]): Promise<Map<string, JobPhoto[]>> {
  const out = new Map<string, JobPhoto[]>();
  if (jobIds.length === 0) return out;
  const supabase = await createClient();
  const { data } = await supabase.from("attachments").select("id, job_id, kind, path, created_at")
    .eq("company_id", companyId).in("job_id", jobIds).in("kind", ["photo_before", "photo_after", "photo_doc"]).order("created_at").limit(500);
  const rows = (data ?? []) as { id: string; job_id: string; kind: JobPhoto["kind"]; path: string; created_at: string }[];
  if (rows.length === 0) return out;
  const { data: signed } = await supabase.storage.from("files").createSignedUrls(rows.map((r) => r.path), 60 * 60);
  const urls = new Map((signed ?? []).filter((x) => x.path && x.signedUrl).map((x) => [x.path!, x.signedUrl]));
  for (const r of rows) {
    const url = urls.get(r.path);
    if (!url) continue;
    const list = out.get(r.job_id) ?? [];
    list.push({ id: r.id, jobId: r.job_id, kind: r.kind, url, path: r.path, createdAt: r.created_at });
    out.set(r.job_id, list);
  }
  return out;
}
