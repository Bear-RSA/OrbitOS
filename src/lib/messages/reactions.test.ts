import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  REACTION_PALETTE,
  hasReacted,
  isReaction,
  reactorsLabel,
  tallyReactions,
} from "@/lib/messages/reactions";

describe("tallying reactions", () => {
  it("groups by emoji in palette order, whatever order people reacted in", () => {
    const tally = tallyReactions({ a: ["🎉", "👍"], b: ["👍"] });
    expect(tally).toEqual([
      { emoji: "👍", uids: ["a", "b"] },
      { emoji: "🎉", uids: ["a"] },
    ]);
  });

  it("skips anything off the palette and anything that is not a list", () => {
    expect(tallyReactions({ a: ["🍕", "👍"], b: "👍", c: null })).toEqual([
      { emoji: "👍", uids: ["a"] },
    ]);
  });

  it("counts a person once per emoji", () => {
    expect(tallyReactions({ a: ["👍", "👍"] })).toEqual([{ emoji: "👍", uids: ["a"] }]);
  });

  it("is empty for a message nobody reacted to", () => {
    expect(tallyReactions(undefined)).toEqual([]);
    expect(tallyReactions({ a: [] })).toEqual([]);
  });
});

describe("whose reaction it is", () => {
  it("knows your own", () => {
    expect(hasReacted({ a: ["👍"] }, "a", "👍")).toBe(true);
    expect(hasReacted({ a: ["👍"] }, "b", "👍")).toBe(false);
  });

  it("only accepts the palette", () => {
    expect(isReaction("👍")).toBe(true);
    expect(isReaction("🍕")).toBe(false);
  });
});

describe("naming who reacted", () => {
  it("reads naturally at every length", () => {
    expect(reactorsLabel(["A"])).toBe("A");
    expect(reactorsLabel(["A", "B"])).toBe("A and B");
    expect(reactorsLabel(["A", "B", "C"])).toBe("A, B and C");
    expect(reactorsLabel(["A", "B", "C", "D", "E"])).toBe("A, B and 3 others");
  });
});

describe("the rules agree", () => {
  it("holds the same palette as firestore.rules", () => {
    const rules = readFileSync(
      fileURLToPath(new URL("../../../firestore.rules", import.meta.url)),
      "utf8"
    );
    const match = /function reactionPalette\(\) \{\s*return \[([^\]]*)\];/.exec(rules);
    expect(match).not.toBeNull();
    const listed = Array.from(match![1].matchAll(/'([^']+)'/g)).map((m) => m[1]);
    expect(listed).toEqual([...REACTION_PALETTE]);
  });
});
