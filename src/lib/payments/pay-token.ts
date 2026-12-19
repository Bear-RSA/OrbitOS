import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { DESK_ID } from "@/lib/desk/ops";

/* ------------------------------------------------------------------ */
/*  The key in an invoice's Pay online link: <org>.<invoice>.<sig>.    */
/*  The signature is an HMAC of the two ids, under a key derived from  */
/*  CALENDAR_FEED_SECRET with its own label, so only the server can    */
/*  make a link for an invoice. No database code here: it is tested    */
/*  on its own (payments.test.ts).                                     */
/* ------------------------------------------------------------------ */

function key(): Buffer {
  const value = process.env.CALENDAR_FEED_SECRET;
  if (!value || value.length < 32) throw new Error("CALENDAR_FEED_SECRET is missing or too short.");
  return createHash("sha256").update(`invoice-pay:${value}`).digest();
}

const ORG = /^[\w-]{1,128}$/;
const sign = (orgId: string, invoiceId: string) =>
  createHmac("sha256", key()).update(`${orgId}:${invoiceId}`).digest("base64url").slice(0, 22);

export function payToken(orgId: string, invoiceId: string): string {
  return `${orgId}.${invoiceId}.${sign(orgId, invoiceId)}`;
}

/** The ids a pay link stands for, or null when it was not made here. */
export function readPayToken(token: string): { orgId: string; invoiceId: string } | null {
  const [orgId, invoiceId, sig, extra] = String(token ?? "").split(".");
  if (extra !== undefined || !ORG.test(orgId ?? "") || !DESK_ID.test(invoiceId ?? "") || !/^[\w-]{22}$/.test(sig ?? "")) return null;
  const want = Buffer.from(sign(orgId, invoiceId));
  const got = Buffer.from(sig);
  return got.length === want.length && timingSafeEqual(got, want) ? { orgId, invoiceId } : null;
}
