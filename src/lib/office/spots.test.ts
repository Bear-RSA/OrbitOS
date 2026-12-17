import { describe, expect, it } from "vitest";

import { EMOTES, isFresh, SPOT_FRESH_MS, spotOf, spotPayload } from "./spots";

describe("office spots", () => {
  it("reads a sound spot", () => {
    expect(spotOf({ x: 1.5, z: -2, a: 0.3, seat: "desk-1", emote: "indlamu", emoteN: 4 }, 1000)).toEqual({
      x: 1.5,
      z: -2,
      a: 0.3,
      seat: "desk-1",
      emote: "indlamu",
      emoteN: 4,
      at: 1000,
    });
  });

  it("ignores what it cannot draw", () => {
    expect(spotOf(null, 1)).toBeNull();
    expect(spotOf({ x: "1", z: 0, a: 0 }, 1)).toBeNull();
    expect(spotOf({ x: 1e9, z: 0, a: 0 }, 1)).toBeNull();
    expect(spotOf({ x: NaN, z: 0, a: 0 }, 1)).toBeNull();
  });

  it("drops an unknown emote or seat rather than the whole spot", () => {
    const s = spotOf({ x: 0, z: 0, a: 0, seat: "x".repeat(41), emote: "moonwalk", emoteN: -3 }, 1)!;
    expect(s.seat).toBeNull();
    expect(s.emote).toBeNull();
    expect(s.emoteN).toBe(0);
  });

  it("is stale after ten minutes", () => {
    const s = spotOf({ x: 0, z: 0, a: 0 }, 1_000)!;
    expect(isFresh(s, 1_000 + SPOT_FRESH_MS - 1)).toBe(true);
    expect(isFresh(s, 1_000 + SPOT_FRESH_MS)).toBe(false);
    expect(isFresh(spotOf({ x: 0, z: 0, a: 0 }, null)!, 5)).toBe(false);
  });

  it("writes a small, clamped payload", () => {
    expect(spotPayload({ x: 1.23456, z: 500, a: 7, seat: null, emote: "wave", emoteN: 2.7 })).toEqual({
      x: 1.23,
      z: 80,
      a: 0.72,
      seat: null,
      emote: "wave",
      emoteN: 2,
    });
  });

  it("has five emotes, one of them the Zulu dance", () => {
    expect(EMOTES).toHaveLength(5);
    expect(EMOTES.map((e) => e.id)).toContain("indlamu");
  });
});
