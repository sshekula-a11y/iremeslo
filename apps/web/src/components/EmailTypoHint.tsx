"use client";

import { useEffect, useState } from "react";
import { suggestEmail } from "@iremeslo/core";

/**
 * Návrh opravy překlepu v e-mailu pod polem: „Nemysleli jste jan@gmail.com?“ (gmail.cz, seznam.com, gmial…).
 * Napojí se na pole podle id – funguje u řízených i neřízených polí. Odeslání neblokuje.
 */
export function EmailTypoHint({ inputId }: { inputId: string }) {
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    const el = document.getElementById(inputId);
    if (!(el instanceof HTMLInputElement)) return;
    const check = () => setHint(suggestEmail(el.value));
    const clear = () => setHint((h) => (h && suggestEmail(el.value) !== h ? null : h));
    el.addEventListener("blur", check);
    el.addEventListener("input", clear);
    if (el.value) check();
    return () => { el.removeEventListener("blur", check); el.removeEventListener("input", clear); };
  }, [inputId]);

  if (!hint) return null;
  const apply = () => {
    const el = document.getElementById(inputId);
    if (!(el instanceof HTMLInputElement)) return;
    // Přes nativní setter, aby změnu zaznamenal i React (řízená pole) a navázané kontroly formuláře.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(el, hint);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    setHint(null);
    el.focus();
  };
  return (
    <p className="mt-1 text-[14px] text-accent-ink" role="status">
      Nemysleli jste{" "}
      <button type="button" onClick={apply} className="font-semibold underline decoration-dotted underline-offset-2 hover:decoration-solid">{hint}</button>?
    </p>
  );
}
