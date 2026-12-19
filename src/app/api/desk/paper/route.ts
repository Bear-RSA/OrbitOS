import { deskJson, readJson, withDeskAdmin } from "@/lib/desk/http";
import { cleanCompany } from "@/lib/desk/invoice";
import { cleanPayslip, payslipHtml, payslipProblems, payslipTotals } from "@/lib/desk/payslip";
import { cleanReceipt, receiptHtml, receiptProblems } from "@/lib/desk/receipt";
import { htmlToPdf } from "@/lib/desk/screenshot";
import { previewLook } from "@/lib/desk/paper-look";
import { readPaperLook } from "@/lib/desk/store";

/* ------------------------------------------------------------------ */
/*  Payslips and receipts, drawn and printed                           */
/*                                                                     */
/*  POST {kind: "payslip" | "receipt", doc, company, format}           */
/*    format "html": the page, for the desk's preview                  */
/*    format "pdf":  an A4 PDF, base64                                 */
/*                                                                     */
/*  Admins only, like invoices and the rest of the company's money.    */
/*  Drawn in the company's branding (Settings, Branding); a preview    */
/*  may send {look} to show branding that is not saved yet.            */
/*  The desk sends data; the page is built and escaped here.           */
/* ------------------------------------------------------------------ */

export const maxDuration = 60;

export async function POST(req: Request) {
  return withDeskAdmin("Only an admin can make payslips and receipts", async (caller) => {
    const b = await readJson(req);
    const co = cleanCompany(b.company, previewLook(b, await readPaperLook(caller.orgId)));
    let html: string;
    let problems: string[];
    let name: string;
    let extra: Record<string, unknown> = {};
    if (b.kind === "payslip") {
      const p = cleanPayslip(b.doc);
      html = payslipHtml(p, co);
      problems = payslipProblems(p);
      name = `${co.name} payslip ${p.employee.name} ${p.period}.pdf`;
      extra = { totals: payslipTotals(p) };
    } else if (b.kind === "receipt") {
      const r = cleanReceipt(b.doc);
      html = receiptHtml(r, co);
      problems = receiptProblems(r);
      name = `${co.name} receipt ${r.number}.pdf`;
    } else {
      return deskJson({ error: "Unknown document" }, 400);
    }

    if (b.format !== "pdf") return deskJson({ html, problems, ...extra });
    if (problems.length) return deskJson({ error: problems.join(". ") }, 400);
    try {
      const pdf = await htmlToPdf(html);
      return deskJson({ pdf: pdf.toString("base64"), name: name.replace(/[^\w.\- ]+/g, "") });
    } catch (err) {
      console.error("[Desk] Paper PDF failed:", (err as Error)?.message);
      return deskJson({ error: "Could not make the PDF. Try again in a moment." }, 502);
    }
  });
}
