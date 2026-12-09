import { describe, expect, it } from "vitest";
import { nextDueKey, normalizeRepeat, stepDueKey } from "./repeat";

describe("stepDueKey", () => {
  it("steps a day, across a month end", () => {
    expect(stepDueKey("2026-01-31", { every: "daily" })).toBe("2026-02-01");
  });

  it("steps a week, across a year end", () => {
    expect(stepDueKey("2026-12-29", { every: "weekly" })).toBe("2027-01-05");
  });

  it("rolls Friday's weekday task to Monday", () => {
    // 2026-12-11 is a Friday.
    expect(stepDueKey("2026-12-11", { every: "weekdays" })).toBe("2026-12-14");
    expect(stepDueKey("2026-12-09", { every: "weekdays" })).toBe("2026-12-10");
  });

  it("clamps the 31st to a short month, then returns to the 31st", () => {
    const repeat = { every: "monthly" as const, monthDay: 31 };
    expect(stepDueKey("2026-01-31", repeat)).toBe("2026-02-28");
    expect(stepDueKey("2026-02-28", repeat)).toBe("2026-03-31");
  });

  it("handles a leap February", () => {
    expect(stepDueKey("2028-01-30", { every: "monthly", monthDay: 30 })).toBe("2028-02-29");
  });

  it("steps December to January", () => {
    expect(stepDueKey("2026-12-15", { every: "monthly", monthDay: 15 })).toBe("2027-01-15");
  });
});

describe("nextDueKey", () => {
  it("is one step on when finished on time", () => {
    expect(nextDueKey("2026-12-07", { every: "weekly" }, "2026-12-07")).toBe("2026-12-14");
  });

  it("skips ahead past today when finished late", () => {
    expect(nextDueKey("2026-11-16", { every: "weekly" }, "2026-12-09")).toBe("2026-12-14");
  });

  it("counts from today when the task had no due date", () => {
    expect(nextDueKey(null, { every: "daily" }, "2026-12-09")).toBe("2026-12-10");
  });
});

describe("normalizeRepeat", () => {
  it("clears with null or none", () => {
    expect(normalizeRepeat(null, null)).toBeNull();
    expect(normalizeRepeat("none", null)).toBeNull();
  });

  it("refuses an unknown rule", () => {
    expect(normalizeRepeat("hourly", null)).toBeUndefined();
  });

  it("stores the month day for monthly", () => {
    expect(normalizeRepeat("monthly", "2026-01-31")).toEqual({ every: "monthly", monthDay: 31 });
    expect(normalizeRepeat({ every: "weekly" }, "2026-01-31")).toEqual({ every: "weekly" });
  });
});
