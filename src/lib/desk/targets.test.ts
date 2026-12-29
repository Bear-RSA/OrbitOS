import { describe, expect, it } from "vitest";
import { viewFor } from "./roles";
import type { DeskState } from "./store";
import { cleanTargets, targetsFor } from "./targets";

describe("cleanTargets", () => {
  it("keeps whole, non-negative numbers", () => {
    expect(cleanTargets({ monthRev: "50 000", weekRev: 12500.4, monthClients: -3, weekClients: "x", reps: {} })).toEqual({
      monthRev: 50000,
      weekRev: 12500,
      monthClients: 0,
      weekClients: 0,
      reps: {},
    });
  });

  it("keeps people with at least one target and trims their names", () => {
    const t = cleanTargets({ reps: { " Thandi ": { week: 2, month: 8 }, Sipho: { week: 0, month: 0 }, "": { month: 3 } } });
    expect(t.reps).toEqual({ Thandi: { week: 2, month: 8 } });
  });

  it("caps silly numbers", () => {
    const t = cleanTargets({ monthRev: 1e12, reps: { A: { month: 1e9 } } });
    expect(t.monthRev).toBe(100_000_000);
    expect(t.reps.A.month).toBe(10_000);
  });

  it("turns anything else into empty targets", () => {
    expect(cleanTargets(null)).toEqual({ monthRev: 0, weekRev: 0, monthClients: 0, weekClients: 0, reps: {} });
  });
});

describe("targetsFor", () => {
  const saved = { monthRev: 50000, weekRev: 12500, monthClients: 20, weekClients: 5, reps: { Thandi: { week: 2, month: 8 }, Sipho: { week: 1, month: 4 } } };

  it("gives an employee only their own client count", () => {
    expect(targetsFor(saved, "Thandi")).toEqual({ reps: { Thandi: { week: 2, month: 8 } } });
  });

  it("gives nothing to someone without a target, or whose name is shared", () => {
    expect(targetsFor(saved, "Lerato")).toBeNull();
    expect(targetsFor(saved, null)).toBeNull();
    expect(targetsFor({ reps: { Thandi: { week: 0, month: 0 } } }, "Thandi")).toBeNull();
  });

  it("does not read inherited names", () => {
    expect(targetsFor(saved, "toString")).toBeNull();
  });

  it("reaches employees through viewFor without the money", () => {
    const state = { leads: {}, proposals: {}, settings: { targets: saved, finance: { balance: 5 } } } as unknown as DeskState;
    expect(viewFor(state, { role: "employee", user: "Sipho" }).settings).toEqual({ targets: { reps: { Sipho: { week: 1, month: 4 } } } });
    expect(viewFor(state, { role: "employee", user: "Lerato" }).settings).toEqual({});
    expect(viewFor(state, { role: "admin", user: "Boss" }).settings?.targets).toBe(saved);
  });
});
