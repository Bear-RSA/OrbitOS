import { deskJson, readJson, withDeskAdmin } from "@/lib/desk/http";
import { cleanCompany, cleanInvoice, invoiceHtml, invoiceProblems, invoiceTotals } from "@/lib/desk/invoice";
import { htmlToPdf } from "@/lib/desk/screenshot";

/* ------------------------------------------------------------------ */
/*  Invoices, drawn and printed                                        */
/*                                                                     */
/*  POST {invoice, company, format: "html"}  the page, for the preview */
/*  POST {invoice, company, format: "pdf"}   an A4 PDF, base64         */
/*                                                                     */
/*  Admins only, like the rest of the company's money. The desk sends  */
/*  data; the page is built and escaped here (lib/desk/invoice).       */
/* ------------------------------------------------------------------ */

export const maxDuration = 60;

export async function POST(req: Request) {
  return withDeskAdmin("Only an admin can make invoices", async () => {
    const b = await readJson(req);
    const inv = cleanInvoice(b.invoice);
    const co = cleanCompany(b.company);
    const html = invoiceHtml(inv, co);
    if (b.format !== "pdf") return deskJson({ html, totals: invoiceTotals(inv, co), problems: invoiceProblems(inv, co) });

    const problems = invoiceProblems(inv, co);
    if (problems.length) return deskJson({ error: problems.join(". ") }, 400);
    try {
      const pdf = await htmlToPdf(html);
      const name = `${co.name} ${co.vat ? "tax invoice" : "invoice"} ${inv.number}.pdf`.replace(/[^\w.\- ]+/g, "");
      return deskJson({ pdf: pdf.toString("base64"), name });
    } catch (err) {
      console.error("[Desk] Invoice PDF failed:", (err as Error)?.message);
      return deskJson({ error: "Could not make the PDF. Try again in a moment." }, 502);
    }
  });
}
