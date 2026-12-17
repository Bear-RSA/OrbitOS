import { describe, expect, it } from "vitest";

import { buildMinutes, EMPTY_DESK, MAX_TASK_LENGTH, newNoteLines, officeDeskOf, parseOfficeDesk, timeLeft } from "./desk";

const desk = {
  tasks: [{ id: "t1", text: " Call the bank ", done: false }],
  roomNotes: { atlas: "Agenda", nova: "" },
  sessions: 3,
  timer: { kind: "focus", endsAt: 1_000, before: "auto" },
};

describe("office desk", () => {
  it("accepts a sound desk, trimming tasks and dropping empty notes", () => {
    const parsed = parseOfficeDesk(desk);
    expect(parsed).toEqual({
      ok: true,
      desk: { tasks: [{ id: "t1", text: "Call the bank", done: false }], minutes: [], roomNotes: { atlas: "Agenda" }, sessions: 3, timer: desk.timer },
    });
  });

  it("refuses long or empty tasks, odd room ids and unknown timers", () => {
    expect(parseOfficeDesk({ ...desk, tasks: [{ id: "t", text: "x".repeat(MAX_TASK_LENGTH + 1), done: false }] }).ok).toBe(false);
    expect(parseOfficeDesk({ ...desk, tasks: [{ id: "t", text: "   ", done: false }] }).ok).toBe(false);
    expect(parseOfficeDesk({ ...desk, roomNotes: { "../x": "hi" } }).ok).toBe(false);
    expect(parseOfficeDesk({ ...desk, timer: { kind: "nap", endsAt: 1, before: "auto" } }).ok).toBe(false);
    expect(parseOfficeDesk({ ...desk, timer: { kind: "focus", endsAt: 1, before: "sleepy" } }).ok).toBe(false);
  });

  it("reads a missing desk as an empty one", () => {
    expect(officeDeskOf(undefined)).toEqual(EMPTY_DESK);
  });

  it("counts down in minutes and seconds, never below zero", () => {
    expect(timeLeft(90_500, 0)).toBe("01:31");
    expect(timeLeft(0, 5_000)).toBe("00:00");
  });

  it("keeps minutes, and refuses malformed ones", () => {
    const minutes = [{ id: "m1", room: "Atlas", startedAt: 1, endedAt: 2, attendees: ["Ann"], points: ["Agreed price"], actions: ["Send quote"] }];
    expect(parseOfficeDesk({ ...desk, minutes }).ok).toBe(true);
    expect(parseOfficeDesk({ ...desk, minutes: [{ ...minutes[0], points: "Agreed price" }] }).ok).toBe(false);
  });
});

describe("meeting minutes", () => {
  it("turns the lines written during a call into bullet points", () => {
    expect(newNoteLines("Agenda\n- pricing", "Agenda\n- pricing\n- Agreed R12k a month\n\n2) Launch on the 3rd\n• Owner: Ann")).toEqual([
      "Agreed R12k a month",
      "Launch on the 3rd",
      "Owner: Ann",
    ]);
  });

  it("lists who was there once, and only the tasks added during the call as actions", () => {
    const m = buildMinutes({
      id: "m1",
      room: "Atlas",
      startedAt: 0,
      endedAt: 60_000,
      attendees: ["Ann", "Ben", "Ann"],
      notesBefore: "",
      notesAfter: "Decided to ship",
      tasksBefore: [{ id: "old", text: "Old task", done: false }],
      tasksAfter: [
        { id: "old", text: "Old task", done: false },
        { id: "new", text: "Send the proposal", done: false },
      ],
    });
    expect(m).toEqual({ id: "m1", room: "Atlas", startedAt: 0, endedAt: 60_000, attendees: ["Ann", "Ben"], points: ["Decided to ship"], actions: ["Send the proposal"] });
  });
});
