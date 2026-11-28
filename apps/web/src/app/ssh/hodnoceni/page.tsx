import type { Metadata } from "next";
import Link from "next/link";
import { adminDate, requireAdmin } from "@/lib/admin";
import { ActionForm } from "../ActionForm";
import { setReviewStatus } from "../actions";

export const metadata: Metadata = { title: "Hodnocení" };

interface Row { id: string; company_id: string; firm: string; rating: number; text: string | null; author: string; city: string | null; status: string; reply: string | null; created_at: string }

export default async function AdminReviews() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_reviews");
  if (error) throw new Error("Hodnocení se nepodařilo načíst.");
  const list = (data ?? []) as Row[];
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[26px] font-extrabold">Hodnocení</h1>
        <p className="mt-1 text-[14px] text-muted">Ověřená hodnocení od zákazníků s vybranou nabídkou. Skrývejte jen porušení pravidel (urážky, osobní údaje, reklama) – ne nepříznivá hodnocení.</p>
      </div>
      {list.length === 0 ? <p className="card p-5 text-[15px] text-muted">Zatím žádná hodnocení.</p> : (
        <ul className="space-y-3">
          {list.map((r) => (
            <li key={r.id} className={`card p-4 ${r.status === "hidden" ? "opacity-70" : ""}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p><strong>{"★".repeat(r.rating)}</strong> {r.rating}/5 · <Link className="text-accent-ink hover:underline" href={`/ssh/firmy/${r.company_id}`}>{r.firm}</Link></p>
                <p className="text-[13px] text-muted">{r.author}{r.city ? `, ${r.city}` : ""} · {adminDate(r.created_at, true)}{r.status === "hidden" ? " · SKRYTO" : ""}</p>
              </div>
              {r.text && <p className="mt-2 whitespace-pre-line text-[15px]">{r.text}</p>}
              {r.reply && <p className="mt-2 border-l-2 border-line pl-2 text-[14px] text-muted">Odpověď firmy: {r.reply}</p>}
              <ActionForm action={setReviewStatus} submit={r.status === "hidden" ? "Znovu zveřejnit" : "Skrýt"} tone={r.status === "hidden" ? "ghost" : "danger"} className="mt-3">
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="status" value={r.status === "hidden" ? "published" : "hidden"} />
                <label className="label" htmlFor={`reason-${r.id}`}>Důvod</label>
                <input id={`reason-${r.id}`} name="reason" className="field" required minLength={3} maxLength={300} />
              </ActionForm>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
