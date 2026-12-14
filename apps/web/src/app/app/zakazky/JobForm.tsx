"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DEFAULT_UNITS, formatCzk, formatPercent, lineTotal, salePriceFromMarkup, type JobSummary } from "@iremeslo/core";
import { VAT_MODE_LABELS, type JobStatus } from "@/lib/labels";
import { parseInput, toInput } from "@/lib/money";
import { saveJob } from "./actions";
import { createQuote } from "../doklady/actions";
import { sendQuoteLink } from "../doklady/[id]/quote-action";
import { safeSummary } from "./summary";
import type { JobReceipt } from "./load";
import type { AssetOption, CatalogOption, ClientOption, EmployeeOption, ExpenseRow, JobDraft, LaborRow, MaterialRow, WorkRow } from "./types";
import { pushEvent } from "@/lib/consent";
import { JOB_DRAFT_PREFIX } from "@/lib/job-draft";
import { TradeHints, type TradesInfo } from "@/components/TradeHints";

let seq = 0;
const key = () => `r${Date.now().toString(36)}${(seq++).toString(36)}`;

const emptyWork = (): WorkRow => ({ key: key(), description: "", qty: "", qtyActual: "", unit: "m²", unitPrice: "" });

/** Ve kterých stavech se zakázka už realizuje – pak formulář rovnou ukazuje skutečnost. */
const ACTUAL_STATUSES: JobStatus[] = ["approved", "in_progress", "done", "invoiced", "paid"];
/** Dokud se nezačalo pracovat, jde nabídku poslat (znovu) ke schválení. */
const APPROVAL_STATUSES: JobStatus[] = ["inquiry", "quote_sent", "approved", "rejected"];
const hasActuals = (d: JobDraft) =>
  [...d.work, ...d.materials, ...d.labor, ...d.expenses].some((r) => r.extra || (r.qtyActual ?? "").trim() !== "");
/** Množství pro řádek: ve skutečnosti zapsaná hodnota, jinak plán. */
const qtyFor = (actual: boolean, r: { qty: string; qtyActual: string; extra?: boolean }) =>
  actual && !r.extra && r.qtyActual.trim() !== "" ? r.qtyActual : r.qty;
const emptyMaterial = (): MaterialRow => ({ key: key(), description: "", qty: "", qtyActual: "", unit: "ks", purchasePrice: "", salePrice: "", billable: true });
const emptyExpense = (): ExpenseRow => ({ key: key(), description: "", qty: "1", qtyActual: "", unitPrice: "" });

type SectionKey = "work" | "materials" | "labor" | "expenses";

export function JobForm({
  initial,
  clients,
  employees,
  catalog,
  assets = [],
  markupPct,
  minMarginPct,
  receipts,
  vatPayer = true,
  trades,
  quoteSent = false,
  bottomSpacer = true,
}: {
  initial: JobDraft;
  clients: ClientOption[];
  employees: EmployeeOption[];
  catalog: CatalogOption[];
  assets?: AssetOption[];
  markupPct: string;
  minMarginPct: string;
  /** účtenky přiřazené k uložené zakázce (náklad ve skutečnosti) */
  receipts?: { list: JobReceipt[]; total: number };
  vatPayer?: boolean;
  /** živnosti firmy z ARES – rada, zda smí práci fakturovat */
  trades?: TradesInfo;
  /** zakázka už má odeslanou nabídku (další odeslání = nová verze) */
  quoteSent?: boolean;
  /** Mezera pro mobilní lištu; vypnout, když pod formulářem stránka pokračuje a mezeru dá sama. */
  bottomSpacer?: boolean;
}) {
  const router = useRouter();
  const [d, setD] = useState<JobDraft>(initial);
  const [saving, startSaving] = useTransition();
  const [quoting, startQuoting] = useTransition();
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  // Jednodušší formulář: vidět je jen to, co zakázka opravdu má. Ostatní části se otevřou tlačítkem.
  const [open, setOpen] = useState({
    materials: initial.materials.length > 0,
    labor: initial.labor.length > 0,
    expenses: initial.expenses.length > 0,
    extras: Boolean(initial.discountKind || initial.note),
  });
  // E-mail pro schválení: předvyplní se ze zákazníka, jde přepsat.
  const [approvalEdit, setApprovalEdit] = useState<string | null>(null);
  const approvalEmail = approvalEdit ?? ((d.clientId ? clients.find((c) => c.id === d.clientId)?.email : d.newClientEmail) ?? "");
  const reveal = (k: keyof typeof open) => setOpen((o) => ({ ...o, [k]: true }));
  const { summary: plan, actual, error: calcError } = useMemo(() => safeSummary(d, minMarginPct, receipts?.total ?? 0), [d, minMarginPct, receipts?.total]);
  // Plán = původní kalkulace (a nabídka). Skutečnost = zapsaná množství + vícepráce (a faktura).
  const [actualMode, setActualMode] = useState(() => ACTUAL_STATUSES.includes(initial.status) || hasActuals(initial));
  const summary = actualMode ? actual : plan;

  const set = <K extends keyof JobDraft>(k: K, v: JobDraft[K]) => setD((x) => ({ ...x, [k]: v }));

  // Rozpracovaná zakázka se průběžně ukládá v zařízení (výpadek signálu, zavřený prohlížeč, omylem jinam).
  // Po uložení na server se koncept smaže. Při návratu nabídneme obnovení.
  const draftKey = `${JOB_DRAFT_PREFIX}${initial.id ?? "nova"}`;
  const [savedSnap, setSavedSnap] = useState(() => JSON.stringify(initial));
  const [restore, setRestore] = useState<{ d: JobDraft; at: number } | null>(null);
  const dirty = JSON.stringify(d) !== savedSnap;
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (!raw) return;
      const x = JSON.parse(raw) as { d?: JobDraft; at?: number };
      if (x?.d && JSON.stringify(x.d) !== JSON.stringify(initial)) setRestore({ d: x.d, at: x.at ?? Date.now() }); // eslint-disable-line react-hooks/set-state-in-effect
      else localStorage.removeItem(draftKey);
    } catch { /* úložiště nedostupné – nic */ }
    // jen při otevření formuláře
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);
  useEffect(() => {
    if (!dirty || restore) return;
    const t = setTimeout(() => { try { localStorage.setItem(draftKey, JSON.stringify({ d, at: Date.now() })); } catch { /* plné nebo zakázané */ } }, 600);
    return () => clearTimeout(t);
  }, [d, dirty, restore, draftKey]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const markSaved = (id: string) => {
    setSavedSnap(JSON.stringify(d));
    try { localStorage.removeItem(draftKey); localStorage.removeItem(`${JOB_DRAFT_PREFIX}${id}`); } catch { /* nic */ }
  };

  function updateRow<S extends SectionKey>(section: S, rowKey: string, patch: Partial<JobDraft[S][number]>) {
    setD((x) => ({ ...x, [section]: (x[section] as JobDraft[S]).map((r) => (r.key === rowKey ? { ...r, ...patch } : r)) }));
  }
  function addRow<S extends SectionKey>(section: S, row: JobDraft[S][number]) {
    setD((x) => ({ ...x, [section]: [...(x[section] as JobDraft[S]), row] }));
  }
  function removeRow(section: SectionKey, rowKey: string) {
    setD((x) => ({ ...x, [section]: (x[section] as { key: string }[]).filter((r) => r.key !== rowKey) }));
  }
  function copyRow(section: SectionKey, rowKey: string) {
    setD((x) => {
      const rows = x[section] as { key: string }[];
      const i = rows.findIndex((r) => r.key === rowKey);
      if (i < 0) return x;
      const copy = { ...rows[i]!, key: key() };
      return { ...x, [section]: [...rows.slice(0, i + 1), copy, ...rows.slice(i + 1)] };
    });
  }
  function moveRow(section: SectionKey, rowKey: string, dir: -1 | 1) {
    setD((x) => {
      const rows = [...(x[section] as { key: string }[])];
      const i = rows.findIndex((r) => r.key === rowKey);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= rows.length) return x;
      [rows[i], rows[j]] = [rows[j]!, rows[i]!];
      return { ...x, [section]: rows };
    });
  }

  // Položka z ceníku: když popis přesně odpovídá názvu, doplní se jednotka a ceny.
  const fromCatalog = (kind: CatalogOption["kind"], name: string) =>
    catalog.find((c) => c.kind === kind && c.name.toLocaleLowerCase("cs") === name.trim().toLocaleLowerCase("cs"));

  function onWorkDescription(row: WorkRow, value: string) {
    const c = fromCatalog("work", value);
    updateRow("work", row.key, c ? { description: c.name, unit: c.unit, unitPrice: toInput(parseInput(c.salePrice)) } : { description: value });
  }
  /** Stroj nebo auto ze seznamu: doplní se sazba za km / hodinu / den (amortizace + provoz). */
  function onExpenseDescription(row: ExpenseRow, value: string) {
    const a = assets.find((x) => x.label === value.trim());
    updateRow("expenses", row.key, a ? { description: a.label, unitPrice: a.rate } : { description: value });
  }
  function onMaterialDescription(row: MaterialRow, value: string) {
    const c = fromCatalog("material", value);
    if (!c) return updateRow("materials", row.key, { description: value });
    const buy = parseInput(c.purchasePrice);
    const sell = parseInput(c.salePrice) || salePriceFromMarkup(buy, parseInput(markupPct));
    updateRow("materials", row.key, { description: c.name, unit: c.unit, purchasePrice: toInput(buy), salePrice: toInput(sell) });
  }
  const hasWorkCatalog = catalog.some((c) => c.kind === "work");
  const hasMaterialCatalog = catalog.some((c) => c.kind === "material");

  const activeEmployees = employees.filter((e) => e.active !== false);
  function newLabor(): LaborRow {
    const e = activeEmployees[0];
    return { key: key(), employeeId: e?.id ?? "", qty: "", qtyActual: "", unit: "den", rate: e ? toInput(parseInput(e.rateDay)) : "" };
  }

  function onSave() {
    setMessage(null);
    startSaving(async () => {
      const res = await saveJob(d);
      if (!res.ok) {
        setMessage({ ok: false, text: res.error });
        return;
      }
      setMessage({ ok: true, text: "Uloženo" });
      markSaved(res.id);
      if (!d.id) pushEvent("job_create");
      if (!d.id) router.replace(`/app/zakazky/${res.id}`);
      else router.refresh();
    });
  }

  // Poslat ke schválení: uloží zakázku, vystaví z ní nabídku (nebo použije stejnou nerozhodnutou) a pošle ji e-mailem.
  // Bez e-mailu otevře nabídku s odkazem pro SMS / WhatsApp.
  function onApprove(withEmail = true) {
    const mail = withEmail ? approvalEmail.trim() : "";
    if (mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) { setMessage({ ok: false, text: "Zkontrolujte e-mail zákazníka." }); return; }
    setMessage(null);
    startQuoting(async () => {
      const stored = await saveJob(d);
      if (!stored.ok) {
        setMessage({ ok: false, text: stored.error });
        return;
      }
      markSaved(stored.id);
      if (!d.id) pushEvent("job_create");
      const res = await createQuote(stored.id, true);
      if (!res.ok) {
        setMessage({ ok: false, text: res.error });
        if (!d.id) router.replace(`/app/zakazky/${stored.id}`);
        return;
      }
      pushEvent("quote_create");
      if (!mail) { router.push(`/app/doklady/${res.id}?poslat=1`); return; }
      const sent = await sendQuoteLink(res.id, mail);
      if (!sent.ok) {
        setMessage({ ok: false, text: sent.error });
        if (!d.id) router.replace(`/app/zakazky/${stored.id}`);
        return;
      }
      pushEvent("quote_send", { send_channel: "email" });
      router.push(`/app/doklady/${res.id}?odeslano=${sent.emailed ? "1" : "0"}`);
    });
  }

  const rowTools = (section: SectionKey, rowKey: string, i: number, count: number) => (
    <div className="flex items-center gap-1">
      <IconBtn label="Posunout nahoru" onClick={() => moveRow(section, rowKey, -1)} disabled={i === 0}>↑</IconBtn>
      <IconBtn label="Posunout dolů" onClick={() => moveRow(section, rowKey, 1)} disabled={i === count - 1}>↓</IconBtn>
      <IconBtn label="Kopírovat řádek" onClick={() => copyRow(section, rowKey)}>⧉</IconBtn>
      <IconBtn label="Odebrat řádek" onClick={() => removeRow(section, rowKey)} danger>✕</IconBtn>
    </div>
  );

  return (
    <div className={`grid grid-cols-[minmax(0,1fr)] gap-5 ${actualMode ? "lg:grid-cols-[minmax(0,1fr)_24rem]" : "lg:grid-cols-[minmax(0,1fr)_20rem]"}`}>
      <div className="space-y-5">
        {restore && (
          <div className="card flex flex-wrap items-center justify-between gap-3 border-accent bg-accent-soft p-4" role="alert">
            <p className="min-w-0 flex-1 basis-60 text-[15px]">
              <strong>Máte neuloženou verzi této zakázky</strong> z {new Date(restore.at).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}.
              Chcete v ní pokračovat?
            </p>
            <div className="flex gap-2">
              <button type="button" className="btn-primary min-h-10" onClick={() => { setD(restore.d); setRestore(null); }}>Obnovit</button>
              <button type="button" className="btn-ghost min-h-10" onClick={() => { try { localStorage.removeItem(draftKey); } catch { /* nic */ } setRestore(null); }}>Zahodit</button>
            </div>
          </div>
        )}
        {/* Hlavička */}
        <section className="card space-y-4 p-4">
          {/* Stav zakázky se nevybírá ručně – mění se sám (odeslaná nabídka, přijetí zákazníkem, faktura, platba). */}
          <p className="num text-[13px] font-semibold text-muted">{d.number ?? "Nová zakázka"}</p>
          <div>
            <label className="label" htmlFor="title">Název zakázky</label>
            <input className="field text-[17px] font-semibold" id="title" value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="např. Nátěr střechy – Novák" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="client">Zákazník</label>
              <select className="field" id="client" value={d.clientId} onChange={(e) => set("clientId", e.target.value)}>
                <option value="">+ Nový zákazník</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            {!d.clientId && (
              <div className="grid grid-cols-2 gap-2">
                <div className="col-span-2">
                  <label className="label" htmlFor="nc-name">Jméno zákazníka</label>
                  <input className="field" id="nc-name" value={d.newClientName} onChange={(e) => set("newClientName", e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="nc-phone">Telefon</label>
                  <input className="field" id="nc-phone" type="tel" value={d.newClientPhone} onChange={(e) => set("newClientPhone", e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="nc-email">E-mail</label>
                  <input className="field" id="nc-email" type="email" inputMode="email" autoComplete="off" placeholder="na nabídky a faktury"
                    value={d.newClientEmail ?? ""} onChange={(e) => set("newClientEmail", e.target.value)} />
                </div>
              </div>
            )}
          </div>
          <div>
            <label className="label" htmlFor="site">Místo realizace</label>
            <div className="flex gap-2">
              <input className="field" id="site" value={d.siteAddress} onChange={(e) => set("siteAddress", e.target.value)} placeholder="Ulice, obec" />
              {d.siteAddress.trim() && (
                <a className="btn-ghost shrink-0" target="_blank" rel="noreferrer" href={`https://mapy.cz/zakladni?q=${encodeURIComponent(d.siteAddress)}`}>Mapa</a>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="from">Termín od</label>
              <input className="field" id="from" type="date" value={d.dateFrom} onChange={(e) => set("dateFrom", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="to">Termín do</label>
              <input className="field" id="to" type="date" min={d.dateFrom || undefined} value={d.dateTo} onChange={(e) => set("dateTo", e.target.value)} />
            </div>
          </div>
          {d.dateFrom && d.dateTo && d.dateTo < d.dateFrom && <p className="text-[13px] text-warn">Datum „do“ je dřívější než „od“.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="vatmode">DPH</label>
              <select className="field" id="vatmode" value={d.vatMode} onChange={(e) => set("vatMode", e.target.value as JobDraft["vatMode"])}>
                {Object.entries(VAT_MODE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            {d.vatMode === "standard" && (
              <div>
                <span className="label">Sazba DPH</span>
                <div className="grid grid-cols-2 gap-2">
                  {([21, 12] as const).map((r) => (
                    <button key={r} type="button" onClick={() => set("vatRate", r)}
                      className={`btn ${d.vatRate === r ? "bg-ink text-white" : "border border-line bg-white"}`}>
                      {r} %
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="card flex flex-wrap items-center justify-between gap-3 p-4" aria-labelledby="plan-skutecnost">
          <div className="min-w-0 flex-1 basis-64">
            <h2 id="plan-skutecnost" className="font-display text-[17px] font-bold">{actualMode ? "Zapisujete skutečnost" : "Kalkulace – plán"}</h2>
            <p className="text-[13px] text-muted">
              {actualMode
                ? "U položek doplňte, kolik se skutečně provedlo, spotřebovalo a odpracovalo (prázdné = podle plánu). Přidejte vícepráce a dodatečné náklady. Faktura se vystaví ze skutečnosti."
                : "Plán je podklad pro nabídku. Po zahájení prací přepněte na skutečnost a uvidíte skutečný zisk zakázky."}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-paper p-1 ring-1 ring-line" role="radiogroup" aria-label="Zobrazení zakázky">
            {([[false, "Plán"], [true, "Skutečnost"]] as const).map(([v, l]) => (
              <button key={l} type="button" role="radio" aria-checked={actualMode === v} onClick={() => setActualMode(v)}
                className={`min-h-10 rounded-lg px-3 text-[14px] font-semibold ${actualMode === v ? "bg-ink text-white" : "text-ink hover:bg-white"}`}>{l}</button>
            ))}
          </div>
        </section>

        {/* 1. Práce */}
        <Section title="Práce" hint={actualMode ? "Co se účtuje zákazníkovi – podle skutečně provedeného množství" : "Co se účtuje zákazníkovi"} total={summary ? formatCzk(summary.revenue.work) : "—"}
          onAdd={() => addRow("work", emptyWork())} extraAdd={actualMode ? { label: "+ Vícepráce", onClick: () => addRow("work", { ...emptyWork(), extra: true }) } : undefined}>
          {d.work.map((w, i) => (
            <Row key={w.key} tools={rowTools("work", w.key, i, d.work.length)} badge={w.extra ? "Vícepráce – není v nabídce, bude na faktuře" : undefined}>
              <input className="field col-span-2 sm:col-span-6" aria-label="Popis práce" placeholder={hasWorkCatalog ? "Popis práce nebo položka z ceníku" : "Popis práce"}
                list={hasWorkCatalog ? "catalog-work" : undefined} value={w.description} onChange={(e) => onWorkDescription(w, e.target.value)} />
              <NumField label="Množství" value={w.qty} onChange={(v) => updateRow("work", w.key, { qty: v })} className="sm:col-span-2" />
              <UnitSelect value={w.unit} onChange={(v) => updateRow("work", w.key, { unit: v })} />
              <NumField label="Kč/j bez DPH" value={w.unitPrice} onChange={(v) => updateRow("work", w.key, { unitPrice: v })} className="sm:col-span-2" />
              {actualMode && !w.extra && <NumField label="Skutečně provedeno" placeholder={w.qty} value={w.qtyActual} onChange={(v) => updateRow("work", w.key, { qtyActual: v })} className="sm:col-span-3" />}
              <LineTotal value={!actualMode && w.extra ? 0 : lineTotal(parseInput(qtyFor(actualMode, w)), parseInput(w.unitPrice))} note={!actualMode && w.extra ? "jen ve skutečnosti" : undefined} />
            </Row>
          ))}
          {trades && <TradeHints descriptions={[d.title, ...d.work.map((w) => w.description)]} info={trades} />}
        </Section>

        {/* Materiály */}
        {open.materials && <Section title="Materiál" hint={`Prodejní cena = nákup + ${markupPct.replace(".", ",")} % přirážka`} total={summary ? formatCzk(summary.revenue.materials) : "—"}
          onAdd={() => addRow("materials", emptyMaterial())} extraAdd={actualMode ? { label: "+ Dodatečný materiál", onClick: () => addRow("materials", { ...emptyMaterial(), extra: true }) } : undefined}>
          {d.materials.map((m, i) => (
            <Row key={m.key} tools={rowTools("materials", m.key, i, d.materials.length)} badge={m.extra ? (m.billable ? "Vícepráce – materiál navíc, bude na faktuře" : "Dodatečný náklad – mimo plán") : undefined}>
              <input className="field col-span-2 sm:col-span-6" aria-label="Popis materiálu" placeholder={hasMaterialCatalog ? "Materiál nebo položka z ceníku" : "Materiál"}
                list={hasMaterialCatalog ? "catalog-material" : undefined} value={m.description} onChange={(e) => onMaterialDescription(m, e.target.value)} />
              <NumField label="Množství" value={m.qty} onChange={(v) => updateRow("materials", m.key, { qty: v })} className="sm:col-span-2" />
              <UnitSelect value={m.unit} onChange={(v) => updateRow("materials", m.key, { unit: v })} />
              <NumField label="Nákup Kč/j" value={m.purchasePrice} className="sm:col-span-2"
                onChange={(v) => {
                  const auto = toInput(salePriceFromMarkup(parseInput(m.purchasePrice), parseInput(markupPct)));
                  const follow = m.salePrice === "" || m.salePrice === auto;
                  updateRow("materials", m.key, { purchasePrice: v, ...(follow ? { salePrice: toInput(salePriceFromMarkup(parseInput(v), parseInput(markupPct))) } : {}) });
                }} />
              <NumField label="Prodej Kč/j" value={m.salePrice} onChange={(v) => updateRow("materials", m.key, { salePrice: v })} className="sm:col-span-2" />
              <label className="flex items-center gap-2 text-[14px] sm:col-span-4">
                <input type="checkbox" className="size-5 accent-accent" checked={m.billable} onChange={(e) => updateRow("materials", m.key, { billable: e.target.checked })} />
                Účtovat zákazníkovi
              </label>
              {actualMode && !m.extra && <NumField label="Skutečně spotřebováno" placeholder={m.qty} value={m.qtyActual} onChange={(v) => updateRow("materials", m.key, { qtyActual: v })} className="sm:col-span-3" />}
              <LineTotal value={m.billable && (actualMode || !m.extra) ? lineTotal(parseInput(qtyFor(actualMode, m)), parseInput(m.salePrice)) : 0}
                note={!actualMode && m.extra ? "jen ve skutečnosti" : m.billable ? undefined : `jen náklad ${formatCzk(lineTotal(parseInput(qtyFor(actualMode, m)), parseInput(m.purchasePrice)))}`} />
            </Row>
          ))}
        </Section>}

        {/* Zaměstnanci */}
        {open.labor && <Section title="Zaměstnanci" hint="Nákladová sazba se předvyplní z karty zaměstnance" total={summary ? formatCzk(summary.costs.labor) : "—"}
          onAdd={activeEmployees.length ? () => addRow("labor", newLabor()) : undefined}
          extraAdd={actualMode && activeEmployees.length ? { label: "+ Dodatečný čas", onClick: () => addRow("labor", { ...newLabor(), extra: true }) } : undefined}>
          {activeEmployees.length === 0 && <p className="px-1 text-[14px] text-muted">Nejdřív přidejte zaměstnance v sekci <Link className="text-accent-ink underline" href="/app/zamestnanci">Zaměstnanci</Link>.</p>}
          {d.labor.map((l, i) => {
            const emp = employees.find((e) => e.id === l.employeeId);
            return (
              <Row key={l.key} tools={rowTools("labor", l.key, i, d.labor.length)} badge={l.extra ? "Dodatečný náklad – mimo plán" : undefined}>
                <select className="field col-span-2 sm:col-span-6" aria-label="Pracovník" value={l.employeeId}
                  onChange={(e) => {
                    const ne = employees.find((x) => x.id === e.target.value);
                    updateRow("labor", l.key, { employeeId: e.target.value, rate: ne ? toInput(parseInput(l.unit === "den" ? ne.rateDay : ne.rateHour)) : l.rate });
                  }}>
                  {employees.filter((e) => e.active !== false || e.id === l.employeeId).map((e) => <option key={e.id} value={e.id}>{e.name}{e.active === false ? " (vyřazený)" : ""}</option>)}
                </select>
                <NumField label="Množství" value={l.qty} onChange={(v) => updateRow("labor", l.key, { qty: v })} className="sm:col-span-2" />
                <label className="block sm:col-span-2">
                <span className="mb-0.5 block text-[11px] font-medium text-muted">Jednotka</span>
                <select className="field" value={l.unit}
                  onChange={(e) => {
                    const u = e.target.value as "hod" | "den";
                    updateRow("labor", l.key, { unit: u, rate: emp ? toInput(parseInput(u === "den" ? emp.rateDay : emp.rateHour)) : l.rate });
                  }}>
                  <option value="den">dnů</option>
                  <option value="hod">hodin</option>
                </select>
                </label>
                <NumField label={`Kč/${l.unit === "den" ? "den" : "hod"}`} value={l.rate} onChange={(v) => updateRow("labor", l.key, { rate: v })} className="sm:col-span-2" />
                {actualMode && !l.extra && <NumField label="Skutečně odpracováno" placeholder={l.qty} value={l.qtyActual} onChange={(v) => updateRow("labor", l.key, { qtyActual: v })} className="sm:col-span-3" />}
                <LineTotal value={!actualMode && l.extra ? 0 : lineTotal(parseInput(qtyFor(actualMode, l)), parseInput(l.rate))} note={!actualMode && l.extra ? "jen ve skutečnosti" : "náklad"} />
              </Row>
            );
          })}
        </Section>}

        {/* Výdaje */}
        {open.expenses && <Section title="Výdaje" hint={assets.length ? "Stroje a auta ze seznamu (množství = km / hodiny / dny), doprava, plošina, skládka…" : "Doprava, plošina, ubytování, skládka, subdodavatel"} total={summary ? formatCzk(summary.costs.expenses) : "—"}
          onAdd={() => addRow("expenses", emptyExpense())} extraAdd={actualMode ? { label: "+ Dodatečný náklad", onClick: () => addRow("expenses", { ...emptyExpense(), extra: true }) } : undefined}>
          {d.expenses.map((x, i) => (
            <Row key={x.key} tools={rowTools("expenses", x.key, i, d.expenses.length)} badge={x.extra ? "Dodatečný náklad – mimo plán" : undefined}>
              <input className="field col-span-2 sm:col-span-6" aria-label="Popis výdaje" placeholder={assets.length ? "Výdaj, nebo stroj či auto ze seznamu" : "Výdaj"}
                list={assets.length ? "assets-list" : undefined} value={x.description} onChange={(e) => onExpenseDescription(x, e.target.value)} />
              <NumField label="Množství" value={x.qty} onChange={(v) => updateRow("expenses", x.key, { qty: v })} className="sm:col-span-3" />
              <NumField label="Kč/j" value={x.unitPrice} onChange={(v) => updateRow("expenses", x.key, { unitPrice: v })} className="sm:col-span-3" />
              {actualMode && !x.extra && <NumField label="Skutečně" placeholder={x.qty} value={x.qtyActual} onChange={(v) => updateRow("expenses", x.key, { qtyActual: v })} className="sm:col-span-3" />}
              <LineTotal value={!actualMode && x.extra ? 0 : lineTotal(parseInput(qtyFor(actualMode, x)), parseInput(x.unitPrice))} note={!actualMode && x.extra ? "jen ve skutečnosti" : "náklad"} />
            </Row>
          ))}
        </Section>}

        {/* Účtenky přiřazené k zakázce – náklad ve skutečnosti */}
        {d.id && receipts && (
          <section className="card space-y-3 p-4" aria-labelledby="uctenky-zakazky">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 id="uctenky-zakazky" className="font-display text-[17px] font-bold">Účtenky k zakázce</h2>
                <p className="text-[13px] text-muted">
                  Započítají se do skutečných nákladů{vatPayer ? " (bez DPH)" : ""}. Co je na účtence, už nezapisujte jako skutečnou spotřebu materiálu – započetlo by se to dvakrát.
                </p>
              </div>
              <span className="num shrink-0 font-semibold">{formatCzk(receipts.total)}</span>
            </div>
            {receipts.list.length > 0 && (
              <ul className="divide-y divide-line rounded-[10px] ring-1 ring-line">
                {receipts.list.map((r) => (
                  <li key={r.id}>
                    <a href={`/app/vydaje/${r.id}`} className="flex items-center justify-between gap-3 px-3 py-2 text-[14px] hover:bg-paper">
                      <span className="min-w-0 truncate">{r.supplier} <span className="text-muted">· {r.date.split("-").reverse().map(Number).join(". ")}</span></span>
                      <span className="num shrink-0">{formatCzk(r.cost)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <a href={`/app/vydaje/novy?zakazka=${d.id}`} className="btn-ghost min-h-10 px-3 text-[14px]">+ Účtenka k zakázce</a>
              <a href={`/app/vydaje/hromadne?zakazka=${d.id}`} className="btn-ghost min-h-10 px-3 text-[14px]">Nahrát víc účtenek</a>
              {!actualMode && receipts.total > 0 && <button type="button" className="min-h-10 px-1 text-[14px] font-semibold text-accent-ink hover:underline" onClick={() => setActualMode(true)}>Ukázat skutečnost s účtenkami</button>}
            </div>
          </section>
        )}

        {open.extras && <section className="card space-y-3 p-4">
          <h2 className="font-display text-[17px] font-bold">Sleva a poznámka</h2>
          <div className="grid grid-cols-[1fr_8rem] gap-2">
            <select className="field" aria-label="Typ slevy" value={d.discountKind} onChange={(e) => set("discountKind", e.target.value as JobDraft["discountKind"])}>
              <option value="">Bez slevy</option>
              <option value="percent">Sleva v %</option>
              <option value="amount">Sleva v Kč</option>
            </select>
            {d.discountKind && <NumField label={d.discountKind === "percent" ? "%" : "Kč"} value={d.discountValue} onChange={(v) => set("discountValue", v)} />}
          </div>
          <textarea className="field min-h-24" aria-label="Poznámka" placeholder="Poznámka k zakázce" value={d.note} onChange={(e) => set("note", e.target.value)} />
        </section>}

        {!(open.materials && open.labor && open.expenses && open.extras) && (
          <section className="card p-4" aria-label="Přidat k zakázce">
            <p className="font-semibold">Přidat k zakázce</p>
            <p className="text-[13px] text-muted">Nepovinné. Když doplníte náklady, uvidíte v souhrnu, kolik na zakázce vyděláte.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {!open.materials && <button type="button" className="btn-ghost min-h-10" onClick={() => { reveal("materials"); addRow("materials", emptyMaterial()); }}>+ Materiál</button>}
              {!open.labor && <button type="button" className="btn-ghost min-h-10" onClick={() => { reveal("labor"); if (activeEmployees.length) addRow("labor", newLabor()); }}>+ Zaměstnanci</button>}
              {!open.expenses && <button type="button" className="btn-ghost min-h-10" onClick={() => { reveal("expenses"); addRow("expenses", emptyExpense()); }}>+ Výdaje (doprava, plošina…)</button>}
              {!open.extras && <button type="button" className="btn-ghost min-h-10" onClick={() => reveal("extras")}>+ Sleva nebo poznámka</button>}
            </div>
          </section>
        )}
        {APPROVAL_STATUSES.includes(d.status) && (
          <section id="schvaleni" className="card scroll-mt-4 space-y-3 border-2 border-accent/40 p-4" aria-labelledby="schvaleni-h" data-testid="poslat-ke-schvaleni">
            <h2 id="schvaleni-h" className="font-display text-[17px] font-bold">{quoteSent ? "Poslat upravenou nabídku ke schválení" : "Poslat ke schválení"}</h2>
            <p className="text-[14px] text-muted">
              {quoteSent
                ? "Zákazník chce něco přidat nebo ubrat? Upravte položky výše a pošlete mu novou verzi – předchozí odkaz přestane platit."
                : "Zakázku uložíme, vystavíme z ní nabídku a zákazníkovi pošleme odkaz. Cenu uvidí až v nabídce a jedním kliknutím ji přijme, nebo odmítne."}
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1 basis-56">
                <label className="label" htmlFor="approval-email">E-mail zákazníka</label>
                <input id="approval-email" type="email" inputMode="email" autoComplete="off" className="field" placeholder="zakaznik@email.cz"
                  value={approvalEmail} onChange={(e) => setApprovalEdit(e.target.value)} />
              </div>
              <button type="button" className="btn-primary" onClick={() => onApprove()} disabled={saving || quoting || !approvalEmail.trim()}>
                {quoting ? "Posílám…" : "Poslat ke schválení"}
              </button>
            </div>
            <button type="button" className="text-[14px] font-semibold text-accent-ink hover:underline" disabled={saving || quoting} onClick={() => onApprove(false)}>
              {approvalEmail.trim() ? "Nebo místo e-mailu poslat odkaz přes SMS či WhatsApp" : "Nemám e-mail – vytvořit odkaz pro SMS nebo WhatsApp"}
            </button>
            {message && !message.ok && <p className="text-[13px] font-medium text-warn" role="alert">{message.text}</p>}
          </section>
        )}
      </div>

      {/* Souhrn – na počítači vpravo (plný), na mobilu jeden řádek přilepený dole (níže) */}
      <aside className="hidden lg:sticky lg:top-4 lg:block lg:self-start">
        <div className="rounded-2xl border border-line bg-white px-4 py-3">
          {actualMode && plan && actual && <PlanActual plan={plan} actual={actual} />}
          {summary ? (
            <>
              {!actualMode && <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                <Figure label="Náklady" value={formatCzk(summary.costs.total)} />
                <Figure label="Cena bez DPH" value={formatCzk(summary.revenue.net)} strong />
                <Figure label="Výdělek" value={formatCzk(summary.profit)} tone={summary.profit < 0 ? "bad" : "good"} />
                <Figure label="Marže" value={summary.marginBp === null ? "—" : formatPercent(summary.marginBp)} tone={summary.lowMargin ? "bad" : "good"} />
              </div>}
              <div className="mt-2 flex items-baseline justify-between border-t border-line pt-2 text-[14px]">
                <span className="text-muted">
                  {actualMode && "Faktura · "}{d.vatMode === "standard" ? `DPH ${summary.vatRate} % ${formatCzk(summary.vat)}` : VAT_MODE_LABELS[d.vatMode]}
                </span>
                <span className="num font-display text-[18px] font-extrabold">{formatCzk(summary.gross)}</span>
              </div>
              {summary.lowMargin && <p className="mt-1 text-[13px] font-medium text-warn">Marže je pod vaší hranicí {minMarginPct.replace(".", ",")} %.</p>}
              <details className="mt-2 hidden text-[13px] text-muted lg:block">
                <summary className="cursor-pointer">Rozpad nákladů</summary>
                <p className="num mt-1">Materiál {formatCzk(summary.costs.materials)} · Zaměstnanci {formatCzk(summary.costs.labor)} · Výdaje {formatCzk(summary.costs.expenses)}{summary.costs.receipts > 0 ? ` · Účtenky ${formatCzk(summary.costs.receipts)}` : ""}</p>
                <p className="num">Přirážka {summary.markupBp === null ? "—" : formatPercent(summary.markupBp)} <span className="font-sans">(výdělek ÷ náklady; marže je výdělek ÷ cena)</span></p>
                {summary.revenue.discount > 0 && <p className="num">Sleva −{formatCzk(summary.revenue.discount)}</p>}
              </details>
            </>
          ) : (
            <p className="text-[14px] text-warn">{calcError}</p>
          )}
          <div className="mt-3 grid grid-cols-[1fr_auto] gap-3 lg:grid-cols-1">
            <button type="button" className="btn-primary" onClick={onSave} disabled={saving || quoting}>
              {saving ? "Ukládám…" : "Uložit zakázku"}
            </button>
            <button type="button" className="btn-ghost" onClick={() => onApprove()} disabled={saving || quoting} title="Uloží zakázku, vystaví nabídku a pošle ji zákazníkovi ke schválení">
              {quoting ? "Posílám…" : "Poslat ke schválení"}
            </button>
          </div>
          {message && <p className={`mt-2 text-[13px] font-medium ${message.ok ? "text-ok" : "text-warn"}`} role="status">{message.text}</p>}
        </div>
      </aside>

      {/* Mobil: jeden řádek nad spodním menu. Klepnutím se rozbalí plný souhrn; při psaní zůstane jen cena. */}
      <div className="fixed inset-x-0 bottom-[calc(3rem+env(safe-area-inset-bottom))] z-10 border-t border-line bg-white shadow-[0_-6px_18px_rgba(0,0,0,0.06)] sm:bottom-0 lg:hidden kb:bottom-0">
        {summaryOpen && summary && (
          <div id="souhrn-detail" className="max-h-[60dvh] overflow-y-auto border-b border-line px-4 pb-3 pt-3 kb:hidden">
            {actualMode && plan && actual && <div className="mb-3"><PlanActual plan={plan} actual={actual} /></div>}
            {!actualMode && <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              <Figure label="Náklady" value={formatCzk(summary.costs.total)} />
              <Figure label="Cena bez DPH" value={formatCzk(summary.revenue.net)} strong />
              <Figure label="Výdělek" value={formatCzk(summary.profit)} tone={summary.profit < 0 ? "bad" : "good"} />
              <Figure label="Marže" value={summary.marginBp === null ? "—" : formatPercent(summary.marginBp)} tone={summary.lowMargin ? "bad" : "good"} />
            </div>}
            <p className="mt-1 text-[13px] text-muted">{d.vatMode === "standard" ? `DPH ${summary.vatRate} % ${formatCzk(summary.vat)}` : VAT_MODE_LABELS[d.vatMode]}</p>
            {summary.lowMargin && <p className="text-[13px] font-medium text-warn">Marže je pod vaší hranicí {minMarginPct.replace(".", ",")} %.</p>}
            <button type="button" className="btn-ghost mt-2 min-h-10 w-full" onClick={() => onApprove()} disabled={saving || quoting}>
              {quoting ? "Posílám…" : "Poslat ke schválení"}
            </button>
          </div>
        )}
        {/* Na telefonu nad lištou vyčnívá tlačítko „+“ – spodní okraj, aby nezakrylo výdělek a marži. */}
        <div className="flex items-center gap-3 px-4 pb-7 pt-2 sm:py-2 kb:py-1.5">
          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSummaryOpen((o) => !o)}
            aria-expanded={summaryOpen} aria-controls="souhrn-detail">
            {summary ? (
              <>
                <span className="flex items-baseline gap-1.5">
                  <span className="num font-display text-[18px] font-extrabold kb:text-[15px]">{formatCzk(summary.gross)}</span>
                  <span className="text-[12px] text-muted kb:hidden">{summaryOpen ? "▾" : "▴"}</span>
                </span>
                <span className={`num block truncate text-[12px] kb:hidden ${summary.profit < 0 || summary.lowMargin ? "text-warn" : "text-ok"}`}>
                  výdělek {formatCzk(summary.profit)}{summary.marginBp !== null && ` · ${formatPercent(summary.marginBp)}`}
                </span>
              </>
            ) : (
              <span className="block truncate text-[13px] text-warn">{calcError}</span>
            )}
          </button>
          <button type="button" className="btn-primary min-h-10 shrink-0 px-4 kb:hidden" onClick={onSave} disabled={saving || quoting}>
            {saving ? "Ukládám…" : "Uložit"}
          </button>
        </div>
        {message && <p className={`px-4 pb-2 text-[13px] font-medium kb:hidden ${message.ok ? "text-ok" : "text-warn"}`} role="status">{message.text}</p>}
      </div>
      {bottomSpacer && <div className="h-20 lg:hidden" aria-hidden="true" />}
      <datalist id="assets-list">
        {assets.map((a) => <option key={a.label} value={a.label}>{`${a.rate} Kč / ${a.unit}`}</option>)}
      </datalist>
      <datalist id="catalog-work">
        {catalog.filter((c) => c.kind === "work").map((c) => <option key={c.name} value={c.name} />)}
      </datalist>
      <datalist id="catalog-material">
        {catalog.filter((c) => c.kind === "material").map((c) => <option key={c.name} value={c.name} />)}
      </datalist>
    </div>
  );
}

function Section({ title, hint, total, onAdd, extraAdd, children }: {
  title: string; hint: string; total: string; onAdd?: () => void; extraAdd?: { label: string; onClick: () => void }; children: React.ReactNode;
}) {
  return (
    <section className="card p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[17px] font-bold">{title}</h2>
          <p className="text-[13px] text-muted">{hint}</p>
        </div>
        <p className="num shrink-0 font-semibold">{total}</p>
      </div>
      <div className="space-y-3">{children}</div>
      {(onAdd || extraAdd) && (
        <div className={`mt-3 grid gap-2 ${onAdd && extraAdd ? "sm:grid-cols-2" : ""}`}>
          {onAdd && <button type="button" onClick={onAdd} className="btn-ghost w-full border-dashed text-accent-ink">+ Přidat</button>}
          {extraAdd && <button type="button" onClick={extraAdd.onClick} className="btn-ghost w-full border-dashed border-accent text-accent-ink">{extraAdd.label}</button>}
        </div>
      )}
    </section>
  );
}

function Row({ tools, badge, children }: { tools: React.ReactNode; badge?: string; children: React.ReactNode }) {
  return (
    <div className={`rounded-xl border p-3 ${badge ? "border-accent/60 bg-accent-soft/40" : "border-line bg-paper/60"}`}>
      {badge && <p className="mb-2 text-[12px] font-bold text-accent-ink">{badge}</p>}
      <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-12">{children}</div>
      <div className="mt-2 flex justify-end">{tools}</div>
    </div>
  );
}

function NumField({ label, value, onChange, className = "", placeholder }: { label: string; value: string; onChange: (v: string) => void; className?: string; placeholder?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-0.5 block text-[11px] font-medium text-muted">{label}</span>
      <input
        className="field num text-right"
        inputMode="decimal"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d,.\-]/g, ""))}
      />
    </label>
  );
}

function UnitSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="block sm:col-span-2">
      <span className="mb-0.5 block text-[11px] font-medium text-muted">Jednotka</span>
      {/* Na počítači je sloupec úzký – menší vnitřní okraj, aby se vešlo i „paušál“. */}
      <select className="field sm:pl-2 sm:pr-1" value={value} onChange={(e) => onChange(e.target.value)}>
        {DEFAULT_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
      </select>
    </label>
  );
}

function LineTotal({ value, note }: { value: number; note?: string }) {
  return (
    <p className="num col-span-2 self-center text-right font-semibold sm:col-span-12">
      {note && <span className="mr-2 text-[12px] font-normal text-muted">{note}</span>}
      {formatCzk(value)}
    </p>
  );
}

function Figure({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: "good" | "bad" }) {
  return (
    <div>
      <p className="text-[12px] text-muted">{label}</p>
      <p className={`num font-display text-[17px] font-extrabold ${tone === "bad" ? "text-warn" : tone === "good" ? "text-ok" : ""} ${strong ? "text-ink" : ""}`}>{value}</p>
    </div>
  );
}

function IconBtn({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}
      className={`flex size-11 sm:size-9 items-center justify-center rounded-lg border border-line bg-white text-[15px] disabled:opacity-30 ${danger ? "text-warn" : "text-muted"}`}>
      {children}
    </button>
  );
}

/** Plán proti skutečnosti: cena, náklady, výdělek, marže a přirážka s rozdílem. */
function PlanActual({ plan, actual }: { plan: JobSummary; actual: JobSummary }) {
  const money = (n: number) => formatCzk(n).replace(/,00(?=\s*Kč)/, "");
  const diffMoney = (n: number) => (n === 0 ? "0 Kč" : `${n > 0 ? "+" : "−"}${money(Math.abs(n))}`);
  const pct = (bp: number | null) => (bp === null ? "—" : formatPercent(bp));
  const diffPct = (a: number | null, b: number | null) =>
    a === null || b === null ? "—" : a - b === 0 ? "0 p. b." : `${a - b > 0 ? "+" : "−"}${formatPercent(Math.abs(a - b)).replace(/\s*%$/, "\u00a0p.\u00a0b.")}`;
  const rows: [string, string, string, string, "good" | "bad" | null][] = [
    ["Cena", money(plan.revenue.net), money(actual.revenue.net), diffMoney(actual.revenue.net - plan.revenue.net), null],
    ["Náklady", money(plan.costs.total), money(actual.costs.total), diffMoney(actual.costs.total - plan.costs.total), actual.costs.total > plan.costs.total ? "bad" : null],
    ["Výdělek", money(plan.profit), money(actual.profit), diffMoney(actual.profit - plan.profit), actual.profit < plan.profit ? "bad" : actual.profit > plan.profit ? "good" : null],
    ["Marže", pct(plan.marginBp), pct(actual.marginBp), diffPct(actual.marginBp, plan.marginBp), null],
    ["Přirážka", pct(plan.markupBp), pct(actual.markupBp), diffPct(actual.markupBp, plan.markupBp), null],
  ];
  return (
    <div>
      <table className="w-full text-[12px] sm:text-[13px]">
        <caption className="sr-only">Plán proti skutečnosti (bez DPH)</caption>
        <thead>
          <tr className="text-[11px] uppercase tracking-wide text-muted">
            <th scope="col" className="pb-1 text-left font-semibold"><span className="sr-only">Údaj</span></th>
            <th scope="col" className="pb-1 text-right font-semibold">Plán</th>
            <th scope="col" className="pb-1 text-right font-semibold">Skutečnost</th>
            <th scope="col" className="pb-1 text-right font-semibold">Rozdíl</th>
          </tr>
        </thead>
        <tbody className="num">
          {rows.map(([l, p, a, diff, tone]) => (
            <tr key={l} className="border-t border-line">
              <th scope="row" className="py-1 pr-1 text-left font-normal text-muted">{l}</th>
              <td className="whitespace-nowrap py-1 pl-1 text-right">{p}</td>
              <td className="whitespace-nowrap py-1 pl-1 text-right font-semibold">{a}</td>
              <td className={`whitespace-nowrap py-1 pl-1 text-right ${tone === "bad" ? "text-warn" : tone === "good" ? "text-ok" : "text-muted"}`}>{diff}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 text-[11px] text-muted">Ceny bez DPH. Marže = výdělek ÷ cena, přirážka = výdělek ÷ náklady.</p>
      {actual.missingActuals > 0 && (
        <p className="mt-1 text-[12px] text-muted">U {actual.missingActuals} {actual.missingActuals === 1 ? "položky" : "položek"} chybí skutečnost – počítá se plánem.</p>
      )}
    </div>
  );
}
