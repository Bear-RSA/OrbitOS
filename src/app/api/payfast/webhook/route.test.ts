import { beforeEach, describe, expect, it, vi } from "vitest";

/* The webhook's own decisions, with PayFast's checks (signature, address,
   validate call) passing: which payments may change a workspace's plan,
   and which cancels may end it. */

const docs = new Map<string, Record<string, unknown>>();
const updates: { path: string; data: Record<string, unknown> }[] = [];
const cancelled: string[] = [];
let cancelWorks = true;

/* Updates are recorded, and applied to checkout references so a second
   notice sees the token the first one stored. */
function record(path: string, data: Record<string, unknown>) {
  updates.push({ path, data });
  if (path.startsWith("payfastCheckouts/")) docs.set(path, { ...docs.get(path), ...data });
}
type Ref = { path: string; get: () => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }> };
vi.mock("@/lib/firebase/admin", () => ({
  adminDb: {
    collection: (c: string) => ({
      doc: (id: string) => {
        const path = `${c}/${id}`;
        return {
          path,
          get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }),
          update: async (data: Record<string, unknown>) => record(path, data),
        };
      },
    }),
    runTransaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
      fn({
        get: (ref: Ref) => ref.get(),
        update: (ref: Ref, data: Record<string, unknown>) => record(ref.path, data),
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

const orgUpdates = () => updates.filter((u) => u.path === "organizations/org1");
const tierOf = () => orgUpdates().filter((u) => "subscription.tier" in u.data).at(-1)?.data["subscription.tier"];
const periodEnd = () => (orgUpdates().find((u) => "subscription.currentPeriodEnd" in u.data)?.data["subscription.currentPeriodEnd"] as { toMillis(): number } | undefined)?.toMillis();
const DAY = 86_400_000;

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

  it("stores the subscription's token on its checkout reference with the first payment", async () => {
    docs.set("organizations/org1", { subscription: { tier: "exploration", status: "active" } });
    docs.set("payfastCheckouts/ref0000000001", { orgId: "org1", tier: "foundational" });
    await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "foundational", custom_str3: "ref0000000001", amount_gross: "539.00", token: "tokA" });
    expect(docs.get("payfastCheckouts/ref0000000001")?.token).toBe("tokA");
  });

  it("ignores another subscription reusing a reference that is already bound", async () => {
    docs.set("organizations/org1", { subscription: { tier: "exploration", status: "active" } });
    docs.set("payfastCheckouts/ref0000000001", { orgId: "org1", tier: "foundational", token: "tokA" });
    const res = await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "foundational", custom_str3: "ref0000000001", amount_gross: "539.00", token: "tokZ" });
    expect(res.status).toBe(200);
    expect(orgUpdates()).toHaveLength(0);
  });

  it("applies a retried first notice for the token already bound", async () => {
    docs.set("organizations/org1", { subscription: { tier: "exploration", status: "active" } });
    docs.set("payfastCheckouts/ref0000000001", { orgId: "org1", tier: "foundational", token: "tokA" });
    await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "foundational", custom_str3: "ref0000000001", amount_gross: "539.00", token: "tokA" });
    expect(tierOf()).toBe("foundational");
  });

  it("doesn't let an old subscription whose cancel failed undo a plan change", async () => {
    // Starter under tokA (ref X), then Growth under tokB (ref Y); PayFast won't cancel tokA.
    cancelWorks = false;
    docs.set("organizations/org1", { subscription: { tier: "exploration", status: "active" } });
    docs.set("payfastCheckouts/refX000000001", { orgId: "org1", tier: "foundational" });
    docs.set("payfastCheckouts/refY000000001", { orgId: "org1", tier: "studio_core" });
    await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "foundational", custom_str3: "refX000000001", amount_gross: "539.00", token: "tokA" });
    docs.set("organizations/org1", { subscription: { tier: "foundational", status: "active", payfastSubscriptionId: "tokA" } });
    await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "studio_core", custom_str3: "refY000000001", amount_gross: "1439.00", token: "tokB" });
    expect(tierOf()).toBe("studio_core");
    expect(cancelled).toEqual(["tokA"]);
    docs.set("organizations/org1", {
      subscription: { tier: "studio_core", status: "active", payfastSubscriptionId: "tokB", payfastCancelPending: ["tokA"] },
    });
    updates.length = 0;
    cancelled.length = 0;

    // Next month tokA renews under ref X.
    const res = await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "foundational", custom_str3: "refX000000001", amount_gross: "539.00", token: "tokA" });
    expect(res.status).toBe(200);
    expect(orgUpdates()).toHaveLength(0);
    expect(cancelled).toEqual([]);

    // And tokB keeps renewing.
    await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "studio_core", custom_str3: "refY000000001", amount_gross: "1439.00", token: "tokB" });
    expect(tierOf()).toBe("studio_core");
    expect(cancelled).toEqual([]);
  });

  it("ignores an old subscription's renewal even with no cancel pending, once its reference is bound to it", async () => {
    docs.set("organizations/org1", { subscription: { tier: "studio_core", status: "active", payfastSubscriptionId: "tokB" } });
    docs.set("payfastCheckouts/refX000000001", { orgId: "org1", tier: "foundational", token: "tokA" });
    await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "foundational", custom_str3: "refX000000001", amount_gross: "539.00", token: "tokC" });
    expect(orgUpdates()).toHaveLength(0);
  });

  it("refuses a renewal of the current token that carries a reference bound to another token", async () => {
    docs.set("organizations/org1", { subscription: { tier: "foundational", status: "active", payfastSubscriptionId: "tokA" } });
    docs.set("payfastCheckouts/refX000000001", { orgId: "org1", tier: "foundational", token: "tokQ" });
    await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "foundational", custom_str3: "refX000000001", amount_gross: "539.00", token: "tokA" });
    expect(orgUpdates()).toHaveLength(0);
  });

  it("sets the paid-through date a month on, plus the grace, for a monthly plan", async () => {
    const before = Date.now();
    docs.set("organizations/org1", { subscription: { tier: "exploration", status: "active" } });
    docs.set("payfastCheckouts/ref0000000001", { orgId: "org1", tier: "foundational", yearly: false });
    await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "foundational", custom_str3: "ref0000000001", amount_gross: "539.00", token: "tokA" });
    const end = periodEnd()!;
    expect(end).toBeGreaterThan(before + 34 * DAY);
    expect(end).toBeLessThan(Date.now() + 39 * DAY);
    expect(orgUpdates().find((u) => "subscription.billing" in u.data)?.data["subscription.billing"]).toBe("monthly");
  });

  it("sets the paid-through date a year on, plus the grace, for a yearly plan", async () => {
    const before = Date.now();
    docs.set("organizations/org1", { subscription: { tier: "exploration", status: "active" } });
    docs.set("payfastCheckouts/ref0000000001", { orgId: "org1", tier: "foundational", yearly: true });
    await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "foundational", custom_str3: "ref0000000001", amount_gross: "5390.00", token: "tokA" });
    const end = periodEnd()!;
    expect(end).toBeGreaterThan(before + 371 * DAY);
    expect(end).toBeLessThan(Date.now() + 374 * DAY);
    expect(orgUpdates().find((u) => "subscription.billing" in u.data)?.data["subscription.billing"]).toBe("yearly");
  });

  it("moves the paid-through date on with each renewal", async () => {
    docs.set("organizations/org1", { subscription: { tier: "foundational", status: "active", payfastSubscriptionId: "tokA" } });
    await itn({ payment_status: "COMPLETE", custom_str1: "org1", custom_str2: "foundational", amount_gross: "539.00", token: "tokA" });
    expect(periodEnd()).toBeGreaterThan(Date.now() + 34 * DAY);
  });

  it("refuses everything when the merchant account isn't configured", async () => {
    delete process.env.PAYFAST_MERCHANT_ID;
    const res = await itn({ payment_status: "COMPLETE", custom_str1: "org1" });
    expect(res.status).toBe(500);
  });
});
