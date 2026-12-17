import { describe, expect, it } from "vitest";

import {
  canCancelLeave,
  canDecideLeave,
  clashWith,
  daysLabel,
  daysTaken,
  isLeaveApprover,
  leaveOf,
  parseLeaveInput,
  workingDays,
  type LeaveRequest,
} from "./leave";

const TODAY = "2026-12-16"; // a Wednesday

const request = (over: Partial<LeaveRequest> = {}): LeaveRequest => ({
  id: "r1",
  requesterId: "u1",
  requesterName: "Ann",
  type: "annual",
  start: "2026-12-21",
  end: "2026-12-23",
  halfDay: false,
  days: 3,
  reason: "",
  status: "pending",
  createdAt: 0,
  decidedBy: null,
  decidedByName: null,
  decidedAt: null,
  decisionNote: "",
  ...over,
});

describe("workingDays", () => {
  it("counts Monday to Friday, both ends included", () => {
    expect(workingDays("2026-12-14", "2026-12-18")).toBe(5);
    // Friday to Monday: two working days across a weekend.
    expect(workingDays("2026-12-18", "2026-12-21")).toBe(2);
    expect(workingDays("2026-12-19", "2026-12-20")).toBe(0);
  });

  it("makes a single day half when asked", () => {
    expect(workingDays("2026-12-16", "2026-12-16", true)).toBe(0.5);
  });

  it("is zero for a backwards or broken range", () => {
    expect(workingDays("2026-12-18", "2026-12-14")).toBe(0);
    expect(workingDays("2026-02-30", "2026-03-02")).toBe(0);
  });
});

describe("parseLeaveInput", () => {
  const base = { type: "annual", start: "2026-12-21", end: "2026-12-23", halfDay: false, reason: "  Family visit " };

  it("accepts a sound request and trims its note", () => {
    const parsed = parseLeaveInput(base, TODAY);
    expect(parsed).toEqual({ ok: true, leave: { ...base, reason: "Family visit" } });
  });

  it("refuses an unknown kind, missing or impossible dates, and a backwards range", () => {
    expect(parseLeaveInput({ ...base, type: "holiday" }, TODAY).ok).toBe(false);
    expect(parseLeaveInput({ ...base, start: "" }, TODAY).ok).toBe(false);
    expect(parseLeaveInput({ ...base, start: "2026-02-30" }, TODAY).ok).toBe(false);
    expect(parseLeaveInput({ ...base, end: "2026-12-20" }, TODAY).ok).toBe(false);
  });

  it("refuses a half day over more than one day, and a weekend-only request", () => {
    expect(parseLeaveInput({ ...base, halfDay: true }, TODAY).ok).toBe(false);
    expect(parseLeaveInput({ ...base, start: "2026-12-19", end: "2026-12-20" }, TODAY).ok).toBe(false);
  });

  it("lets sick leave be logged a little after the fact, but not long after", () => {
    expect(parseLeaveInput({ ...base, type: "sick", start: "2026-12-14", end: "2026-12-14" }, TODAY).ok).toBe(true);
    expect(parseLeaveInput({ ...base, start: "2026-10-01", end: "2026-10-02" }, TODAY).ok).toBe(false);
  });

  it("refuses a very long span and a very long note", () => {
    expect(parseLeaveInput({ ...base, end: "2027-06-01" }, TODAY).ok).toBe(false);
    expect(parseLeaveInput({ ...base, reason: "x".repeat(501) }, TODAY).ok).toBe(false);
  });
});

describe("who may do what", () => {
  it("lets Managers and up approve", () => {
    expect(["OWNER", "EXECUTIVE", "MANAGER"].every(isLeaveApprover)).toBe(true);
    expect(["TEAM_LEAD", "MEMBER", undefined].some(isLeaveApprover)).toBe(false);
  });

  it("stops anyone but the Owner deciding their own leave, and anything already decided", () => {
    expect(canDecideLeave("MANAGER", "boss", request())).toBe(true);
    expect(canDecideLeave("MANAGER", "u1", request())).toBe(false);
    expect(canDecideLeave("OWNER", "u1", request())).toBe(true);
    expect(canDecideLeave("OWNER", "boss", request({ status: "approved" }))).toBe(false);
    expect(canDecideLeave("MEMBER", "boss", request())).toBe(false);
  });

  it("lets the requester withdraw a waiting request, or approved leave that hasn't started", () => {
    expect(canCancelLeave("u1", request(), TODAY)).toBe(true);
    expect(canCancelLeave("u2", request(), TODAY)).toBe(false);
    expect(canCancelLeave("u1", request({ status: "approved" }), TODAY)).toBe(true);
    expect(canCancelLeave("u1", request({ status: "approved", start: TODAY }), TODAY)).toBe(false);
    expect(canCancelLeave("u1", request({ status: "declined" }), TODAY)).toBe(false);
  });
});

describe("counting and clashes", () => {
  it("finds a clash only with leave that still counts", () => {
    const mine = [request({ id: "a", status: "declined" }), request({ id: "b", start: "2026-12-28", end: "2026-12-30" })];
    expect(clashWith(mine, { start: "2026-12-22", end: "2026-12-22" })).toBeNull();
    expect(clashWith(mine, { start: "2026-12-30", end: "2027-01-02" })?.id).toBe("b");
  });

  it("adds up approved annual leave for the year", () => {
    const all = [
      request({ status: "approved", days: 3 }),
      request({ status: "approved", days: 0.5, start: "2026-03-02" }),
      request({ status: "pending", days: 2 }),
      request({ status: "approved", days: 1, type: "sick" }),
      request({ status: "approved", days: 4, start: "2027-01-04" }),
    ];
    expect(daysTaken(all, 2026)).toBe(3.5);
  });

  it("labels days", () => {
    expect(daysLabel(0.5)).toBe("½ day");
    expect(daysLabel(1)).toBe("1 day");
    expect(daysLabel(4)).toBe("4 days");
  });

  it("reads a stored request and skips a broken one", () => {
    expect(leaveOf("x", { ...request(), id: undefined, createdAt: { toMillis: () => 42 } })).toMatchObject({ id: "x", createdAt: 42, days: 3 });
    expect(leaveOf("x", { ...request(), status: "maybe" })).toBeNull();
    expect(leaveOf("x", undefined)).toBeNull();
  });
});
