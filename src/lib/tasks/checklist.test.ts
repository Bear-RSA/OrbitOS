import { describe, expect, it } from "vitest";
import { cleanSubtaskTitle, mentionQueryAt, mentionsIn, splitMentions, subtaskProgress } from "./checklist";

const people = [
  { id: "ann", name: "Ann" },
  { id: "annlee", name: "Ann Lee" },
  { id: "bo", name: "Bo Smith" },
];

describe("cleanSubtaskTitle", () => {
  it("trims and collapses spaces", () => {
    expect(cleanSubtaskTitle("  Send   the invoice ")).toEqual({ title: "Send the invoice" });
  });

  it("refuses empty and overlong titles", () => {
    expect(cleanSubtaskTitle("   ")).toHaveProperty("error");
    expect(cleanSubtaskTitle("x".repeat(201))).toHaveProperty("error");
  });
});

describe("subtaskProgress", () => {
  it("counts done lines", () => {
    expect(
      subtaskProgress([
        { id: "1", title: "a", done: true },
        { id: "2", title: "b", done: false },
      ])
    ).toEqual({ done: 1, total: 2 });
    expect(subtaskProgress([])).toBeNull();
  });
});

describe("mentionsIn", () => {
  it("prefers the longest name", () => {
    expect(mentionsIn("Thanks @Ann Lee", people)).toEqual(["annlee"]);
  });

  it("finds several, case-insensitively", () => {
    expect(mentionsIn("@ann and @bo smith, please check", people).sort()).toEqual(["ann", "bo"]);
  });

  it("ignores names without an @ and partial words", () => {
    expect(mentionsIn("Ann said @Annabel is away", people)).toEqual([]);
  });
});

describe("splitMentions", () => {
  it("marks mentions and keeps the rest as text", () => {
    expect(splitMentions("Hi @Bo Smith!", people)).toEqual([
      { text: "Hi " },
      { text: "@Bo Smith", mention: "bo" },
      { text: "!" },
    ]);
  });
});

describe("mentionQueryAt", () => {
  it("reads the name being typed", () => {
    expect(mentionQueryAt("Ask @jo", 7)).toEqual({ query: "jo", start: 4 });
  });

  it("ignores an email address", () => {
    expect(mentionQueryAt("mail bo@x", 9)).toBeNull();
  });
});
