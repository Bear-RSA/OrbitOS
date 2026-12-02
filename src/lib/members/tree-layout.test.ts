import { describe, expect, it } from "vitest";
import { treePositions } from "@/lib/members/chart-layout";

const card = (id: string, width = 200, kind = "MEMBER") => ({ id, width, kind, name: id });

describe("laying out an unarranged chart as a tree", () => {
  const cards = [card("boss", 200, "OWNER"), card("a"), card("b"), card("dept", 240, "DEPARTMENT"), card("c")];
  const parents = { a: "boss", b: "boss", dept: "boss", c: "dept" };
  const at = treePositions(cards, parents, () => 100);

  it("puts each row below the one above it", () => {
    expect(at.boss.y).toBe(0);
    expect(at.a.y).toBeGreaterThan(at.boss.y + 100);
    expect(at.c.y).toBeGreaterThan(at.dept.y + 100);
  });

  it("centres a boss over the cards beneath it", () => {
    const first = at.a.x;
    const last = at.dept.x + 240;
    expect(at.boss.x + 100).toBeCloseTo((first + last) / 2);
  });

  it("keeps siblings from overlapping, people before departments", () => {
    expect(at.a.x + 200).toBeLessThanOrEqual(at.b.x);
    expect(at.b.x + 200).toBeLessThanOrEqual(at.dept.x);
  });

  it("makes a row as tall as its tallest card", () => {
    const tall = treePositions(cards, parents, (id) => (id === "dept" ? 300 : 100));
    expect(tall.c.y).toBeGreaterThanOrEqual(tall.dept.y + 300);
  });

  it("survives a cycle in the wiring", () => {
    const loop = treePositions([card("x"), card("y")], { x: "y", y: "x" }, () => 100);
    expect(Object.keys(loop).sort()).toEqual(["x", "y"]);
  });

  it("sets unconnected cards side by side", () => {
    const loose = treePositions([card("p"), card("q")], {}, () => 100);
    expect(loose.p.y).toBe(loose.q.y);
    expect(loose.p.x + 200).toBeLessThan(loose.q.x);
  });
});
