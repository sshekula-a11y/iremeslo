import { adminDate } from "@/lib/admin";

export type AuditEntry = { at: string; user: string | null; table: string; action: string; row_id: string | null; name: string | null; path: string | null; changes: Record<string, [unknown, unknown]> | null };

const TABLE: Record<string, string> = {
  categories: "Kategorie", category_synonyms: "Synonymum", category_keywords: "Klíčové slovo", category_form_fields: "Pole formuláře",
  category_redirects: "Přesměrování", category_professions: "Profese", category_translations: "Překlad",
};
const ACTION: Record<string, string> = { insert: "přidáno", update: "změněno", delete: "smazáno" };
const short = (v: unknown) => { const s = v == null ? "—" : typeof v === "string" ? v : JSON.stringify(v); return s.length > 60 ? s.slice(0, 57) + "…" : s; };

/** Historie změn katalogu (kdo, kdy, co; u úprav změněná pole „před → po“). */
export function AuditList({ entries }: { entries: AuditEntry[] }) {
  if (entries.length === 0) return <p className="text-[14px] text-muted">Zatím žádné změny.</p>;
  return (
    <ul className="divide-y divide-line text-[14px]" data-testid="katalog-historie">
      {entries.map((e, i) => (
        <li key={i} className="py-2">
          <span className="num text-muted">{adminDate(e.at, true)}</span> · <strong>{TABLE[e.table] ?? e.table}</strong> {ACTION[e.action.toLowerCase()] ?? e.action}
          {e.name && <> · „{e.name}“</>}{e.path && <span className="text-muted"> ({e.path})</span>}
          <span className="text-muted"> · {e.user ?? "systém"}</span>
          {e.changes && Object.keys(e.changes).length > 0 && (
            <span className="block text-[13px] text-muted">{Object.entries(e.changes).map(([k, [a, b]]) => `${k}: ${short(a)} → ${short(b)}`).join("; ")}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
