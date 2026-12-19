import { createHmac, timingSafeEqual } from "node:crypto";

/* ------------------------------------------------------------------ */
/*  Yoco: a client paying an invoice by card or Instant EFT            */
/*                                                                     */
/*  From developer.yoco.com (Checkout API), read on 19 Dec 2026:       */
/*    - POST payments.yoco.com/api/checkouts with the secret key as a  */
/*      bearer token; amount in cents, ZAR only, R2 at the least; it   */
/*      answers with an id and the redirectUrl to send the client to.  */
/*    - GET /api/checkouts/{id} gives its status: created, started,    */
/*      processing, completed or expired.                              */
/*    - POST /api/webhooks registers a webhook and returns its signing */
/*      secret once ("whsec_..."). Events are signed: HMAC-SHA256 of   */
/*      "{webhook-id}.{webhook-timestamp}.{raw body}" under the base64 */
/*      secret after "whsec_", base64, sent as "v1,<sig>" in the       */
/*      webhook-signature header. Up to 3 minutes of clock tolerance.  */
/*                                                                     */
/*  Orbit never trusts a webhook's word alone: it reads the checkout   */
/*  back with the workspace's key and marks the invoice paid only when */
/*  Yoco itself says completed, for the amount asked.                  */
/*                                                                     */
/*  No database code here: tested on its own (payments.test.ts).       */
/* ------------------------------------------------------------------ */

export const YOCO_API = "https://payments.yoco.com/api";
export const YOCO_MIN_CENTS = 200;
export const YOCO_TOLERANCE_S = 180;

export type YocoMode = "test" | "live";

/** Which kind of secret key this is, or null for something else. */
export function yocoKeyMode(key: string): YocoMode | null {
  if (/^sk_test_[\w-]{8,}$/.test(key)) return "test";
  if (/^sk_live_[\w-]{8,}$/.test(key)) return "live";
  return null;
}

export class YocoError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "YocoError";
    this.status = status;
  }
}

type Fetch = typeof fetch;

async function call<T>(key: string, method: "GET" | "POST", path: string, body: unknown, f: Fetch, extra: Record<string, string> = {}): Promise<T> {
  let res: Response;
  try {
    res = await f(`${YOCO_API}${path}`, {
      method,
      headers: { Authorization: `Bearer ${key}`, ...(body ? { "Content-Type": "application/json" } : {}), ...extra },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch {
    throw new YocoError("Could not reach Yoco", 0);
  }
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const why = typeof j.description === "string" ? j.description : typeof j.message === "string" ? j.message : `HTTP ${res.status}`;
    throw new YocoError(res.status === 401 || res.status === 403 ? "Yoco refused the secret key" : `Yoco: ${why}`, res.status);
  }
  return j as T;
}

export interface YocoCheckout {
  id: string;
  redirectUrl: string;
  status: string;
  amount: number;
  paymentId: string | null;
  metadata: Record<string, unknown>;
  processingMode?: YocoMode;
}

export async function createYocoCheckout(
  key: string,
  c: { amountCents: number; successUrl: string; cancelUrl: string; failureUrl: string; externalId: string; metadata: Record<string, string> },
  idempotencyKey: string,
  f: Fetch = fetch
): Promise<YocoCheckout> {
  if (!Number.isInteger(c.amountCents) || c.amountCents < YOCO_MIN_CENTS) throw new YocoError("Yoco takes payments of R2 or more", 400);
  return call<YocoCheckout>(
    key,
    "POST",
    "/checkouts",
    { amount: c.amountCents, currency: "ZAR", successUrl: c.successUrl, cancelUrl: c.cancelUrl, failureUrl: c.failureUrl, externalId: c.externalId, metadata: c.metadata },
    f,
    { "Idempotency-Key": idempotencyKey.slice(0, 100) }
  );
}

export const getYocoCheckout = (key: string, id: string, f: Fetch = fetch) =>
  call<YocoCheckout>(key, "GET", `/checkouts/${encodeURIComponent(id)}`, null, f);

/** Registers Orbit's webhook on the merchant's account. The secret comes back this once. */
export async function registerYocoWebhook(key: string, url: string, f: Fetch = fetch): Promise<{ id: string; secret: string }> {
  const j = await call<{ id?: string; secret?: string }>(key, "POST", "/webhooks", { name: "OrbitOS invoices", url, events: ["payment.succeeded"] }, f);
  if (!j.id || !j.secret) throw new YocoError("Yoco did not return the webhook's secret", 502);
  return { id: j.id, secret: j.secret };
}

/** Whether a webhook was signed with this secret, within the clock tolerance. */
export function yocoSignatureValid(
  h: { id: string | null; timestamp: string | null; signature: string | null },
  rawBody: string,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): boolean {
  if (!h.id || !h.timestamp || !h.signature || !secret.startsWith("whsec_")) return false;
  const ts = Number(h.timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > YOCO_TOLERANCE_S) return false;
  const key = Buffer.from(secret.slice("whsec_".length), "base64");
  const expected = createHmac("sha256", key).update(`${h.id}.${h.timestamp}.${rawBody}`).digest();
  return h.signature.split(" ").some((part) => {
    const [version, sig] = part.split(",");
    if (version !== "v1" || !sig) return false;
    const got = Buffer.from(sig, "base64");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

/** The checkout id a payment.succeeded event is about, where Yoco puts it. */
export function yocoEventCheckoutId(event: unknown): string {
  const p = (event as { payload?: { metadata?: Record<string, unknown> } })?.payload;
  const id = p?.metadata?.checkoutId;
  return typeof id === "string" ? id : "";
}
