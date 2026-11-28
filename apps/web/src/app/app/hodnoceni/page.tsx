import type { Metadata } from "next";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { CATEGORY_LABEL } from "@/lib/inquiries";
import { RatingLine, REVIEW_VERIFIED_NOTE } from "@/components/Stars";
import { ReplyForm } from "./ReplyForm";

export const metadata: Metadata = { title: "Hodnocení zákazníků" };

interface Data {
  rating: { avg: number | null; count: number };
  items: { id: string; rating: number; text: string | null; author: string; category: string | null; city: string | null; status: string; reply: string | null; created_at: string }[];
}

export default async function ReviewsPage() {
  const company = await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_reviews", { p_company: company.id });
  const d = (data ?? { rating: { avg: null, count: 0 }, items: [] }) as Data;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[26px] font-extrabold">Hodnocení zákazníků</h1>
        <p className="mt-1"><RatingLine avg={d.rating.avg} count={d.rating.count} /></p>
        <p className="mt-1 text-[14px] text-muted">
          Zákazník dostane výzvu k hodnocení e-mailem 14 dní po výběru vaší nabídky (nebo týden po zahájení prací). Hodnocení
          vidí další zákazníci u vašich nabídek. {REVIEW_VERIFIED_NOTE}
        </p>
      </div>
      {d.items.length === 0 ? (
        <div className="card p-6 text-center">
          <p className="font-semibold">Zatím žádné hodnocení.</p>
          <p className="mt-1 text-[14px] text-muted">Hodnocení přibývají z poptávek: pošlete nabídku přes iRemeslo.cz, a když vás zákazník vybere, po práci vás může ohodnotit.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {d.items.map((r) => (
            <li key={r.id} className="card p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p><span className="text-[18px] text-accent" aria-hidden="true">{"★".repeat(r.rating)}<span className="text-line">{"★".repeat(5 - r.rating)}</span></span> <strong>{r.rating} z 5</strong></p>
                <p className="text-[13px] text-muted">{r.author}{r.city ? `, ${r.city}` : ""} · {formatDate(r.created_at.slice(0, 10))}{r.category ? ` · ${CATEGORY_LABEL[r.category] ?? r.category}` : ""}</p>
              </div>
              {r.status === "hidden" && <p className="mt-1 text-[13px] font-semibold text-warn">Skryto provozovatelem (porušení pravidel) – zákazníci ho nevidí.</p>}
              {r.text ? <p className="mt-2 whitespace-pre-line text-[15px]">{r.text}</p> : <p className="mt-2 text-[14px] text-muted">Bez komentáře.</p>}
              <ReplyForm id={r.id} initial={r.reply} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
