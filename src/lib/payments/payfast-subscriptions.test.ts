import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { cancelPayfastSubscription, payfastApiSignature, payfastForm, payfastTimestamp, pfEncode } from "./payfast";

const md5 = (s: string) => createHash("md5").update(s).digest("hex");
const merchant = { merchantId: "10000100", merchantKey: "46f0cd694581a", passphrase: "jt7NOE43FZPn", sandbox: true };

describe("PayFast subscription checkout", () => {
  const form = payfastForm(merchant, {
    amount: 539,
    itemName: "OrbitOS Starter Plan",
    mPaymentId: "ref123",
    returnUrl: "https://www.orbit-os.co.za/admin",
    cancelUrl: "https://www.orbit-os.co.za/admin",
    notifyUrl: "https://www.orbit-os.co.za/api/payfast/webhook",
    custom: { custom_str1: "org1", custom_str2: "foundational", custom_str3: "ref123" },
    subscription: { frequency: 3, billingDate: "2026-12-23", recurringAmount: 539 },
  });
  const keys = form.map(([k]) => k);

  it("puts the subscription fields after the payment fields, then the signature", () => {
    expect(keys.slice(-6)).toEqual(["subscription_type", "billing_date", "recurring_amount", "frequency", "cycles", "signature"]);
    expect(keys.indexOf("custom_str3")).toBeLessThan(keys.indexOf("subscription_type"));
    expect(Object.fromEntries(form)).toMatchObject({ subscription_type: "1", recurring_amount: "539.00", frequency: "3", cycles: "0" });
  });

  it("signs the subscription fields with the rest", () => {
    const pairs = form.slice(0, -1).map(([k, v]) => `${k}=${pfEncode(v)}`).join("&");
    expect(form.at(-1)![1]).toBe(md5(`${pairs}&passphrase=${pfEncode(merchant.passphrase)}`));
  });

  it("an invoice checkout has no subscription fields", () => {
    const one = payfastForm(merchant, { amount: 10, itemName: "x", mPaymentId: "i", returnUrl: "r", cancelUrl: "c", notifyUrl: "n" });
    expect(one.map(([k]) => k)).not.toContain("subscription_type");
  });
});

describe("PayFast API", () => {
  it("signs every value and the passphrase, sorted by name", () => {
    const headers = { version: "v1", "merchant-id": "10000100", timestamp: "2026-12-23T10:00:00+00:00" };
    expect(payfastApiSignature(headers, "jt7NOE43FZPn")).toBe(
      md5("merchant-id=10000100&passphrase=jt7NOE43FZPn&timestamp=2026-12-23T10%3A00%3A00%2B00%3A00&version=v1")
    );
  });

  it("formats the timestamp as the API asks", () => {
    expect(payfastTimestamp(new Date(Date.UTC(2026, 11, 23, 10, 0, 0)))).toBe("2026-12-23T10:00:00+00:00");
  });

  it("cancels a subscription with a signed PUT, in sandbox with ?testing=true", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ code: 200, status: "success", data: { response: true } })));
    const now = new Date(Date.UTC(2026, 11, 23, 10, 0, 0));
    expect(await cancelPayfastSubscription("dc0521d3-55fe-269b", merchant, f as never, now)).toBe(true);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.payfast.co.za/subscriptions/dc0521d3-55fe-269b/cancel?testing=true");
    expect(init.method).toBe("PUT");
    const h = init.headers as Record<string, string>;
    expect(h).toMatchObject({ "merchant-id": "10000100", version: "v1", timestamp: "2026-12-23T10:00:00+00:00" });
    expect(h.signature).toBe(payfastApiSignature({ "merchant-id": "10000100", timestamp: h.timestamp, version: "v1" }, merchant.passphrase));
  });

  it("is false when PayFast refuses or can't be reached, and refuses a bad token", async () => {
    const refused = vi.fn(async () => new Response(JSON.stringify({ code: 401, status: "failed", data: { response: "Unauthorized" } }), { status: 401 }));
    expect(await cancelPayfastSubscription("tok", merchant, refused as never)).toBe(false);
    const down = vi.fn(async () => {
      throw new Error("offline");
    });
    expect(await cancelPayfastSubscription("tok", merchant, down as never)).toBe(false);
    expect(await cancelPayfastSubscription("../../x", merchant, refused as never)).toBe(false);
  });
});
