"use client";

import { useActionState } from "react";
import { replyReview, type ReplyState } from "./actions";

export function ReplyForm({ id, initial }: { id: string; initial: string | null }) {
  const [state, action, pending] = useActionState<ReplyState, FormData>(replyReview, {});
  return (
    <form action={action} className="mt-3 space-y-2">
      <input type="hidden" name="id" value={id} />
      <label className="label" htmlFor={`reply-${id}`}>Vaše odpověď (uvidí ji zákazníci u hodnocení)</label>
      <textarea id={`reply-${id}`} name="reply" className="field min-h-20" maxLength={1000} defaultValue={initial ?? ""}
        placeholder="Poděkujte, případně vysvětlete, co se stalo a jak jste to vyřešili." />
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-ghost min-h-11 sm:min-h-9" disabled={pending}>{pending ? "Ukládám…" : initial ? "Upravit odpověď" : "Odpovědět"}</button>
        {state.ok && !pending && <span className="text-[13px] text-ok" role="status">Uloženo.</span>}
        {state.error && <span className="text-[13px] text-warn" role="alert">{state.error}</span>}
      </div>
    </form>
  );
}
