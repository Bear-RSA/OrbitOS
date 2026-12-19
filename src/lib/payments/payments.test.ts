import { createHash, createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  amountMatches,
  fromPayfast,
  itnSignatureValid,
  parseItn,
  payfastConfirms,
  payfastForm,
  pfEncode,
  PAYFAST_FIELD_ORDER,
} from "./payfast";
import { createYocoCheckout, registerYocoWebhook, YOCO_API, yocoEventCheckoutId, yocoKeyMode, yocoSignatureValid } from "./yoco";
import { payToken, readPayToken } from "./pay-token";
import { payPageCsp, payPageHtml } from "./pay-page";
import { isPublicPath } from "@/lib/auth/public-routes";

const md5 = (s: string) => createHash("md5").update(s).digest("hex");
const merchant = { merchantId: "10000100", merchantKey: "46f0cd694581a", passphrase: "jt7NOE43FZPn", sandbox: true };

describe("PayFast checkout", () => {
  const form = payfastForm(merchant, {
    amount: 1250,
    itemName: "Invoice INV-0007",
    itemDescription: "MiraiStack",
    mPaymentId: "inv-abc",
    returnUrl: "https://www.orbit-os.co.za/pay/t?r=done",
    cancelUrl: "https://www.orbit-os.co.za/pay/t?r=cancel",
    notifyUrl: "https://www.orbit-os.co.za/api/pay/payfast?o=org1",
    email: "not an email",
    nameFirst: "Thandi",
    custom: { custom_str1: "org1", custom_str2: "inv-abc" },
  });
  const keys = form.map(([k]) => k);

  it("lists the fields in PayFast's order, leaves out blanks, and signs last", () => {
    expect(keys.at(-1)).toBe("signature");
    const order = keys.slice(0, -1).map((k) => PAYFAST_FIELD_ORDER.indexOf(k as (typeof PAYFAST_FIELD_ORDER)[number]));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(keys).not.toContain("email_address");
    expect(Object.fromEntries(form).amount).toBe("1250.00");
  });

  it("signs the MD5 of the encoded fields with the passphrase on the end", () => {
    const pairs = form.slice(0, -1).map(([k, v]) => `${k}=${pfEncode(v)}`).join("&");
    expect(form.at(-1)![1]).toBe(md5(`${pairs}&passphrase=${pfEncode(merchant.passphrase)}`));
  });

  it("encodes as PHP does: upper-case hex, spaces as +", () => {
    expect(pfEncode("Invoice INV-0007")).toBe("Invoice+INV-0007");
    expect(pfEncode("https://a.b/c?d=e")).toBe("https%3A%2F%2Fa.b%2Fc%3Fd%3De");
    expect(pfEncode("it's (ok)*~!")).toBe("it%27s+%28ok%29%2A%7E%21");
  });
});

describe("PayFast ITN", () => {
  const fields: [string, string][] = [
    ["m_payment_id", "inv-abc"],
    ["pf_payment_id", "1089250"],
    ["payment_status", "COMPLETE"],
    ["item_name", "Invoice INV-0007"],
    ["item_description", ""],
    ["amount_gross", "1250.00"],
    ["amount_fee", "-28.75"],
    ["amount_net", "1221.25"],
    ["custom_str1", "org1"],
    ["merchant_id", "10000100"],
  ];
  const signed = fields.map(([k, v]) => `${k}=${pfEncode(v)}`).join("&");
  const body = (sig: string) => `${new URLSearchParams(fields).toString()}&signature=${sig}`;
  const goodSig = md5(`${signed}&passphrase=${pfEncode(merchant.passphrase)}`);

  it("is signed over every field as posted, blanks included, up to the signature", () => {
    const { data, signed: s } = parseItn(body(goodSig));
    expect(s).toBe(signed);
    expect(data.payment_status).toBe("COMPLETE");
    expect(itnSignatureValid(body(goodSig), merchant.passphrase)).toBe(true);
  });

  it("refuses an altered amount or the wrong passphrase", () => {
    expect(itnSignatureValid(body(goodSig).replace("amount_gross=1250.00", "amount_gross=1.00"), merchant.passphrase)).toBe(false);
    expect(itnSignatureValid(body(goodSig), "another")).toBe(false);
    expect(itnSignatureValid(new URLSearchParams(fields).toString(), merchant.passphrase)).toBe(false);
  });

  it("checks the amount to the cent", () => {
    expect(amountMatches(1250, "1250.00")).toBe(true);
    expect(amountMatches(1250, "1249.00")).toBe(false);
    expect(amountMatches(1250, undefined)).toBe(false);
  });

  it("asks PayFast itself, and believes only VALID", async () => {
    const say = (text: string) => vi.fn(async () => new Response(text)) as unknown as typeof fetch;
    await expect(payfastConfirms(signed, true, say("VALID"))).resolves.toBe(true);
    await expect(payfastConfirms(signed, true, say("INVALID"))).resolves.toBe(false);
    const down = vi.fn(async () => {
      throw new TypeError("down");
    }) as unknown as typeof fetch;
    await expect(payfastConfirms(signed, true, down)).resolves.toBe(false);
  });

  it("knows PayFast's addresses from their hosts", async () => {
    const resolve = async (h: string) => (h === "w1w.payfast.co.za" ? ["144.126.193.139"] : ["197.97.145.144"]);
    await expect(fromPayfast("144.126.193.139", resolve)).resolves.toBe(true);
    await expect(fromPayfast("8.8.8.8", resolve)).resolves.toBe(false);
    await expect(fromPayfast("", resolve)).resolves.toBe(false);
  });
});

describe("Yoco", () => {
  it("tells test keys from live ones", () => {
    expect(yocoKeyMode("sk_" + "test_" + "fakekey-for-tests")).toBe("test");
    expect(yocoKeyMode("sk_" + "live_" + "fakekey-for-tests")).toBe("live");
    expect(yocoKeyMode("pk_test_abc12345")).toBeNull();
  });

  it("makes a checkout in cents, ZAR, with the idempotency key", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const f = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ id: "ch_1", redirectUrl: "https://c.yoco.com/checkout/ch_1", status: "created", amount: 125000, metadata: {} }));
    }) as unknown as typeof fetch;
    const c = await createYocoCheckout(
      "sk_test_x1234567",
      { amountCents: 125000, successUrl: "s", cancelUrl: "c", failureUrl: "f", externalId: "INV-0007", metadata: { org: "o", invoice: "i" } },
      "inv-1",
      f
    );
    expect(c.redirectUrl).toContain("c.yoco.com");
    expect(calls[0].url).toBe(`${YOCO_API}/checkouts`);
    const h = calls[0].init.headers as Record<string, string>;
    expect(h.Authorization).toBe("Bearer sk_test_x1234567");
    expect(h["Idempotency-Key"]).toBe("inv-1");
    expect(JSON.parse(String(calls[0].init.body))).toMatchObject({ amount: 125000, currency: "ZAR", metadata: { org: "o", invoice: "i" } });
  });

  it("will not ask for less than R2", async () => {
    const f = vi.fn() as unknown as typeof fetch;
    await expect(createYocoCheckout("sk_test_x1234567", { amountCents: 150, successUrl: "", cancelUrl: "", failureUrl: "", externalId: "", metadata: {} }, "k", f)).rejects.toThrow(/R2/);
    expect(f).not.toHaveBeenCalled();
  });

  it("says plainly when Yoco refuses the key", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 401 })) as unknown as typeof fetch;
    await expect(registerYocoWebhook("sk_test_x1234567", "https://x/api/pay/yoco", f)).rejects.toThrow("Yoco refused the secret key");
  });

  describe("webhook signatures", () => {
    const secret = "whsec_" + Buffer.from("orbit-test-secret-0123456789").toString("base64");
    const body = JSON.stringify({ type: "payment.succeeded", payload: { metadata: { checkoutId: "ch_1" } } });
    const now = 1_797_700_000;
    const sig = (id: string, ts: string, b: string) =>
      "v1," + createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(`${id}.${ts}.${b}`).digest("base64");

    it("accepts Yoco's signature, among several", () => {
      const h = { id: "msg_1", timestamp: String(now), signature: `v1,bm9wZQ== ${sig("msg_1", String(now), body)}` };
      expect(yocoSignatureValid(h, body, secret, now)).toBe(true);
      expect(yocoEventCheckoutId(JSON.parse(body))).toBe("ch_1");
    });

    it("refuses a changed body, an old timestamp, or a missing header", () => {
      const h = { id: "msg_1", timestamp: String(now), signature: sig("msg_1", String(now), body) };
      expect(yocoSignatureValid(h, body.replace("ch_1", "ch_2"), secret, now)).toBe(false);
      expect(yocoSignatureValid(h, body, secret, now + 400)).toBe(false);
      expect(yocoSignatureValid({ ...h, id: null }, body, secret, now)).toBe(false);
      expect(yocoSignatureValid(h, body, "not-a-whsec", now)).toBe(false);
    });
  });
});

describe("the Pay online link", () => {
  beforeEach(() => vi.stubEnv("CALENDAR_FEED_SECRET", "s".repeat(40)));
  afterEach(() => vi.unstubAllEnvs());

  it("opens only for the invoice it was made for", () => {
    const t = payToken("org1", "inv-abc");
    expect(readPayToken(t)).toEqual({ orgId: "org1", invoiceId: "inv-abc" });
    const [o, , s] = t.split(".");
    expect(readPayToken(`${o}.inv-other.${s}`)).toBeNull();
    expect(readPayToken(`${t}.x`)).toBeNull();
    expect(readPayToken("org1.inv-abc.AAAAAAAAAAAAAAAAAAAAAA")).toBeNull();
  });

  it("is reachable without signing in, and only in its own shape", () => {
    expect(isPublicPath(`/pay/${payToken("org1", "inv-abc")}`)).toBe(true);
    expect(isPublicPath("/pay/anything")).toBe(false);
  });
});

describe("the payment page", () => {
  it("posts the signed form to PayFast with its one script, everything escaped", () => {
    const html = payPageHtml(
      {
        kind: "redirect-form",
        number: "INV-<7>",
        amount: 1250,
        form: { action: "https://sandbox.payfast.co.za/eng/process", fields: [["item_name", 'Invoice "7"']], provider: "PayFast" },
      },
      "n0nce"
    );
    expect(html).toContain('action="https://sandbox.payfast.co.za/eng/process"');
    expect(html).toContain("Invoice &quot;7&quot;");
    expect(html).toContain("INV-&lt;7&gt;");
    expect(html).toContain('<script nonce="n0nce">');
    expect(payPageCsp("n0nce", ["https://sandbox.payfast.co.za"])).toContain("form-action https://sandbox.payfast.co.za");
    expect(payPageCsp("n0nce")).toContain("form-action 'none'");
  });

  it("offers bank details when paying online is not possible", () => {
    const html = payPageHtml(
      { kind: "unavailable", number: "INV-1", amount: 10, company: { name: "MiraiStack", bank: "FNB", account: "62001234567", branch: "250655", holder: "" } as never },
      "n"
    );
    expect(html).toContain("62001234567");
    expect(html).not.toContain("<script");
  });
});
