"use client";

import { useState } from "react";
import { useFormAction } from "@/lib/use-form-action";
import { submitReview, type ReviewState } from "./actions";

const LABELS = ["", "Nespokojen/a", "Spíš nespokojen/a", "Ujde to", "Spokojen/a", "Výborné"];

export function ReviewForm({ token, initial, namePreview }: {
  token: string; namePreview: string;
  initial: { rating: number; text: string | null; show_name: boolean } | null;
}) {
  const [state, form, pending] = useFormAction<ReviewState>(submitReview, {});
  const [rating, setRating] = useState(initial?.rating ?? 0);

  if (state.ok) {
    return (
      <div className="rounded-2xl bg-ok-soft p-5 text-ok" role="status">
        <p className="font-display text-[20px] font-extrabold">Děkujeme za hodnocení!</p>
        <p className="mt-1 text-[15px]">Pomůže dalším zákazníkům vybrat. Do 60 dnů ho můžete tímto odkazem upravit.</p>
      </div>
    );
  }
  return (
    <form {...form} className="space-y-5">
      <input type="hidden" name="t" value={token} />
      <fieldset>
        <legend className="label">Jak jste byli spokojeni?</legend>
        <div className="mt-1 flex gap-1" role="radiogroup">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer">
              <input type="radio" name="rating" value={n} className="peer sr-only" checked={rating === n} onChange={() => setRating(n)} />
              <span className={`flex size-12 items-center justify-center rounded-xl text-[30px] ring-1 ring-line peer-focus-visible:ring-2 peer-focus-visible:ring-accent ${n <= rating ? "bg-accent-soft text-accent" : "bg-white text-line"}`}
                aria-hidden="true">★</span>
              <span className="sr-only">{n} z 5 – {LABELS[n]}</span>
            </label>
          ))}
        </div>
        <p className="mt-1 min-h-5 text-[14px] text-muted">{rating ? `${rating} z 5 – ${LABELS[rating]}` : "Klepněte na hvězdičku."}</p>
      </fieldset>
      <div>
        <label className="label" htmlFor="r-text">Co se povedlo a co ne <span className="font-normal text-muted">(nepovinné)</span></label>
        <textarea id="r-text" name="text" className="field min-h-28" maxLength={1000} defaultValue={initial?.text ?? ""}
          placeholder="Např. dodrželi termín, uklidili po sobě, cena odpovídala nabídce…" />
      </div>
      <label className="flex items-start gap-2 text-[14px]">
        <input type="checkbox" name="show_name" defaultChecked={initial?.show_name ?? true} className="mt-0.5 size-5 accent-accent" />
        <span>Zobrazit u hodnocení jméno <strong>{namePreview}</strong> (jinak „Zákazník“)</span>
      </label>
      {state.error && <p role="alert" className="rounded-xl bg-warn-soft px-3 py-2.5 text-[14px] text-warn">{state.error}</p>}
      <button className="btn-primary w-full sm:w-auto" disabled={pending || !rating}>{pending ? "Ukládám…" : initial ? "Upravit hodnocení" : "Odeslat hodnocení"}</button>
    </form>
  );
}
