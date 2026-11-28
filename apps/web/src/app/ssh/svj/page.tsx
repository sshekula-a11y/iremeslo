import type { Metadata } from "next";
import { adminDate, requireAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: "Zájemci o SVJ" };

interface Row { id: number; email: string; name: string | null; role: string; units: number | null; city: string | null; note: string | null; created_at: string }

const ROLE: Record<string, string> = { vybor: "Výbor SVJ", spravce: "Správce domů", vlastnik: "Vlastník bytu", jine: "Jiné" };

/** Zájemci o připravované iRemeslo SVJ (přihláška na /svj). Údaje se samy mažou po 12 měsících. */
export default async function AdminSvj() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_svj_waitlist");
  if (error) throw new Error("Zájemce se nepodařilo načíst.");
  const list = (data ?? []) as Row[];
  const byRole = Object.entries(ROLE).map(([k, l]) => [l, list.filter((r) => r.role === k).length] as const).filter(([, n]) => n > 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[26px] font-extrabold">Zájemci o iRemeslo SVJ</h1>
        <p className="mt-1 text-[14px] text-muted">
          Přihlášky ze stránky /svj (se souhlasem, jen k oznámení spuštění; mažou se po 12 měsících). Celkem {list.length}
          {byRole.length > 0 && <> – {byRole.map(([l, n]) => `${l}: ${n}`).join(", ")}</>}.
        </p>
      </div>
      {list.length === 0 ? (
        <p className="card p-5 text-[15px] text-muted">Zatím se nikdo nepřihlásil.</p>
      ) : (
        <ul className="space-y-3">
          {list.map((r) => (
            <li key={r.id} className="card p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-bold">{r.email}</p>
                <p className="text-[13px] text-muted">{adminDate(r.created_at, true)}</p>
              </div>
              <p className="text-[14px] text-muted">{[ROLE[r.role] ?? r.role, r.units ? `${r.units} bytů` : null, r.city].filter(Boolean).join(" · ")}</p>
              {r.note && <p className="mt-2 whitespace-pre-line break-words text-[15px]">{r.note}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
