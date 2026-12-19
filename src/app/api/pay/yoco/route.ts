import { readYoco } from "@/lib/payments/config";
import { markInvoicePaid, readPayableInvoice } from "@/lib/payments/invoice-pay";
import { getYocoCheckout, yocoEventCheckoutId, yocoSignatureValid } from "@/lib/payments/yoco";
import { DESK_ID } from "@/lib/desk/ops";

/* ------------------------------------------------------------------ */
/*  POST /api/pay/yoco?o=<org>: Yoco's webhook, registered on the      */
/*  workspace's account when its key is saved (actions/integrations).  */
/*                                                                     */
/*  The signature is checked with that webhook's own secret. Then the  */
/*  checkout is read back from Yoco with the workspace's key, and the  */
/*  invoice is marked paid only when Yoco says completed, for this     */
/*  workspace and invoice, at the amount the invoice asks.             */
/* ------------------------------------------------------------------ */

export const maxDuration = 30;

const ok = () => new Response(null, { status: 200 });

export async function POST(req: Request) {
  const orgId = new URL(req.url).searchParams.get("o") ?? "";
  const raw = await req.text();
  if (!/^[\w-]{1,128}$/.test(orgId)) return ok();

  try {
    const yoco = await readYoco(orgId);
    if (!yoco?.webhookSecret) return ok();
    const valid = yocoSignatureValid(
      { id: req.headers.get("webhook-id"), timestamp: req.headers.get("webhook-timestamp"), signature: req.headers.get("webhook-signature") },
      raw,
      yoco.webhookSecret
    );
    if (!valid) return new Response("Bad signature", { status: 400 });

    const event = JSON.parse(raw) as { type?: string; payload?: { metadata?: Record<string, unknown> } };
    if (event.type !== "payment.succeeded") return ok();

    // Where Yoco says the checkout is; failing that, the invoice we tagged it with.
    const meta = event.payload?.metadata ?? {};
    const tagged = typeof meta.invoice === "string" && DESK_ID.test(meta.invoice) ? meta.invoice : "";
    let candidates = [yocoEventCheckoutId(event)].filter(Boolean);
    if (!candidates.length && tagged) {
      const inv = await readPayableInvoice(orgId, tagged);
      candidates = Array.isArray(inv?.raw.checkouts) ? (inv!.raw.checkouts as string[]).slice(-5) : [];
    }

    for (const id of candidates) {
      const c = await getYocoCheckout(yoco.secretKey, id).catch(() => null);
      const invoiceId = typeof c?.metadata?.invoice === "string" ? c.metadata.invoice : "";
      if (!c || c.status !== "completed" || c.metadata?.org !== orgId || !DESK_ID.test(invoiceId)) continue;
      const inv = await readPayableInvoice(orgId, invoiceId);
      if (!inv || inv.state !== "payable" || c.amount !== Math.round(inv.amount * 100)) continue;
      await markInvoicePaid(orgId, invoiceId, { provider: "yoco", reference: c.paymentId || c.id, amount: c.amount / 100 });
      break;
    }
    return ok();
  } catch (err) {
    console.error("[Pay] Yoco webhook failed:", err);
    return new Response("Error", { status: 500 });
  }
}
