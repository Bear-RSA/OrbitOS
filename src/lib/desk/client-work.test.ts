import { describe, expect, it } from "vitest";

import { MAX_SETUP_TASKS, parseClientSetup, parseWorkIds, summariseWork } from "./client-work";

describe("setting up a won client's project", () => {
  it("keeps the tasks that have a title, tidied, and a due day only when it is a real one", () => {
    const setup = parseClientSetup({
      lead: "lead-abc",
      name: "  Bloom   Dental website ",
      tasks: [{ title: " Kick-off  call ", due: "2026-12-21" }, { title: "" }, "Collect the logo", { title: "Go live", due: "next week" }],
    });
    expect(setup).toEqual({
      lead: "lead-abc",
      name: "Bloom Dental website",
      tasks: [
        { title: "Kick-off call", due: "2026-12-21" },
        { title: "Collect the logo", due: null },
        { title: "Go live", due: null },
      ],
    });
  });

  it("refuses a missing client or name, and a task list that is too long", () => {
    expect(parseClientSetup({ name: "X" })).toHaveProperty("error");
    expect(parseClientSetup({ lead: "../leads", name: "X" })).toHaveProperty("error");
    expect(parseClientSetup({ lead: "a", name: "  " })).toHaveProperty("error");
    const many = Array.from({ length: MAX_SETUP_TASKS + 1 }, (_, i) => `Task ${i}`);
    expect(parseClientSetup({ lead: "a", name: "X", tasks: many })).toHaveProperty("error");
  });

  it("looks up only well-formed project ids, once each", () => {
    expect(parseWorkIds("p1, p2,p1,,bad/id")).toEqual(["p1", "p2"]);
    expect(parseWorkIds(null)).toEqual([]);
  });
});

describe("a client's project progress", () => {
  it("counts what is done and lists the open tasks due soonest first", () => {
    const work = summariseWork(
      { id: "p1", name: "Bloom Dental website" },
      [
        { title: "Kick-off call", status: "done", dueDateKey: "2026-12-10" },
        { title: "Design", status: "doing", dueDateKey: "2026-12-20" },
        { title: "Content", status: "todo", dueDateKey: "2026-12-15" },
        { title: "Go live", status: "todo", at: 2 },
        { title: "Review", status: "todo", at: 1 },
      ],
      "2026-12-18"
    );
    expect(work).toMatchObject({ id: "p1", total: 5, done: 1, doing: 1, late: 1, archived: false });
    expect(work.next.map((t) => t.title)).toEqual(["Content", "Design", "Review", "Go live"]);
  });
});
