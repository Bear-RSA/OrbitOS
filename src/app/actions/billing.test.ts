import { beforeEach, describe, expect, it, vi } from "vitest";

/* Plan checkout and cancelling: the server signs what is bought, and a
   cancel never moves a workspace to Free while PayFast keeps billing. */

const docs = new Map<string, Record<string, unknown>>();
const updates: { path: string; data: Record<string, unknown> }[] = [];
let cancelWorks = true;
const cancelled: string[] = [];

vi.mock("@/lib/internal-management/store", () => ({
  requireAdminTools: async () => ({ ok: true, uid: "u1", orgId: "org1" }),
}));
vi.mock("@/lib/telemetry", () => ({ logActivity: async () => undefined }));
vi.mock("@/lib/email/sendUpgradeRequest", () => ({ sendUpgradeRequest: async () => ({ success: true }) }));
vi.mock("@/lib/firebase/admin", () => ({
  adminDb: {
    collection: (c: string) => ({
      doc: (id = "newref0000001") => {
        const path = `${c}/${id}`;
        return {
          id,
          get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }),
          set: async (data: Record<string, unknown>) => void docs.set(path, data),
          update: async (data: Record<string, unknown>) => void updates.push({ path, data }),
        };
      },
    }),
  },
}));
vi.mock("@/lib/payments/payfast", async (orig) => ({
  ...(await orig<typeof import("@/lib/payments/payfast")>()),
  cancelPayfastSubscription: async (token: string) => {
    cancelled.push(token);
    return cancelWorks;
  },
}));

const { cancelSubscriptionAction, startPlanCheckoutAction } = await import("./billing");

beforeEach(() => {
  docs.clear();
  updates.length = 0;
  cancelled.length = 0;
  cancelWorks = true;
  process.env.PAYFAST_MERCHANT_ID = "10000100";
  process.env.PAYFAST_MERCHANT_KEY = "46f0cd694581a";
  process.env.PAYFAST_PASSPHRASE = "fake-passphrase";
  process.env.PAYFAST_SANDBOX = "true";
});

describe("startPlanCheckoutAction", () => {
  it("signs the price, plan, workspace and reference on the server", async () => {
    const res = await startPlanCheckoutAction("foundational");
    if (!res.success) throw new Error(res.error);
    const f = Object.fromEntries(res.fields);
    expect(res.action).toBe("https://sandbox.payfast.co.za/eng/process");
    expect(f).toMatchObject({
      amount: "539.00",
      recurring_amount: "539.00",
      frequency: "3",
      custom_str1: "org1",
      custom_str2: "foundational",
      custom_str3: "newref0000001",
      m_payment_id: "newref0000001",
    });
    expect(f.signature).toMatch(/^[0-9a-f]{32}$/);
    expect(docs.get("payfastCheckouts/newref0000001")).toMatchObject({ orgId: "org1", tier: "foundational" });
  });

  it("refuses plans not sold online, and says so when PayFast isn't configured", async () => {
    expect((await startPlanCheckoutAction("exploration")).success).toBe(false);
    delete process.env.PAYFAST_PASSPHRASE;
    const res = await startPlanCheckoutAction("foundational");
    expect(res.success).toBe(false);
  });
});

describe("cancelSubscriptionAction", () => {
  it("stops the billing at PayFast, then moves the workspace to Free", async () => {
    docs.set("organizations/org1", { subscription: { tier: "foundational", status: "active", payfastSubscriptionId: "tokA" } });
    expect((await cancelSubscriptionAction()).success).toBe(true);
    expect(cancelled).toEqual(["tokA"]);
    expect(updates[0].data["subscription.tier"]).toBe("exploration");
  });

  it("changes nothing when PayFast won't confirm the cancel", async () => {
    cancelWorks = false;
    docs.set("organizations/org1", { subscription: { tier: "foundational", status: "active", payfastSubscriptionId: "tokA" } });
    const res = await cancelSubscriptionAction();
    expect(res.success).toBe(false);
    // The billing panel shows this sentence as it is.
    expect(res.error).toMatch(/couldn't stop the billing at PayFast/i);
    expect(updates).toHaveLength(0);
  });

  it("a plan set by sales (no PayFast subscription) just moves to Free", async () => {
    docs.set("organizations/org1", { subscription: { tier: "business", status: "active" } });
    expect((await cancelSubscriptionAction()).success).toBe(true);
    expect(cancelled).toEqual([]);
  });
});
