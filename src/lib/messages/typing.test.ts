import { describe, expect, it } from "vitest";
import {
  TYPING_FRESH_MS,
  TYPING_PULSE_MS,
  activeTypists,
  foldPulses,
  shouldPulse,
  typingLine,
} from "@/lib/messages/typing";

describe("pulsing", () => {
  it("announces the first keystroke and then at most once a pulse", () => {
    expect(shouldPulse(null, 0)).toBe(true);
    expect(shouldPulse(1_000, 1_000 + TYPING_PULSE_MS - 1)).toBe(false);
    expect(shouldPulse(1_000, 1_000 + TYPING_PULSE_MS)).toBe(true);
  });
});

describe("who is typing", () => {
  it("leaves out the viewer and anyone who has gone quiet", () => {
    const now = 100_000;
    expect(
      activeTypists({ me: now, sarah: now - 1_000, old: now - TYPING_FRESH_MS }, "me", now)
    ).toEqual(["sarah"]);
  });

  it("lists whoever started first first", () => {
    expect(activeTypists({ b: 50, a: 10 }, "me", 100)).toEqual(["a", "b"]);
  });
});

describe("saying it", () => {
  it("reads naturally for one, two and a crowd", () => {
    expect(typingLine([])).toBe("");
    expect(typingLine(["Sarah"])).toBe("Sarah is typing…");
    expect(typingLine(["Sarah", "Marcus"])).toBe("Sarah and Marcus are typing…");
    expect(typingLine(["A", "B", "C"])).toBe("Several people are typing…");
  });
});

describe("judging freshness by arrival", () => {
  it("stamps a new pulse with the local time it arrived", () => {
    expect(foldPulses({}, { sarah: 5 }, 1_000)).toEqual({ sarah: { pulse: 5, seen: 1_000 } });
  });

  it("keeps the first arrival when the same pulse is delivered again", () => {
    const before = { sarah: { pulse: 5, seen: 1_000 } };
    expect(foldPulses(before, { sarah: 5 }, 9_000)).toEqual(before);
  });

  it("restamps when the pulse moves on, and drops typists who left", () => {
    const before = { sarah: { pulse: 5, seen: 1_000 }, gone: { pulse: 1, seen: 1 } };
    expect(foldPulses(before, { sarah: 6 }, 9_000)).toEqual({ sarah: { pulse: 6, seen: 9_000 } });
  });
});
