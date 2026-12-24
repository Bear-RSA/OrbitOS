import { createHash } from "node:crypto";

/* ------------------------------------------------------------------ */
/*  PayFast: a client paying an invoice                                */
/*                                                                     */
/*  From developers.payfast.co.za/docs ("Custom Payment Integration"), */
/*  read on 19 Dec 2026:                                               */
/*    - the checkout is a form POSTed to /eng/process;                 */
/*    - its signature is the MD5 of the non-blank fields, in the order */
/*      the docs list them (not alphabetical), URL-encoded with upper  */
/*      case hex and spaces as "+", then &passphrase=...;              */
/*    - the ITN (payment notification) is signed over every field it   */
/*      posts, in the order posted, up to the signature;               */
/*    - before trusting an ITN: the signature, that it came from one   */
/*      of PayFast's hosts, that amount_gross is what was asked, and   */
/*      PayFast's own answer to /eng/query/validate, which is "VALID". */
/*                                                                     */
/*  Orbit's own subscription billing (app/api/payfast/webhook) is a    */
/*  separate, older integration with Orbit's keys; this one uses each  */
/*  workspace's own merchant account (lib/payments/config).            */
/*                                                                     */
/*  No database code here: tested on its own (payments.test.ts).       */
/* ------------------------------------------------------------------ */

export const PAYFAST_HOSTS = ["www.payfast.co.za", "w1w.payfast.co.za", "w2w.payfast.co.za", "sandbox.payfast.co.za"];

const host = (sandbox: boolean) => (sandbox ? "sandbox.payfast.co.za" : "www.payfast.co.za");
export const payfastProcessUrl = (sandbox: boolean) => `https://${host(sandbox)}/eng/process`;
export const payfastValidateUrl = (sandbox: boolean) => `https://${host(sandbox)}/eng/query/validate`;

/** The checkout fields, in the order PayFast signs them. */
export const PAYFAST_FIELD_ORDER = [
  "merchant_id",
  "merchant_key",
  "return_url",
  "cancel_url",
  "notify_url",
  "fica_idnumber",
  "name_first",
  "name_last",
  "email_address",
  "cell_number",
  "m_payment_id",
  "amount",
  "item_name",
  "item_description",
  "custom_int1",
  "custom_int2",
  "custom_int3",
  "custom_int4",
  "custom_int5",
  "custom_str1",
  "custom_str2",
  "custom_str3",
  "custom_str4",
  "custom_str5",
  "email_confirmation",
  "confirmation_address",
  "payment_method",
  // Recurring billing, after the payment fields as the docs list them
  // (developers.payfast.co.za/docs, "Subscriptions", read 23 Dec 2026).
  "subscription_type",
  "billing_date",
  "recurring_amount",
  "frequency",
  "cycles",
  "subscription_notify_email",
  "subscription_notify_webhook",
  "subscription_notify_buyer",
] as const;

/** URL-encoding as PHP's urlencode does it, which is what PayFast hashes: upper-case hex, spaces as "+". */
export function pfEncode(v: string): string {
  return encodeURIComponent(v)
    .replace(/[!'()*~]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase())
    .replace(/%20/g, "+");
}

const md5 = (s: string) => createHash("md5").update(s).digest("hex");

const withPassphrase = (s: string, passphrase: string) =>
  passphrase.trim() ? `${s}&passphrase=${pfEncode(passphrase.trim())}` : s;

export interface PayfastMerchant {
  merchantId: string;
  merchantKey: string;
  passphrase: string;
  sandbox: boolean;
}

export interface PayfastCheckout {
  amount: number;
  itemName: string;
  itemDescription?: string;
  mPaymentId: string;
  returnUrl: string;
  cancelUrl: string;
  notifyUrl: string;
  email?: string;
  nameFirst?: string;
  custom?: Partial<Record<"custom_str1" | "custom_str2" | "custom_str3", string>>;
  /** A subscription: billed again every month (3) or year (6), until cancelled. */
  subscription?: { frequency: 3 | 6; billingDate: string; recurringAmount: number };
}

/** The checkout form's fields, in order and signed. Post them to payfastProcessUrl. */
export function payfastForm(m: PayfastMerchant, c: PayfastCheckout): [string, string][] {
  const values: Record<string, string> = {
    merchant_id: m.merchantId,
    merchant_key: m.merchantKey,
    return_url: c.returnUrl,
    cancel_url: c.cancelUrl,
    notify_url: c.notifyUrl,
    name_first: (c.nameFirst ?? "").slice(0, 100),
    email_address: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email ?? "") ? String(c.email).slice(0, 100) : "",
    m_payment_id: c.mPaymentId.slice(0, 100),
    amount: c.amount.toFixed(2),
    item_name: c.itemName.slice(0, 100),
    item_description: (c.itemDescription ?? "").slice(0, 255),
    ...Object.fromEntries(Object.entries(c.custom ?? {}).map(([k, v]) => [k, String(v ?? "").slice(0, 255)])),
    ...(c.subscription
      ? {
          subscription_type: "1",
          billing_date: c.subscription.billingDate,
          recurring_amount: c.subscription.recurringAmount.toFixed(2),
          frequency: String(c.subscription.frequency),
          cycles: "0",
        }
      : {}),
  };
  const fields = PAYFAST_FIELD_ORDER.filter((k) => String(values[k] ?? "").trim() !== "").map(
    (k) => [k, String(values[k]).trim()] as [string, string]
  );
  const signature = md5(withPassphrase(fields.map(([k, v]) => `${k}=${pfEncode(v)}`).join("&"), m.passphrase));
  return [...fields, ["signature", signature]];
}

/** The ITN's fields as posted, in order, and the string PayFast signed (everything before `signature`). */
export function parseItn(rawBody: string): { data: Record<string, string>; signed: string } {
  const data: Record<string, string> = {};
  const parts: string[] = [];
  let reachedSignature = false;
  for (const [k, v] of new URLSearchParams(rawBody)) {
    data[k] = v;
    if (k === "signature") reachedSignature = true;
    if (!reachedSignature) parts.push(`${k}=${pfEncode(v)}`);
  }
  return { data, signed: parts.join("&") };
}

/** Whether the ITN carries the signature this merchant's passphrase gives. */
export function itnSignatureValid(rawBody: string, passphrase: string): boolean {
  const { data, signed } = parseItn(rawBody);
  return Boolean(data.signature) && md5(withPassphrase(signed, passphrase)) === data.signature.toLowerCase();
}

/** The amount paid matches what was asked, to the cent. */
export const amountMatches = (expected: number, gross: unknown) => Math.abs(expected - Number(gross)) <= 0.01;

/** PayFast's own confirmation of an ITN: post back what was signed; "VALID" means it is theirs. */
export async function payfastConfirms(signed: string, sandbox: boolean, f: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await f(payfastValidateUrl(sandbox), {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: signed,
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    return (await res.text()).trim() === "VALID";
  } catch {
    return false;
  }
}

/** Whether an address is one of PayFast's: their hosts resolved now, as their docs do it. */
export async function fromPayfast(ip: string, resolve: (host: string) => Promise<string[]>): Promise<boolean> {
  if (!ip) return false;
  const lists = await Promise.all(PAYFAST_HOSTS.map((h) => resolve(h).catch(() => [] as string[])));
  return lists.some((l) => l.includes(ip));
}

/* ------------------------------------------------------------------ */
/*  PayFast's API (developers.payfast.co.za/api, read 23 Dec 2026)      */
/*                                                                     */
/*  Signed differently from the checkout: every header, body and query */
/*  value plus the passphrase, sorted alphabetically by name, URL-     */
/*  encoded as PHP's http_build_query does, joined with "&", MD5'd.    */
/*  Sandbox calls go to the same host with ?testing=true, which is     */
/*  left out of the signature.                                         */
/* ------------------------------------------------------------------ */

/** The API's signature over these values (passphrase included, sorted by name). */
export function payfastApiSignature(values: Record<string, string>, passphrase: string): string {
  const all: Record<string, string> = { ...values };
  if (passphrase.trim()) all.passphrase = passphrase.trim();
  const line = Object.keys(all)
    .filter((k) => all[k] !== "")
    .sort()
    .map((k) => `${k}=${pfEncode(all[k])}`)
    .join("&");
  return md5(line);
}

/** "YYYY-MM-DDTHH:MM:SS+00:00", the timestamp the API asks for. */
export const payfastTimestamp = (now = new Date()) => now.toISOString().slice(0, 19) + "+00:00";

/**
 * Stops a subscription at PayFast for good. True only when PayFast says
 * it is cancelled; a subscription that is already cancelled counts too,
 * since there is nothing left to bill.
 */
export async function cancelPayfastSubscription(
  token: string,
  m: PayfastMerchant,
  f: typeof fetch = fetch,
  now = new Date()
): Promise<boolean> {
  if (!/^[\w-]{1,64}$/.test(token)) return false;
  const headers = { "merchant-id": m.merchantId, timestamp: payfastTimestamp(now), version: "v1" };
  const url = `https://api.payfast.co.za/subscriptions/${encodeURIComponent(token)}/cancel${m.sandbox ? "?testing=true" : ""}`;
  try {
    const res = await f(url, {
      method: "PUT",
      headers: { ...headers, signature: payfastApiSignature(headers, m.passphrase) },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => null)) as { status?: string; data?: { response?: unknown; message?: string } } | null;
    if (res.ok && body?.status === "success") return true;
    // Already cancelled: the goal (no more billing) holds.
    return /already cancel/i.test(String(body?.data?.message ?? body?.data?.response ?? ""));
  } catch {
    return false;
  }
}

/** Orbit's own merchant account, for plan subscriptions; null until it is configured. */
export function orbitPayfast(): PayfastMerchant | null {
  const merchantId = (process.env.PAYFAST_MERCHANT_ID || "").trim();
  const merchantKey = (process.env.PAYFAST_MERCHANT_KEY || "").trim();
  const passphrase = (process.env.PAYFAST_PASSPHRASE || "").trim();
  if (!merchantId || !merchantKey || !passphrase) return null;
  return { merchantId, merchantKey, passphrase, sandbox: process.env.PAYFAST_SANDBOX === "true" };
}
