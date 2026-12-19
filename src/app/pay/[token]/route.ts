import { randomBytes } from "node:crypto";
import { activeInvoiceProvider, readPayfast, readYoco } from "@/lib/payments/config";
import { invoicePayUrl, markInvoicePaid, readPayableInvoice, readPayToken, rememberCheckout } from "@/lib/payments/invoice-pay";
import { payfastForm, payfastProcessUrl } from "@/lib/payments/payfast";
import { payPageCsp, payPageHtml, type PayPage } from "@/lib/payments/pay-page";
import { createYocoCheckout, getYocoCheckout, YocoError } from "@/lib/payments/yoco";
import { getAppUrl } from "@/lib/utils/getAppUrl";

/* ------------------------------------------------------------------ */
/*  /pay/<token>: an invoice's Pay online link (lib/payments/          */
/*  invoice-pay). Public: the client has no account, and the signed    */
/*  token is the key. It sends them to the workspace's provider for    */
/*  what the invoice says is due; ?r=done and ?r=cancel are where the  */
/*  provider sends them back.                                          */
/* ------------------------------------------------------------------ */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

function page(p: PayPage, status = 200, formTo: string[] = []): Response {
  const nonce = randomBytes(16).toString("base64");
  return new Response(payPageHtml(p, nonce), {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": payPageCsp(nonce, formTo),
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
    },
  });
}

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ids = readPayToken(token);
  if (!ids) return page({ kind: "invalid" }, 404);
  const { orgId, invoiceId } = ids;
  const back = (r: string) => `${invoicePayUrl(orgId, invoiceId)}?r=${r}`;

  try {
    const inv = await readPayableInvoice(orgId, invoiceId);
    if (!inv) return page({ kind: "invalid" }, 404);
    const base = { company: inv.company, number: inv.number, amount: inv.amount };
    if (inv.state === "paid") return page({ kind: "paid", ...base });
    if (inv.state === "closed") return page({ kind: "closed", ...base });

    const provider = await activeInvoiceProvider(orgId);
    if (!provider) return page({ kind: "unavailable", ...base });
    const r = new URL(req.url).searchParams.get("r");

    if (r === "cancel") return page({ kind: "cancelled", ...base, retry: invoicePayUrl(orgId, invoiceId) });

    if (provider === "yoco") {
      const yoco = (await readYoco(orgId))!;
      if (r === "done") {
        // Back from Yoco: ask Yoco about this invoice's checkouts rather than take the return as proof.
        const ids = Array.isArray(inv.raw.checkouts) ? (inv.raw.checkouts as string[]).slice(-5) : [];
        for (const id of ids.reverse()) {
          const c = await getYocoCheckout(yoco.secretKey, id).catch(() => null);
          if (c?.status === "completed" && c.metadata?.invoice === invoiceId && c.amount === Math.round(inv.amount * 100)) {
            await markInvoicePaid(orgId, invoiceId, { provider: "yoco", reference: c.paymentId || c.id, amount: c.amount / 100 });
            return page({ kind: "paid", ...base });
          }
        }
        return page({ kind: "confirming", ...base });
      }
      const checkout = await createYocoCheckout(
        yoco.secretKey,
        {
          amountCents: Math.round(inv.amount * 100),
          successUrl: back("done"),
          cancelUrl: back("cancel"),
          failureUrl: back("cancel"),
          externalId: inv.number,
          metadata: { org: orgId, invoice: invoiceId, number: inv.number },
        },
        // One checkout per invoice and amount per 10 minutes: a double click does not make two.
        `${invoiceId}-${Math.round(inv.amount * 100)}-${Math.floor(Date.now() / 600_000)}`
      );
      await rememberCheckout(orgId, invoiceId, checkout.id);
      return Response.redirect(checkout.redirectUrl, 303);
    }

    // PayFast
    if (r === "done") return page({ kind: "confirming", ...base });
    const m = (await readPayfast(orgId))!;
    const fields = payfastForm(m, {
      amount: inv.amount,
      itemName: `Invoice ${inv.number}`,
      itemDescription: inv.company.name,
      mPaymentId: invoiceId,
      returnUrl: back("done"),
      cancelUrl: back("cancel"),
      notifyUrl: `${getAppUrl().replace(/\/+$/, "")}/api/pay/payfast?o=${encodeURIComponent(orgId)}`,
      email: inv.client.email,
      nameFirst: inv.client.contact.split(" ")[0] || "",
      custom: { custom_str1: orgId, custom_str2: invoiceId },
    });
    const action = payfastProcessUrl(m.sandbox);
    return page({ kind: "redirect-form", ...base, form: { action, fields, provider: "PayFast" } }, 200, [new URL(action).origin]);
  } catch (err) {
    console.error("[Pay] Could not start a payment:", err instanceof YocoError ? err.message : err);
    return page(
      { kind: "error", message: err instanceof YocoError && err.status === 400 ? err.message : "The payment page could not be opened. Try again in a moment.", retry: invoicePayUrl(orgId, invoiceId) },
      502
    );
  }
}
