import { deskJson, readJson, withDeskAdmin } from "@/lib/desk/http";
import { cleanCompany, cleanInvoice, invoiceHtml, invoiceProblems, invoiceTotals } from "@/lib/desk/invoice";
import { previewLook } from "@/lib/desk/paper-look";
import { readPaperLook } from "@/lib/desk/store";
import { htmlToPdf } from "@/lib/desk/screenshot";
import { DESK_ID } from "@/lib/desk/ops";
import { activeInvoiceProvider } from "@/lib/payments/config";
import { invoicePayUrl } from "@/lib/payments/invoice-pay";

/* ------------------------------------------------------------------ */
/*  Invoices, drawn and printed                                        */
/*                                                                     */
/*  POST {invoice, company, format: "html"}  the page, for the preview */
/*  POST {invoice, company, format: "pdf"}   an A4 PDF, base64         */
/*                                                                     */
/*  Admins only, like the rest of the company's money. The desk sends  */
/*  data; the page is built and escaped here (lib/desk/invoice).       */
/*                                                                     */
/*  While the workspace takes invoice payments online (Settings,       */
/*  Integrations), a saved invoice's Pay online link is its own signed */
/*  /pay link, in place of a fixed one, and comes back as payUrl for   */
/*  the email the desk writes.                                         */
/* ------------------------------------------------------------------ */

export const maxDuration = 60;

export async function POST(req: Request) {
  return withDeskAdmin("Only an admin can make invoices", async (caller) => {
    const b = await readJson(req);
    const inv = cleanInvoice(b.invoice);
    const co = cleanCompany(b.company, previewLook(b, await readPaperLook(caller.orgId)));
    const id = String((b.invoice as Record<string, unknown> | undefined)?.id ?? "");
    const payUrl = DESK_ID.test(id) && (await activeInvoiceProvider(caller.orgId).catch(() => null)) ? invoicePayUrl(caller.orgId, id) : "";
    if (payUrl) co.payLink = payUrl;
    const html = invoiceHtml(inv, co);
    if (b.format !== "pdf") return deskJson({ html, payUrl, totals: invoiceTotals(inv, co), problems: invoiceProblems(inv, co) });

    const problems = invoiceProblems(inv, co);
    if (problems.length) return deskJson({ error: problems.join(". ") }, 400);
    try {
      const pdf = await htmlToPdf(html);
      const name = `${co.name} ${co.vat ? "tax invoice" : "invoice"} ${inv.number}.pdf`.replace(/[^\w.\- ]+/g, "");
      return deskJson({ pdf: pdf.toString("base64"), name, payUrl });
    } catch (err) {
      console.error("[Desk] Invoice PDF failed:", (err as Error)?.message);
      return deskJson({ error: "Could not make the PDF. Try again in a moment." }, 502);
    }
  });
}
