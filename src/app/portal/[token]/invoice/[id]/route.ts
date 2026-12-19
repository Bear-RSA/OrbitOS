import { NextResponse } from "next/server";
import { cleanCompany, cleanInvoice, invoiceHtml } from "@/lib/desk/invoice";
import { DESK_ID } from "@/lib/desk/ops";
import { portalGone } from "@/lib/desk/portal-page";
import { openPortal, readPortal } from "@/lib/desk/portal-store";

/* ------------------------------------------------------------------ */
/*  /portal/<token>/invoice/<id>: one of the client's invoices         */
/*                                                                     */
/*  The same page the desk previews and prints (lib/desk/invoice), so  */
/*  the client sees exactly what they were sent. Only invoices the     */
/*  portal lists are served: their own, sent or paid.                  */
/* ------------------------------------------------------------------ */

const html = (body: string, status = 200) =>
  new NextResponse(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; frame-ancestors 'none'",
    },
  });

export async function GET(_req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  try {
    const open = await openPortal(token);
    if (!open || !DESK_ID.test(id)) return html(portalGone(), 404);
    const { view, invoices, company, look, accounts } = await readPortal(open.orgId, open.lead);
    const listed = view.invoices.find((x) => x.id === id);
    const raw = invoices.find((x) => x.id === id);
    if (!listed || !raw) return html(portalGone(), 404);
    const co = cleanCompany(raw.co && typeof raw.co === "object" ? raw.co : company, look);
    // The same Pay online link the portal lists: the invoice's own signed one while payments are online.
    if (listed.payLink) co.payLink = listed.payLink;
    // Questions about an invoice go to the accounts address as it stands now.
    if (accounts) co.email = accounts;
    return html(invoiceHtml(cleanInvoice(raw), co));
  } catch (err) {
    console.error("[Portal] Could not show an invoice:", err);
    return new NextResponse("Could not load this invoice.", { status: 500, headers: { "Content-Type": "text/plain" } });
  }
}
