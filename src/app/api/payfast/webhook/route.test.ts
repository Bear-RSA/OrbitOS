import { beforeEach, describe, expect, it, vi } from "vitest";

/* The webhook's own decisions, with PayFast's checks (signature, address,
   validate call) passing: which payments may change a workspace's plan,
   and which cancels may end it. */

const docs = new Map<string, Record<string, unknown>>();
const updates: { path: string; data: Record<string, unknown> }[] = [];
const cancelled: string[] = [];
let cancelWorks = true;

vi.mock("@/lib/firebase/admin", () => ({
  adminDb: {
    collection: (c: string) => ({
      doc: (id: string) => {
        const path = `${c}/${id}`;
        return {
          get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }),
          update: async (data: Record<string, unknown>) => {
            updates.push({ path, data });
          },
        };
      },
    }),
  },
}));
vi.mock("@/lib/telemetry", () => ({ logActivity: async () => undefined }));
vi.mock("@/lib/payments/payfast", async (orig) => ({
  ...(await orig<typeof import("@/lib/payments/payfast")>()),
  itnSignatureValid: () => true,
  fromPayfast: async () => true,
  payfastConfirms: async () => true,
  cancelPayfastSubscription: async (token: string) => {
    cancelled.push(token);
    return cancelWorks;
  },
}));

const { POST } = await import("./route");

function itn(fields: Record<string, string>) {
  const body = new URLSearchParams({ merchant_id: "10000100", ...fields, signature: "x" }).toString();
  return POST(new Request("https://example.test/api/payfast/webhook", { method: "POST", body }) as never);
}

const tierOf = () => updates.find((u) => u.path === "organizations/org1")?.data["subscription.tier"];

beforeEach(() => {
  docs.clear();
  updates.length = 0;
  cancelled.length = 0;
  cancelWorks = true;
  process.env.PAYFAST_PASSPHRASE = "fake-passphrase";
  process.env.PAYFAST_MERCHANT_ID = "10000100";
});

describe("PayFast subscription webhook", () => {
  it("activates a plan the workspace's own admin checked out", async () => {
    docs.set("organizations/org1", { subscription: { tier: "exploration", status: "active" } });
    docs.set("payfastCheckouts/ref0000000001", { orgId: "org1", tier: "foundational" });
    await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "foundational", custom_str3: "ref0000000001", amount_gross: "539.00", token: "tokA" });
    expect(tierOf()).toBe("foundational");
  });

  it("lets an active subscriber change plan through their own checkout", async () => {
    docs.set("organizations/org1", { subscription: { tier: "foundational", status: "active", payfastSubscriptionId: "tokA" } });
    docs.set("payfastCheckouts/ref0000000002", { orgId: "org1", tier: "studio_core" });
    await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "studio_core", custom_str3: "ref0000000002", amount_gross: "1439.00", token: "tokB" });
    expect(tierOf()).toBe("studio_core");
    expect(cancelled).toEqual(["tokA"]);
  });

  it("keeps the replaced subscription on the workspace when PayFast won't cancel it", async () => {
    cancelWorks = false;
    docs.set("organizations/org1", { subscription: { tier: "foundational", status: "active", payfastSubscriptionId: "tokA" } });
    docs.set("payfastCheckouts/ref0000000005", { orgId: "org1", tier: "studio_core" });
    await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "studio_core", custom_str3: "ref0000000005", amount_gross: "1439.00", token: "tokB" });
    expect(tierOf()).toBe("studio_core");
    expect(updates.some((u) => "subscription.payfastCancelPending" in u.data)).toBe(true);
  });

  it("renews the subscription the workspace pays under without a reference", async () => {
    docs.set("organizations/org1", { subscription: { tier: "foundational", status: "active", payfastSubscriptionId: "tokA" } });
    await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "foundational", amount_gross: "539.00", token: "tokA" });
    expect(tierOf()).toBe("foundational");
    expect(cancelled).toEqual([]);
  });

  it("ignores a stranger paying for a workspace with no reference, even one with no stored subscription", async () => {
    docs.set("organizations/org1", { subscription: { tier: "business", status: "active" } });
    const res = await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "foundational", amount_gross: "539.00", token: "tokX" });
    expect(res.status).toBe(200);
    expect(updates).toHaveLength(0);
  });

  it("ignores a reference made by another workspace, or for another plan", async () => {
    docs.set("organizations/org1", { subscription: { tier: "exploration", status: "active" } });
    docs.set("payfastCheckouts/ref0000000003", { orgId: "org2", tier: "foundational" });
    docs.set("payfastCheckouts/ref0000000004", { orgId: "org1", tier: "foundational" });
    await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "foundational", custom_str3: "ref0000000003", amount_gross: "539.00", token: "tokX" });
    await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "studio_core", custom_str3: "ref0000000004", amount_gross: "1439.00", token: "tokX" });
    expect(updates).toHaveLength(0);
  });

  it("cancels only the subscription the workspace pays under", async () => {
    docs.set("organizations/org1", { subscription: { tier: "foundational", status: "active", payfastSubscriptionId: "tokA" } });
    await itn({ payment_status: "CANCELLED", custom_str1: "org1", token: "tokX" });
    expect(updates).toHaveLength(0);
    await itn({ payment_status: "CANCELLED", custom_str1: "org1", token: "tokA" });
    expect(tierOf()).toBe("exploration");
  });

  it("refuses everything when the merchant account isn't configured", async () => {
    delete process.env.PAYFAST_MERCHANT_ID;
    const res = await itn({ payment_status: "COMPLETE", custom_str1: "org1" });
    expect(res.status).toBe(500);
  });
});
