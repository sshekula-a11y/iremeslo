"use client";

import { deleteStockItem } from "./actions";

export function DeleteStockButton({ id, name }: { id: string; name: string }) {
  return (
    <form action={deleteStockItem} onSubmit={(e) => { if (!confirm(`Smazat položku „${name}“ i s historií pohybů?`)) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <button className="min-h-11 text-[13px] text-muted underline hover:text-warn sm:min-h-0">Smazat položku</button>
    </form>
  );
}
