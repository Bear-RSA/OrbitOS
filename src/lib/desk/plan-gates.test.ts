import { describe, expect, it } from "vitest";
import { PAYROLL_OFF, payrollFull, payrollRefusal } from "./plan-gates";
import { TIER_DEFINITIONS, limitsWithAddOns, tierFeatures, tierInForce } from "@/types/subscription";
import type { DeskOp } from "./ops";

const add = (id: string): DeskOp => ({ col: "salaries", id, set: { name: id } });
const del = (id: string): DeskOp => ({ col: "salaries", id, del: true });
const slip = (id: string): DeskOp => ({ col: "payslips", id, set: { month: "2027-01" } });

describe("payrollRefusal", () => {
  it("lets anything through when the plan does not narrow payroll", () => {
    expect(payrollRefusal([add("a"), add("b")], new Set(), -1)).toBeNull();
  });

  it("refuses payroll on a plan without it, but lets old records be removed", () => {
    expect(payrollRefusal([add("a")], new Set(), 0)).toBe(PAYROLL_OFF);
    expect(payrollRefusal([slip("p1")], new Set(), 0)).toBe(PAYROLL_OFF);
    expect(payrollRefusal([del("a")], new Set(["a"]), 0)).toBeNull();
    expect(payrollRefusal([{ col: "leads", id: "l", set: {} }], new Set(), 0)).toBeNull();
  });

  it("caps the headcount, counting edits, removals and new people", () => {
    const five = new Set(["a", "b", "c", "d", "e"]);
    expect(payrollRefusal([add("f")], five, 5)).toBe(payrollFull(5));
    expect(payrollRefusal([add("a")], five, 5)).toBeNull(); // an edit, not a new person
    expect(payrollRefusal([del("a"), add("f")], five, 5)).toBeNull(); // one out, one in
    expect(payrollRefusal([slip("p1")], five, 5)).toBeNull();
  });

  it("lets a workspace already over a smaller plan edit and remove, not add", () => {
    const seven = new Set(["a", "b", "c", "d", "e", "f", "g"]);
    expect(payrollRefusal([add("a")], seven, 5)).toBeNull();
    expect(payrollRefusal([del("g")], seven, 5)).toBeNull();
    expect(payrollRefusal([add("h")], seven, 5)).toBe(payrollFull(5));
  });
});

describe("tierInForce", () => {
  const now = 1_800_000_000_000;
  it("keeps a running trial on its plan and drops an expired one to Free", () => {
    expect(tierInForce({ tier: "studio_core", status: "trialing", trialEndsAt: now + 1000 }, now)).toBe("studio_core");
    expect(tierInForce({ tier: "studio_core", status: "trialing", trialEndsAt: now - 1 }, now)).toBe("exploration");
    expect(tierInForce({ tier: "studio_core", status: "trialing" }, now)).toBe("exploration");
  });
  it("reads paid plans as they are, and anything unknown as Free", () => {
    expect(tierInForce({ tier: "business", status: "active" }, now)).toBe("business");
    expect(tierInForce({ tier: "nonsense" as never, status: "active" }, now)).toBe("exploration");
    expect(tierInForce(null, now)).toBe("exploration");
  });
});

describe("limitsWithAddOns", () => {
  it("adds extras on top of the plan and leaves agreed limits alone", () => {
    const starter = limitsWithAddOns(TIER_DEFINITIONS.foundational.limits, { users: 2, whatsappNumbers: 1, payrollEmployees: 3, vaultGb: 10 });
    expect(starter.maxMembers).toBe(7);
    expect(starter.maxWhatsAppNumbers).toBe(1);
    expect(starter.maxPayrollEmployees).toBe(8);
    expect(starter.maxVaultStorageMb).toBe(1024 + 10240);
    const ent = limitsWithAddOns(TIER_DEFINITIONS.total_visibility.limits, { users: 5 });
    expect(ent.maxMembers).toBe(-1);
  });
  it("ignores nonsense counts", () => {
    const l = limitsWithAddOns(TIER_DEFINITIONS.foundational.limits, { users: -4, recaps: Number.NaN });
    expect(l.maxMembers).toBe(5);
    expect(l.maxRecapsPerMonth).toBe(20);
  });
});

describe("tierFeatures", () => {
  it("opens the books on Starter and salary payouts from Growth", () => {
    expect(tierFeatures("exploration")).toEqual([]);
    expect(tierFeatures("foundational")).toContain("onlinePay");
    expect(tierFeatures("foundational")).not.toContain("payouts");
    expect(tierFeatures("studio_core")).toContain("payouts");
  });
});
