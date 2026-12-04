import { test } from "node:test";
import assert from "node:assert/strict";
import { buildInvoice, buildQuote, kc, q, summarizeJob, planVsActual, type Job } from "../src/index.ts";

/** Malování: plán 100 m² × 100 Kč, barva 10 l (nákup 150, prodej 200), 2 dny × 2 500 Kč, doprava 500 Kč. */
function base(): Job {
  return {
    work: [{ description: "Výmalba", qty: q(100), unit: "m²", unitPrice: kc(100) }],
    materials: [{ description: "Barva", qtyPlanned: q(10), unit: "l", purchasePrice: kc(150), salePrice: kc(200), billable: true }],
    labor: [{ name: "Karel", qtyPlanned: q(2), unit: "den", rate: kc(2500) }],
    expenses: [{ description: "Doprava", qtyPlanned: q(1), unitPrice: kc(500) }],
    vatMode: "standard",
    vatRate: 21,
  };
}
const supplier = { name: "Malíř s.r.o.", ico: "12345678", dic: "CZ12345678", street: "Polní 8", city: "Brno" };
const customer = { name: "Jana Nováková" };

test("bez zapsané skutečnosti je skutečnost stejná jako plán (zpětná kompatibilita)", () => {
  const p = planVsActual(base());
  assert.equal(p.actual.revenue.net, p.plan.revenue.net);
  assert.equal(p.actual.costs.total, p.plan.costs.total);
  assert.equal(p.diff.profit, 0);
  assert.equal(p.actual.missingActuals, 3, "materiál, lidé a výdaj čekají na skutečnost");
});

test("skutečně provedené množství práce mění cenu ve skutečnosti i na faktuře, plán ne", () => {
  const j = base();
  j.work[0]!.qtyActual = q(110);
  const p = planVsActual(j);
  assert.equal(p.plan.revenue.work, kc(10_000));
  assert.equal(p.actual.revenue.work, kc(11_000));
  assert.equal(p.diff.work, kc(1_000));
  const inv = buildInvoice({ job: j, title: "x", supplier, customer, vatPayer: true });
  assert.equal(inv.lines[0]!.qty, q(110));
  assert.equal(inv.total, p.actual.gross, "faktura = skutečnost");
  assert.equal(buildQuote({ job: j, title: "x", supplier, customer, vatPayer: true }).lines[0]!.qty, q(100), "nabídka = plán");
});

test("vícepráce: není v plánu ani nabídce, je ve skutečnosti a na faktuře", () => {
  const j = base();
  j.work.push({ description: "Oprava omítky", qty: q(5), unit: "m²", unitPrice: kc(300), extra: true });
  j.materials.push({ description: "Sádra", qtyPlanned: q(2), unit: "bal.", purchasePrice: kc(100), salePrice: kc(150), billable: true, extra: true });
  const p = planVsActual(j);
  assert.equal(p.plan.revenue.net, kc(12_000), "plán bez víceprací: 10 000 práce + 2 000 barva");
  assert.equal(p.actual.revenue.net, kc(13_800), "+ 1 500 vícepráce + 300 sádra");
  assert.equal(p.actual.costs.materials, kc(1_700), "barva 1 500 + sádra 200");
  const quote = buildQuote({ job: j, title: "x", supplier, customer, vatPayer: true });
  assert.equal(quote.lines.length, 2, "nabídka jen původní položky");
  const inv = buildInvoice({ job: j, title: "x", supplier, customer, vatPayer: true });
  assert.equal(inv.lines.length, 4);
  assert.ok(inv.lines.some((l) => l.description === "Oprava omítky (vícepráce)"));
  assert.equal(inv.total, p.actual.gross);
});

test("dodatečný náklad snižuje skutečný zisk, plán nemění a nechybí ve skutečnosti", () => {
  const j = base();
  j.expenses.push({ description: "Lešení navíc", qtyPlanned: q(1), unitPrice: kc(1_200), extra: true });
  const p = planVsActual(j);
  assert.equal(p.plan.costs.expenses, kc(500));
  assert.equal(p.actual.costs.expenses, kc(1_700));
  assert.equal(p.diff.profit, -kc(1_200));
  assert.equal(p.actual.missingActuals, 3, "dodatečný řádek se nepočítá jako chybějící");
  assert.equal(buildInvoice({ job: j, title: "x", supplier, customer, vatPayer: true }).total, p.plan.gross, "zákazník náklad neplatí");
});

test("skutečná spotřeba a čas: náklady i účtovaný materiál podle skutečnosti", () => {
  const j = base();
  j.materials[0]!.qtyActual = q(12);
  j.labor[0]!.qtyActual = q(3);
  j.expenses[0]!.qtyActual = q(2);
  const a = summarizeJob(j, "actual");
  assert.equal(a.costs.materials, kc(1_800));
  assert.equal(a.costs.labor, kc(7_500));
  assert.equal(a.costs.expenses, kc(1_000));
  assert.equal(a.revenue.materials, kc(2_400), "účtuje se skutečná spotřeba");
  assert.equal(a.missingActuals, 0);
  assert.equal(buildInvoice({ job: j, title: "x", supplier, customer, vatPayer: true }).total, a.gross);
});

test("marže a přirážka se liší: marže z ceny, přirážka z nákladů", () => {
  const j: Job = { ...base(), materials: [], labor: [], expenses: [{ description: "Náklad", qtyPlanned: q(1), unitPrice: kc(6_000) }] };
  const s = summarizeJob(j);
  assert.equal(s.profit, kc(4_000));
  assert.equal(s.marginBp, 4000, "marže 4 000 / 10 000 = 40 %");
  assert.equal(s.markupBp, 6667, "přirážka 4 000 / 6 000 = 66,67 %");
});

test("hraniční případy: nulové náklady → přirážka není, nulová cena → marže není, ztráta je záporná", () => {
  const noCost: Job = { ...base(), materials: [], labor: [], expenses: [] };
  assert.equal(summarizeJob(noCost).markupBp, null);
  const noPrice: Job = { ...base(), work: [], materials: [] };
  assert.equal(summarizeJob(noPrice).marginBp, null);
  const loss = base();
  loss.labor[0]!.qtyActual = q(6);
  const a = summarizeJob(loss, "actual");
  assert.ok(a.profit < 0);
  assert.ok((a.marginBp ?? 0) < 0);
  assert.equal(a.lowMargin, true);
});

test("sleva v % se počítá ze skutečné ceny včetně víceprací", () => {
  const j = { ...base(), discount: { kind: "percent" as const, bp: 1000 } };
  j.work.push({ description: "Vícepráce", qty: q(1), unit: "paušál", unitPrice: kc(1_000), extra: true });
  const a = summarizeJob(j, "actual");
  assert.equal(a.revenue.discount, kc(1_300));
  assert.equal(buildInvoice({ job: j, title: "x", supplier, customer, vatPayer: true }).total, a.gross);
});

test("účtenky přiřazené k zakázce: náklad jen ve skutečnosti, cena ani faktura se nemění", () => {
  const j = base();
  j.receipts = kc(1_200);
  const p = planVsActual(j);
  assert.equal(p.plan.costs.receipts, 0);
  assert.equal(p.actual.costs.receipts, kc(1_200));
  assert.equal(p.actual.costs.total, p.plan.costs.total + kc(1_200));
  assert.equal(p.diff.profit, -kc(1_200));
  assert.equal(p.actual.revenue.net, p.plan.revenue.net, "účtenky nejsou cena pro zákazníka");
  assert.equal(buildInvoice({ job: j, title: "x", supplier, customer, vatPayer: true }).total, p.actual.gross);
});
