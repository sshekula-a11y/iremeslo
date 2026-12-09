import "server-only";
import { createClient } from "@/lib/supabase/server";

export type ChatPhotoKind = "photo_before" | "photo_after" | "photo_doc";
export interface ChatMessage {
  id: string;
  kind: "text" | "work" | "photo";
  body: string | null;
  createdAt: string;
  mine: boolean;
  author: string;
  photo: { url: string; kind: ChatPhotoKind } | null;
}

/**
 * Vlákno zpráv u zakázky (správce ↔ pracovník). Načtením se vlákno označí jako přečtené.
 * Fotky se podepisují s právy přihlášeného (pracovník jen své zakázky) a odkaz platí hodinu.
 */
export async function loadThread(jobId: string): Promise<ChatMessage[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("job_thread", { p_job: jobId });
  if (error) return null;
  const rows = (data ?? []) as { id: string; kind: ChatMessage["kind"]; body: string | null; created_at: string; mine: boolean; author: string;
    photo: { path: string; kind: ChatPhotoKind } | null }[];
  const paths = rows.flatMap((r) => (r.photo ? [r.photo.path] : []));
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await supabase.storage.from("files").createSignedUrls(paths, 60 * 60);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  return rows.map((r) => ({
    id: r.id, kind: r.kind, body: r.body, createdAt: r.created_at, mine: r.mine, author: r.author,
    photo: r.photo && urls.get(r.photo.path) ? { url: urls.get(r.photo.path)!, kind: r.photo.kind } : null,
  }));
}

export interface ThreadInfo { jobId: string; unread: number; lastAt: string }

/** Nepřečtené zprávy přihlášeného po zakázkách. */
export async function loadUnread(companyId: string): Promise<Map<string, ThreadInfo>> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("job_unread", { p_company: companyId });
  const out = new Map<string, ThreadInfo>();
  for (const r of (data ?? []) as { job_id: string; unread: number; last_at: string }[]) {
    out.set(r.job_id, { jobId: r.job_id, unread: Number(r.unread) || 0, lastAt: r.last_at });
  }
  return out;
}

export function unreadTotal(m: Map<string, ThreadInfo>): number {
  let n = 0;
  for (const t of m.values()) n += t.unread;
  return n;
}
