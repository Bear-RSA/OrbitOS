import { describe, expect, it } from "vitest";
import { eventFigures, goalFigures, occurrences, prospectFigures } from "./stats";
import { defaultPipeline } from "./pipeline";

const TODAY = "2026-12-15";

describe("goalFigures", () => {
  it("adds up saved and targets across active goals only", () => {
    const f = goalFigures(
      [
        { title: "Emergency fund", target: 10000, saved: 4000, deadline: "2027-06-30", start: "2026-06-30" },
        { title: "HYROX tickets", target: 2000, saved: 2000, deadline: "2027-02-01" },
        { title: "Old goal", target: 999, saved: 0, archived: true },
      ],
      TODAY
    );
    expect(f).toMatchObject({ active: 2, saved: 6000, target: 12000, toSave: 6000, pct: 50 });
    expect(f.next).toEqual({ title: "HYROX tickets", deadline: "2027-02-01" });
    expect(f.items.map((g) => [g.title, g.pct, g.status])).toEqual([
      ["HYROX tickets", 100, "done"],
      ["Emergency fund", 40, "behind"],
    ]);
  });

  it("counts a goal behind its straight-line pace as off track", () => {
    // Half the time gone, a tenth saved: behind. A met target is on track.
    const f = goalFigures(
      [
        { title: "Behind", target: 1000, saved: 100, start: "2026-06-15", deadline: "2027-06-15" },
        { title: "Done", target: 500, saved: 500, deadline: "2027-01-01" },
      ],
      TODAY
    );
    expect(f.onTrack).toBe(1);
  });

  it("is all zeros with no goals", () => {
    expect(goalFigures([], TODAY)).toMatchObject({ active: 0, pct: 0, next: null });
  });
});

describe("occurrences", () => {
  it("lists a weekly event on each week inside the range", () => {
    expect(occurrences({ date: "2026-12-01", repeat: "weekly" }, "2026-12-10", "2026-12-31")).toEqual([
      "2026-12-15",
      "2026-12-22",
      "2026-12-29",
    ]);
  });

  it("keeps a monthly event on the last day for short months", () => {
    expect(occurrences({ date: "2026-01-31", repeat: "monthly" }, "2026-02-01", "2026-03-31")).toEqual([
      "2026-02-28",
      "2026-03-31",
    ]);
  });

  it("stops at the event's end date", () => {
    expect(occurrences({ date: "2026-12-01", repeat: "weekly", end: "2026-12-09" }, "2026-12-01", "2026-12-31")).toEqual([
      "2026-12-01",
      "2026-12-08",
    ]);
  });
});

describe("eventFigures", () => {
  it("counts this month, the next 60 days by brand, people met and leads from events", () => {
    const f = eventFigures(
      [
        { title: "Durban tech mixer", brand: "MiraiStack", date: "2026-12-20", met: "Thandi\nSipho\n" },
        { title: "Saturday run", brand: "FitSocial", date: "2026-12-05", repeat: "weekly" },
        { title: "Called off", brand: "MiraiStack", date: "2026-12-18", status: "Cancelled" },
      ],
      [{ source: "Event: Durban tech mixer" }, { source: "Referral" }],
      TODAY
    );
    // December: the mixer, the cancelled one, and four Saturday runs (5, 12, 19, 26).
    expect(f.thisMonth).toBe(6);
    expect(f.miraiNext60).toBe(1);
    expect(f.fitSocialNext60).toBe(9);
    expect(f.peopleMet).toBe(2);
    expect(f.leadsFromEvents).toBe(1);
    expect(f.soon).toBe(10);
    expect(f.upcoming).toHaveLength(4);
    expect(f.upcoming.map((e) => e.date)).toEqual(["2026-12-19", "2026-12-20", "2026-12-26", "2027-01-02"]);
  });
});

describe("prospectFigures", () => {
  it("matches the desk's pipeline figures", () => {
    const f = prospectFigures(
      [
        { name: "A", stage: "Not contacted" },
        { name: "B", stage: "Contacted", next: "2026-12-14" },
        { name: "C", stage: "Replied", next: "2026-12-20" },
        { name: "D", stage: "Deposit paid (won)", price: 2499 },
        { name: "E", stage: "Lost / opted out", next: "2026-12-01" },
        { name: "T1", kind: "tender", stage: "Submitted", next: "2026-12-15" },
        { name: "T2", kind: "tender", stage: "Not started", next: "2026-12-01" },
      ],
      [{ status: "Sent" }, { status: "Draft" }, { sentAt: "2026-12-01" }],
      TODAY,
      defaultPipeline(true)
    );
    expect(f).toEqual({
      leads: 5,
      contacted: 4,
      proposalsSent: 2,
      responded: 2,
      responseRate: 50,
      followUpsDue: 2,
      tendersApplied: 1,
      tendersWaiting: 1,
      won: 1,
      wonValue: 2499,
      stages: [
        { label: "Not contacted", count: 1 },
        { label: "Contacted", count: 1 },
        { label: "Replied", count: 1 },
        { label: "Call booked", count: 0 },
        { label: "Scope confirmed", count: 0 },
        { label: "Quote accepted", count: 0 },
        { label: "Won", count: 1 },
      ],
      due: [
        { name: "B", stage: "Contacted", next: "2026-12-14" },
        { name: "T1", stage: "Submitted", next: "2026-12-15" },
      ],
    });
  });
});

describe("prospectFigures with a workspace's own pipeline", () => {
  it("lists that pipeline's open stages and counts old stage names by meaning", () => {
    const f = prospectFigures(
      [{ name: "A", stage: "" }, { name: "B", stage: "Call booked" }, { name: "C", stage: "Site visit booked" }, { name: "D", stage: "Deposit paid" }],
      [],
      "2026-12-19",
      { template: "trades", moves: "free", stages: [
        { name: "New enquiry", role: "new" }, { name: "Site visit booked", role: "meeting" }, { name: "Deposit paid", role: "won" }, { name: "Lost", role: "lost" },
      ] }
    );
    expect(f.stages).toEqual([{ label: "New enquiry", count: 1 }, { label: "Site visit booked", count: 2 }, { label: "Won", count: 1 }]);
    expect(f.won).toBe(1);
  });
});
