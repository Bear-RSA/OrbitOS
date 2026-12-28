import { describe, expect, it } from "vitest";
import { PAYMENT_GRACE_DAYS, paidPeriodLapsed, paidThrough, tierInForce } from "./subscription";

/* A plan paid through PayFast lasts until its next billing date plus a
   grace; with no renewal by then it counts as Free. Plans set by sales
   never lapse this way. */

const DAY = 86_400_000;
const at = (iso: string) => Date.parse(iso);
const stamp = (ms: number) => ({ toMillis: () => ms });

describe("paidThrough", () => {
  it("is the next billing date plus the grace", () => {
    expect(paidThrough(at("2026-12-27T10:00:00Z"), false)).toBe(at("2027-01-27T10:00:00Z") + PAYMENT_GRACE_DAYS * DAY);
    expect(paidThrough(at("2026-12-27T10:00:00Z"), true)).toBe(at("2027-12-27T10:00:00Z") + PAYMENT_GRACE_DAYS * DAY);
  });

  it("clamps the day to the end of a shorter month", () => {
    expect(paidThrough(at("2027-01-31T08:00:00Z"), false)).toBe(at("2027-02-28T08:00:00Z") + PAYMENT_GRACE_DAYS * DAY);
    expect(paidThrough(at("2028-02-29T08:00:00Z"), true)).toBe(at("2029-02-28T08:00:00Z") + PAYMENT_GRACE_DAYS * DAY);
  });
});

describe("a paid period that runs out", () => {
  const now = at("2027-02-10T00:00:00Z");
  const paid = { tier: "studio_core" as const, status: "active" as const, payfastSubscriptionId: "tokA" };

  it("keeps the plan while the paid period lasts", () => {
    const sub = { ...paid, currentPeriodEnd: stamp(now + DAY) as never };
    expect(paidPeriodLapsed(sub, now)).toBe(false);
    expect(tierInForce(sub, now)).toBe("studio_core");
  });

  it("counts the plan as Free once it has passed", () => {
    const sub = { ...paid, currentPeriodEnd: stamp(now - 1) as never };
    expect(paidPeriodLapsed(sub, now)).toBe(true);
    expect(tierInForce(sub, now)).toBe("exploration");
  });

  it("reads Firestore timestamps however they arrive", () => {
    expect(paidPeriodLapsed({ ...paid, currentPeriodEnd: { seconds: (now - DAY) / 1000 } as never }, now)).toBe(true);
    expect(paidPeriodLapsed({ ...paid, currentPeriodEnd: { _seconds: (now - DAY) / 1000 } as never }, now)).toBe(true);
    expect(paidPeriodLapsed({ ...paid, currentPeriodEnd: "soon" as never }, now)).toBe(false);
  });

  it("leaves plans set by sales alone", () => {
    expect(tierInForce({ tier: "business", status: "active" }, now)).toBe("business");
    // An old period left on a plan with no PayFast subscription doesn't end it.
    expect(tierInForce({ tier: "business", status: "active", currentPeriodEnd: stamp(now - DAY) as never }, now)).toBe("business");
  });
});
