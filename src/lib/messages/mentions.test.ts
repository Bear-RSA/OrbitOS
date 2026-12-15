import { describe, expect, it } from "vitest";
import {
  MAX_MENTIONS,
  insertMention,
  mentionCandidates,
  mentionQueryAt,
  readMentions,
  resolveMentions,
  splitMentions,
} from "@/lib/messages/mentions";

const SARAH = { uid: "s", name: "Sarah Kohl" };
const SAM = { uid: "sam", name: "Sam" };
const SAMANTHA = { uid: "sa", name: "Samantha Ade" };

describe("finding the @query under the caret", () => {
  it("opens at the start of the text and after a space", () => {
    expect(mentionQueryAt("@sa", 3)).toEqual({ start: 0, query: "sa" });
    expect(mentionQueryAt("hi @sa", 6)).toEqual({ start: 3, query: "sa" });
  });

  it("allows one space so a full name can be typed", () => {
    expect(mentionQueryAt("hi @Sarah Ko", 12)).toEqual({ start: 3, query: "Sarah Ko" });
  });

  it("stays shut inside an email address", () => {
    expect(mentionQueryAt("mail me@work", 12)).toBeNull();
  });

  it("stays shut across a line break", () => {
    expect(mentionQueryAt("@sa\nnext", 8)).toBeNull();
  });

  it("opens on a bare @ with an empty query", () => {
    expect(mentionQueryAt("hey @", 5)).toEqual({ start: 4, query: "" });
  });
});

describe("offering people", () => {
  const people = [SAMANTHA, SARAH, SAM, { uid: "k", name: "Kofi Sam" }];

  it("ranks a name that starts with the query above a later word", () => {
    expect(mentionCandidates(people, "sam").map((p) => p.uid)).toEqual(["sam", "sa", "k"]);
  });

  it("offers the first few when nothing is typed yet", () => {
    expect(mentionCandidates(people, "", 2)).toHaveLength(2);
  });

  it("offers nobody for a name that is not there", () => {
    expect(mentionCandidates(people, "zed")).toEqual([]);
  });
});

describe("inserting a pick", () => {
  it("replaces the query with the full name and moves the caret past it", () => {
    expect(insertMention("hi @sa how", 3, 6, "Sarah Kohl")).toEqual({
      text: "hi @Sarah Kohl how",
      caret: 15,
    });
  });

  it("adds a space at the end of the text", () => {
    expect(insertMention("hi @sa", 3, 6, "Sam")).toEqual({ text: "hi @Sam ", caret: 8 });
  });
});

describe("keeping only the mentions the text still holds", () => {
  it("keeps a pick that is still in the text", () => {
    expect(resolveMentions("thanks @Sarah Kohl!", [SARAH])).toEqual(["s"]);
  });

  it("drops a pick that was typed over", () => {
    expect(resolveMentions("thanks @Sarah", [SARAH])).toEqual([]);
  });

  it("does not read @Sam inside @Samantha Ade", () => {
    expect(resolveMentions("cc @Samantha Ade", [SAM, SAMANTHA])).toEqual(["sa"]);
  });

  it("counts a person once however often they are named", () => {
    expect(resolveMentions("@Sam and @Sam", [SAM, SAM])).toEqual(["sam"]);
  });

  it("stops at the cap", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ uid: `u${i}`, name: `P${i}x` }));
    const text = many.map((p) => `@${p.name}`).join(" ");
    expect(resolveMentions(text, many)).toHaveLength(MAX_MENTIONS);
  });
});

describe("drawing mentions", () => {
  it("splits out the stored mentions and leaves the rest as text", () => {
    expect(splitMentions("hey @Sarah Kohl, look", [SARAH])).toEqual([
      { kind: "text", text: "hey " },
      { kind: "mention", text: "@Sarah Kohl", uid: "s" },
      { kind: "text", text: ", look" },
    ]);
  });

  it("prefers the longer name", () => {
    expect(splitMentions("@Samantha Ade hi", [SAM, SAMANTHA])[0]).toEqual({
      kind: "mention",
      text: "@Samantha Ade",
      uid: "sa",
    });
  });

  it("does not highlight a name nobody picked", () => {
    expect(splitMentions("hey @Sarah Kohl", [])).toEqual([{ kind: "text", text: "hey @Sarah Kohl" }]);
  });
});

describe("reading a stored list", () => {
  it("keeps strings and drops anything else", () => {
    expect(readMentions(["a", 3, "", null, "b"])).toEqual(["a", "b"]);
    expect(readMentions("a")).toEqual([]);
  });
});
