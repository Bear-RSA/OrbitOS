import { describe, expect, it } from "vitest";
import {
  HARD_MAX_RECORDING_MINUTES_PER_MONTH,
  MAX_RECORDING_MINUTES,
  planRecording,
  readRecordingUsage,
  recordingAllowance,
  settleRecording,
} from "@/lib/calls/recording-ceiling";
import { periodKeyFor } from "@/types/transcript";

describe("recording ceilings", () => {
  it("caps an unlimited plan at the hard ceiling", () => {
    expect(recordingAllowance(-1)).toBe(HARD_MAX_RECORDING_MINUTES_PER_MONTH);
    expect(recordingAllowance(999_999)).toBe(HARD_MAX_RECORDING_MINUTES_PER_MONTH);
    expect(recordingAllowance(120)).toBe(120);
  });

  it("refuses a plan without recording", () => {
    expect(planRecording({ used: 0, max: 0 }).allowed).toBe(false);
  });

  it("gives one recording at most its own limit", () => {
    expect(planRecording({ used: 0, max: 600 })).toEqual({ allowed: true, minutes: MAX_RECORDING_MINUTES });
  });

  it("gives what is left when that is less", () => {
    expect(planRecording({ used: 100, max: 120 })).toEqual({ allowed: true, minutes: 20 });
  });

  it("refuses when too little is left to be worth starting", () => {
    expect(planRecording({ used: 118, max: 120 }).allowed).toBe(false);
  });

  it("starts the count again in a new month", () => {
    const now = new Date("2026-12-09T10:00:00Z");
    expect(readRecordingUsage({ recordingUsage: { periodKey: "2026-11", minutes: 50 } }, now).minutes).toBe(0);
    expect(
      readRecordingUsage({ recordingUsage: { periodKey: periodKeyFor(now), minutes: 50 } }, now).minutes
    ).toBe(50);
  });

  it("settles a stopped recording, rounded up, within its reservation", () => {
    expect(settleRecording({ startedAtMs: 0, stoppedAtMs: 61_000, reserved: 120 })).toBe(2);
    expect(settleRecording({ startedAtMs: 0, stoppedAtMs: 10_000, reserved: 120 })).toBe(1);
    expect(settleRecording({ startedAtMs: 0, stoppedAtMs: 10 * 3_600_000, reserved: 120 })).toBe(120);
  });
});
