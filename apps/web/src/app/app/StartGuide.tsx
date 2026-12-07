import Link from "next/link";

/**
 * Průvodce pro novou firmu na přehledu: tři kroky k prvním poptávkám (specializace → oblast působení → ověření IČO v ARES).
 * Vidí ho jen majitel (jen on může nastavení měnit) a zmizí, jakmile jsou všechny kroky hotové.
 * Oblast působení je „hotová“, když ji firma sama uložila – i volba „Celá ČR“ (area_saved_at → my_alert_settings.saved, 081).
 */
export function StartGuide({ specializations, areaSaved, verified }: { specializations: number; areaSaved: boolean; verified: boolean }) {
  const steps = [
    {
      done: specializations > 0, href: "/app/nastaveni#specializace", title: "Vyberte specializace",
      text: specializations > 0 ? `Máte ${specializations} ${specializations === 1 ? "specializaci" : specializations < 5 ? "specializace" : "specializací"}.`
        : "Služby, které děláte (např. „Malování interiérů“, „Oprava DSG“) – podle nich vybíráme poptávky.",
    },
    {
      done: areaSaved, href: "/app/nastaveni#oblast-pusobeni", title: "Nastavte oblast působení",
      text: areaSaved ? "Oblast působení je uložená." : "Klepněte v mapě na kraje, kde pracujete, nebo zvolte Celá ČR.",
    },
    {
      done: verified, href: "/app/nastaveni", title: "Ověření IČO v ARES",
      text: verified ? "IČO je ověřené – vidíte kontakty na zákazníky." : "Ověřujeme automaticky, obvykle do dvou minut. Pak uvidíte kontakty na zákazníky.",
    },
  ];
  const left = steps.filter((s) => !s.done).length;
  if (left === 0) return null;
  const next = steps.findIndex((s) => !s.done);

  return (
    <section className="card border-accent/40 bg-accent-soft p-4 sm:p-5" aria-labelledby="pruvodce-title" data-testid="pruvodce">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="pruvodce-title" className="font-display text-[17px] font-bold">Začněte dostávat poptávky</h2>
        <p className="num text-[14px] font-semibold text-muted">{steps.length - left} ze {steps.length} hotovo</p>
      </div>
      <ol className="mt-3 space-y-2">
        {steps.map((s, i) => (
          <li key={s.title}>
            <Link href={s.href} data-testid={`pruvodce-krok-${i + 1}`} data-hotovo={s.done ? "ano" : "ne"}
              className={`flex min-h-12 items-start gap-3 rounded-xl border bg-white px-3 py-2.5 hover:border-accent ${i === next ? "border-accent" : "border-line"}`}>
              <span aria-hidden="true" className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${s.done ? "bg-ok text-white" : i === next ? "bg-accent text-ink" : "bg-paper text-muted"}`}>
                {s.done ? "✓" : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-[15px] font-semibold ${s.done ? "text-muted line-through decoration-1" : ""}`}>
                  {s.title}<span className="sr-only">{s.done ? " – hotovo" : " – zbývá"}</span>
                </span>
                <span className="block text-[13px] text-muted">{s.text}</span>
              </span>
              {!s.done && i === next && <span className="shrink-0 self-center text-[14px] font-semibold text-accent-ink">Nastavit →</span>}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
