import { describe, expect, it } from "vitest";
import {
  HARD_MAX_RECAPS_PER_MONTH,
  HARD_MAX_RECAP_INPUT_CHARS,
  MAX_RECAP_ACTIONS,
  admitRecap,
  clipForRecap,
  matchOwner,
  parseRecap,
  readRecapUsage,
  recapAllowance,
} from "./recap-ceiling";

const PEOPLE = { u1: "Thandi Nkosi", u2: "Sam Lee", u3: "Sam Patel", u4: "José Díaz" };

describe("recapAllowance", () => {
  it("caps an unlimited tier at the hard ceiling", () => {
    expect(recapAllowance(-1)).toBe(HARD_MAX_RECAPS_PER_MONTH);
  });
  it("never widens past the hard ceiling", () => {
    expect(recapAllowance(10_000)).toBe(HARD_MAX_RECAPS_PER_MONTH);
  });
  it("keeps a tier below the ceiling", () => {
    expect(recapAllowance(20)).toBe(20);
  });
});

describe("admitRecap", () => {
  it("refuses a plan with no recaps", () => {
    expect(admitRecap({ used: 0, max: 0 }).allowed).toBe(false);
  });
  it("refuses once the month is spent", () => {
    expect(admitRecap({ used: 20, max: 20 }).allowed).toBe(false);
  });
  it("admits under the line", () => {
    expect(admitRecap({ used: 19, max: 20 }).allowed).toBe(true);
  });
});

describe("readRecapUsage", () => {
  const at = new Date(Date.UTC(2026, 11, 9));
  it("reads this month's count", () => {
    expect(readRecapUsage({ recapUsage: { periodKey: "2026-12", recaps: 4 } }, at).recaps).toBe(4);
  });
  it("treats last month's count as zero", () => {
    expect(readRecapUsage({ recapUsage: { periodKey: "2026-11", recaps: 40 } }, at).recaps).toBe(0);
  });
});

describe("clipForRecap", () => {
  it("leaves a short transcript alone", () => {
    expect(clipForRecap("a\nb")).toEqual({ text: "a\nb", clipped: false });
  });
  it("cuts a long one on a line boundary and says so", () => {
    const long = ("x".repeat(99) + "\n").repeat(HARD_MAX_RECAP_INPUT_CHARS / 50);
    const out = clipForRecap(long);
    expect(out.clipped).toBe(true);
    expect(out.text.length).toBeLessThanOrEqual(HARD_MAX_RECAP_INPUT_CHARS);
    expect(out.text.endsWith("x")).toBe(true);
  });
});

describe("matchOwner", () => {
  it("matches a full name regardless of case and accents", () => {
    expect(matchOwner("jose diaz", PEOPLE)).toBe("u4");
  });
  it("matches a first name only when it is unique", () => {
    expect(matchOwner("Thandi", PEOPLE)).toBe("u1");
    expect(matchOwner("Sam", PEOPLE)).toBeNull();
  });
  it("matches nobody for a stranger or null", () => {
    expect(matchOwner("Priya", PEOPLE)).toBeNull();
    expect(matchOwner(null, PEOPLE)).toBeNull();
  });
});

describe("parseRecap", () => {
  const valid = {
    summary: "We agreed the launch date.",
    keyPoints: ["Launch"],
    decisions: ["Ship on the 15th"],
    actionItems: [{ title: "Send the brief", owner: "Thandi", due: "Friday" }],
  };

  it("reads a well-formed answer and resolves owners", () => {
    const recap = parseRecap(JSON.stringify(valid), PEOPLE);
    expect(recap?.actionItems[0]).toEqual({ title: "Send the brief", ownerName: "Thandi", ownerUid: "u1", due: "Friday" });
  });

  it("rejects text that is not JSON", () => {
    expect(parseRecap("Here is your recap", PEOPLE)).toBeNull();
  });

  it("rejects JSON missing the summary", () => {
    expect(parseRecap(JSON.stringify({ ...valid, summary: "" }), PEOPLE)).toBeNull();
  });

  it("caps a runaway list of action items", () => {
    const many = { ...valid, actionItems: Array.from({ length: 60 }, (_, i) => ({ title: `Do ${i}`, owner: null, due: null })) };
    expect(parseRecap(JSON.stringify(many), PEOPLE)?.actionItems).toHaveLength(MAX_RECAP_ACTIONS);
  });
});
