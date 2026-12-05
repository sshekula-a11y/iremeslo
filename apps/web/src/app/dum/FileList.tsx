import { deleteFile } from "./actions";
import { DangerButton } from "./SvjForm";

export type SvjFile = { id: string; name: string; size: number; created_at: string };

/** Seznam příloh se stažením a smazáním. */
export function FileList({ files }: { files: SvjFile[] }) {
  if (!files.length) return null;
  return (
    <ul className="space-y-1 text-[14px]" data-testid="prilohy">
      {files.map((f) => (
        <li key={f.id} className="flex items-center justify-between gap-2">
          <a href={`/dum/soubor/${f.id}`} className="min-w-0 truncate font-semibold text-accent-ink underline">{f.name}</a>
          <span className="flex shrink-0 items-center gap-2 text-[12px] text-muted">
            {Math.max(1, Math.round(f.size / 1024))} kB
            <form action={deleteFile}><input type="hidden" name="id" value={f.id} /><DangerButton label="smazat" confirm={`Smazat přílohu ${f.name}?`} /></form>
          </span>
        </li>
      ))}
    </ul>
  );
}
