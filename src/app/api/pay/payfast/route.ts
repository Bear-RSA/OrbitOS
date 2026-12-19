import { resolve4 } from "node:dns/promises";
import { readPayfast } from "@/lib/payments/config";
import { markInvoicePaid, readPayableInvoice } from "@/lib/payments/invoice-pay";
import { amountMatches, fromPayfast, itnSignatureValid, parseItn, payfastConfirms } from "@/lib/payments/payfast";
import { DESK_ID } from "@/lib/desk/ops";

/* ------------------------------------------------------------------ */
/*  POST /api/pay/payfast?o=<org>: PayFast's ITN for an invoice paid   */
/*  from its Pay online link (app/pay/[token]).                        */
/*                                                                     */
/*  The four checks PayFast's docs ask for, with this workspace's own  */
/*  merchant account: the signature, that it came from PayFast, that   */
/*  amount_gross is what the invoice asks, and PayFast's own VALID.    */
/*  Only then is the invoice marked paid. PayFast retries anything     */
/*  that is not a 200, so a notice that fails a check still gets one   */
/*  once it is clearly not ours to act on.                             */
/* ------------------------------------------------------------------ */

export const maxDuration = 30;

const ok = () => new Response("OK", { status: 200 });

export async function POST(req: Request) {
  const orgId = new URL(req.url).searchParams.get("o") ?? "";
  const raw = await req.text();
  if (!/^[\w-]{1,128}$/.test(orgId)) return ok();

  try {
    const m = await readPayfast(orgId);
    if (!m) return ok();
    if (!itnSignatureValid(raw, m.passphrase)) {
      console.error("[Pay] PayFast ITN with a bad signature for", orgId);
      return new Response("Bad signature", { status: 400 });
    }
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "";
    if (!(await fromPayfast(ip, resolve4))) {
      console.error("[Pay] PayFast ITN from an address that is not PayFast's:", ip);
      return new Response("Not from PayFast", { status: 403 });
    }

    const { data, signed } = parseItn(raw);
    if (data.merchant_id !== m.merchantId) return ok();
    if (data.payment_status !== "COMPLETE") return ok();
    const invoiceId = data.m_payment_id;
    if (!DESK_ID.test(invoiceId ?? "") || (data.custom_str1 && data.custom_str1 !== orgId)) return ok();

    const inv = await readPayableInvoice(orgId, invoiceId);
    if (!inv || inv.state !== "payable") return ok();
    if (!amountMatches(inv.amount, data.amount_gross)) {
      console.error("[Pay] PayFast paid", data.amount_gross, "for invoice", inv.number, "which asks", inv.amount);
      return ok();
    }
    if (!(await payfastConfirms(signed, m.sandbox))) {
      console.error("[Pay] PayFast did not confirm the ITN for invoice", inv.number);
      return new Response("Not confirmed", { status: 400 });
    }

    await markInvoicePaid(orgId, invoiceId, {
      provider: "payfast",
      reference: `pf ${data.pf_payment_id || ""}`.trim(),
      amount: Number(data.amount_gross),
    });
    return ok();
  } catch (err) {
    console.error("[Pay] PayFast ITN failed:", err);
    // Not a 200: PayFast tries again later.
    return new Response("Error", { status: 500 });
  }
}
