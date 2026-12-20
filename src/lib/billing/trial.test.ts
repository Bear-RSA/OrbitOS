import { describe, expect, it } from "vitest";
import { freeLimitsLine, trialNoticeDue, trialState } from "./trial";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 19, 6);
const trial = (endsIn: number) => ({ tier: "studio_core" as const, status: "trialing" as const, trialEndsAt: NOW + endsIn });

describe("trialState", () => {
  it("is none without a trial", () => {
    expect(trialState(undefined, NOW).phase).toBe("none");
    expect(trialState({ tier: "foundational", status: "active" }, NOW).phase).toBe("none");
    expect(trialState({ status: "trialing" }, NOW).phase).toBe("none");
  });
  it("is active with plenty left, ending in the last 5 days", () => {
    expect(trialState(trial(10 * DAY), NOW)).toMatchObject({ phase: "active", daysLeft: 10, planName: "Growth" });
    expect(trialState(trial(5 * DAY), NOW)).toMatchObject({ phase: "ending", daysLeft: 5 });
    expect(trialState(trial(1000), NOW)).toMatchObject({ phase: "ending", daysLeft: 1 });
  });
  it("is ended for 30 days after, then none", () => {
    expect(trialState(trial(0), NOW)).toMatchObject({ phase: "ended", daysLeft: 0 });
    expect(trialState(trial(-30 * DAY), NOW).phase).toBe("ended");
    expect(trialState(trial(-31 * DAY), NOW).phase).toBe("none");
  });
});

describe("trialNoticeDue", () => {
  it("sends nothing until the last 3 days", () => {
    expect(trialNoticeDue(trial(4 * DAY), {}, NOW)).toBeNull();
    expect(trialNoticeDue(trial(3 * DAY), {}, NOW)).toBe("soon");
  });
  it("sends each notice once", () => {
    expect(trialNoticeDue(trial(2 * DAY), { soon: 1 }, NOW)).toBeNull();
    expect(trialNoticeDue(trial(-DAY), {}, NOW)).toBe("ended");
    expect(trialNoticeDue(trial(-DAY), { ended: 1 }, NOW)).toBeNull();
  });
  it("does not send the ended notice late", () => {
    expect(trialNoticeDue(trial(-4 * DAY), {}, NOW)).toBeNull();
  });
  it("says what Free allows", () => {
    expect(freeLimitsLine()).toMatch(/members, .* projects/);
  });
});
