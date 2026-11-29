import { requireStaff } from "@/lib/data";
import { loadBillingInvoice } from "@/lib/billing-invoice";
import { renderBillingInvoicePdf } from "@/lib/billing-invoice-pdf";
import { currentOrigin } from "@/lib/origin";

/** Stažení zálohové faktury za předplatné jako PDF. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) return new Response("Nenalezeno", { status: 404 });
  const company = await requireStaff();
  const inv = await loadBillingInvoice(company.id, Number(id));
  if (!inv) return new Response("Nenalezeno", { status: 404 });
  const pdf = await renderBillingInvoicePdf(inv, await currentOrigin());
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="faktura-iremeslo-${inv.vs}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
