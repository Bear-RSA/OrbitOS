import { describe, expect, it } from "vitest";

import { departmentForDesk, DESKS, TICKET_TOPICS } from "./topics";

describe("TICKET_TOPICS", () => {
  it("gives every desk topics, and every topic its own id", () => {
    for (const desk of DESKS) expect(TICKET_TOPICS.some((t) => t.desk === desk.id)).toBe(true);
    expect(new Set(TICKET_TOPICS.map((t) => t.id)).size).toBe(TICKET_TOPICS.length);
  });
});

describe("departmentForDesk", () => {
  it("finds a department however its name is written", () => {
    const names = new Map([
      ["a", "Finance Department"],
      ["b", "The Research & Innovation Department"],
      ["c", "ENGINEERING"],
    ]);
    expect(departmentForDesk("FINANCE", names)).toBe("a");
    expect(departmentForDesk("RESEARCH", names)).toBe("b");
    expect(departmentForDesk("ENGINEERING", names)).toBe("c");
    expect(departmentForDesk("RESEARCH", new Map([["d", "R&D"]]))).toBe("d");
  });

  it("prefers the closest name, and finds nothing when there is no such department", () => {
    const names = new Map([
      ["r", "Research"],
      ["ri", "Research and Innovation"],
    ]);
    expect(departmentForDesk("RESEARCH", names)).toBe("ri");
    expect(departmentForDesk("FINANCE", names)).toBeNull();
  });
});
