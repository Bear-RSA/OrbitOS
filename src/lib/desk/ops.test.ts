import { describe, expect, it } from "vitest";
import { applyOps, clean, DeskOpError, docKey, validateOps, type DeskDoc } from "./ops";

const NOW = "2026-12-15T10:00:00.000Z";

describe("validateOps", () => {
  it("accepts operations on known collections", () => {
    expect(validateOps([{ col: "leads", id: "l-1", set: { name: "A" } }])).toHaveLength(1);
  });

  it("rejects an empty or oversized batch", () => {
    expect(() => validateOps([])).toThrow(DeskOpError);
    expect(() => validateOps(Array.from({ length: 51 }, (_, i) => ({ col: "leads", id: `l${i}` })))).toThrow(DeskOpError);
  });

  it("rejects unknown collections and unsafe ids", () => {
    expect(() => validateOps([{ col: "users", id: "x" }])).toThrow(DeskOpError);
    expect(() => validateOps([{ col: "leads", id: "../other" }])).toThrow(DeskOpError);
  });
});

describe("clean", () => {
  it("bounds strings, lists and objects", () => {
    expect((clean("x".repeat(30000)) as string).length).toBe(20000);
    expect((clean(Array.from({ length: 300 }, () => 1)) as unknown[]).length).toBe(200);
    expect(clean(undefined)).toBeNull();
  });
});

describe("applyOps", () => {
  it("adds a record and records who added it", () => {
    const docs = new Map<string, DeskDoc | null>([[docKey("leads", "l1"), null]]);
    const hist = applyOps(docs, [{ col: "leads", id: "l1", set: { name: "Acme", stage: "new" } }], "Thandi", NOW);

    expect(docs.get("leads:l1")).toMatchObject({ name: "Acme", stage: "new", createdBy: "Thandi", updatedBy: "Thandi" });
    expect(hist).toEqual([expect.objectContaining({ act: "added", name: "Acme", by: "Thandi" })]);
  });

  it("records what changed, from and to", () => {
    const docs = new Map<string, DeskDoc | null>([["leads:l1", { name: "Acme", stage: "new" }]]);
    const hist = applyOps(docs, [{ col: "leads", id: "l1", set: { stage: "won" } }], "Sipho", NOW);

    expect(hist[0]).toMatchObject({ act: "changed", ch: [{ k: "stage", from: "new", to: "won" }] });
  });

  it("writes no history when nothing changed", () => {
    const docs = new Map<string, DeskDoc | null>([["leads:l1", { name: "Acme" }]]);
    expect(applyOps(docs, [{ col: "leads", id: "l1", set: { name: "Acme" } }], "Sipho", NOW)).toEqual([]);
  });

  it("summarises tag lists as added and removed", () => {
    const docs = new Map<string, DeskDoc | null>([["leads:l1", { name: "A", tags: ["web", "seo"] }]]);
    const hist = applyOps(docs, [{ col: "leads", id: "l1", set: { tags: ["web", "ads"] } }], "S", NOW);

    expect(hist[0].ch).toEqual([{ k: "tags", add: ["ads"], rem: ["seo"] }]);
  });

  it("appends a note with its time and author", () => {
    const docs = new Map<string, DeskDoc | null>([["leads:l1", { name: "Acme" }]]);
    const hist = applyOps(docs, [{ col: "leads", id: "l1", push: { field: "log", item: { text: "Called" } } }], "S", NOW);

    expect(docs.get("leads:l1")!.log).toEqual([{ text: "Called", t: NOW, by: "S" }]);
    expect(hist[0]).toMatchObject({ act: "noted", text: "Called" });
  });

  it("deletes a record and says so", () => {
    const docs = new Map<string, DeskDoc | null>([["leads:l1", { name: "Acme" }]]);
    const hist = applyOps(docs, [{ col: "leads", id: "l1", del: true }], "S", NOW);

    expect(docs.get("leads:l1")).toBeNull();
    expect(hist[0]).toMatchObject({ act: "deleted", name: "Acme" });
  });

  it("names the finance setting the bank balance", () => {
    const docs = new Map<string, DeskDoc | null>([["settings:finance", null]]);
    const hist = applyOps(docs, [{ col: "settings", id: "finance", set: { balance: 10 } }], "S", NOW);
    expect(hist[0].name).toBe("Bank balance");
  });
});
