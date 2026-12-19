import { describe, expect, it } from "vitest";
import {
  HARD_MAX_VIDEO_MINUTES_PER_MONTH,
  meterSessions,
  planVideoJoin,
  readVideoUsage,
  sessionSeconds,
  videoAllowance,
  type MeetingSession,
} from "./video-usage";
import { TIER_DEFINITIONS, limitsWithAddOns } from "@/types/subscription";

const DEC = new Date("2026-12-19T10:00:00Z");

describe("videoAllowance", () => {
  it("is the plan's, under the hard ceiling", () => {
    expect(videoAllowance(2000)).toBe(2000);
    expect(videoAllowance(-1)).toBe(HARD_MAX_VIDEO_MINUTES_PER_MONTH);
    expect(videoAllowance(10_000_000)).toBe(HARD_MAX_VIDEO_MINUTES_PER_MONTH);
  });

  it("every plan includes minutes, and a 5,000 pack adds 5,000", () => {
    expect(TIER_DEFINITIONS.foundational.limits.maxVideoMinutesPerMonth).toBe(2000);
    expect(TIER_DEFINITIONS.studio_core.limits.maxVideoMinutesPerMonth).toBe(5000);
    expect(limitsWithAddOns(TIER_DEFINITIONS.foundational.limits, { videoMinutes: 5000 }).maxVideoMinutesPerMonth).toBe(7000);
  });
});

describe("readVideoUsage", () => {
  it("counts this month only", () => {
    expect(readVideoUsage({ videoUsage: { periodKey: "2026-12", seconds: 600 } }, DEC)).toEqual({ periodKey: "2026-12", seconds: 600 });
    expect(readVideoUsage({ videoUsage: { periodKey: "2026-11", seconds: 600 } }, DEC).seconds).toBe(0);
    expect(readVideoUsage({ videoUsage: { periodKey: "2026-12", seconds: -5 } }, DEC).seconds).toBe(0);
    expect(readVideoUsage(undefined, DEC).seconds).toBe(0);
  });
});

describe("planVideoJoin", () => {
  it("lets a call run whole when there is plenty left", () => {
    expect(planVideoJoin({ usedSeconds: 0, allowance: 2000, callMinutes: 120 })).toEqual({ allowed: true, maxMinutes: null });
  });

  it("cuts a call short to what is left", () => {
    expect(planVideoJoin({ usedSeconds: (2000 - 30) * 60, allowance: 2000, callMinutes: 120 })).toEqual({ allowed: true, maxMinutes: 30 });
  });

  it("refuses once the month is spent, and says what to do", () => {
    const r = planVideoJoin({ usedSeconds: 2000 * 60, allowance: 2000, callMinutes: 120 });
    expect(r.allowed).toBe(false);
    if (!r.allowed) {
      expect(r.error).toContain("2,000 video minutes");
      expect(r.error).toContain("R499");
    }
    expect(planVideoJoin({ usedSeconds: (2000 - 1) * 60, allowance: 2000, callMinutes: 120 }).allowed).toBe(false);
  });
});

const session = (id: string, room: string, parts: Array<[number, number | null]>, ongoing = false): MeetingSession => ({
  id,
  room,
  ongoing,
  participants: parts.map(([joinTime, durationSeconds]) => ({ joinTime, durationSeconds })),
});

describe("sessionSeconds", () => {
  it("adds everyone's time, and counts a running call up to now", () => {
    expect(sessionSeconds(session("a", "r", [[100, 600], [100, 300]]), 2000)).toBe(900);
    expect(sessionSeconds(session("a", "r", [[1000, null], [1500, 60]], true), 2000)).toBe(1060);
    expect(sessionSeconds(session("a", "r", [[1000, null]], false), 2000)).toBe(0);
  });
});

describe("meterSessions", () => {
  const roomOrg = new Map([["r1", "orgA"], ["r2", "orgA"], ["r3", "orgB"]]);

  it("adds what each session gained since the last run, per workspace", () => {
    const r = meterSessions({
      sessions: [session("s1", "r1", [[0, 600]]), session("s2", "r2", [[0, 120]]), session("s3", "r3", [[0, 60]]), session("s4", "elsewhere", [[0, 999]])],
      counted: new Map([["s1", 500]]),
      roomOrg,
      nowSeconds: 1000,
    });
    expect(r.perOrg.get("orgA")).toBe(100 + 120);
    expect(r.perOrg.get("orgB")).toBe(60);
    expect(r.next.get("s1")).toEqual({ orgId: "orgA", seconds: 600 });
    expect(r.unknownRooms).toBe(1);
  });

  it("never counts the same seconds twice, nor counts down", () => {
    const sessions = [session("s1", "r1", [[0, 600]])];
    const again = meterSessions({ sessions, counted: new Map([["s1", 600]]), roomOrg, nowSeconds: 1000 });
    expect(again.perOrg.size).toBe(0);
    const lower = meterSessions({ sessions, counted: new Map([["s1", 650]]), roomOrg, nowSeconds: 1000 });
    expect(lower.perOrg.size).toBe(0);
    expect(lower.next.size).toBe(0);
  });
});
