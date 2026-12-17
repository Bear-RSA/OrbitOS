import { describe, expect, it } from "vitest";

import { groupCalls, officeCounts, planWorld, SEATS_PER_ROOM, type WorldPerson } from "./world-plan";

const person = (id: string, presence: WorldPerson["presence"], departmentId: string | null = null): WorldPerson => ({
  id,
  name: id.toUpperCase(),
  departmentId,
  presence,
});

describe("planWorld", () => {
  it("seats everyone who is in at their own cubicle, and leaves the offline out", () => {
    const plan = planWorld([person("a", "available"), person("b", "focused"), person("c", "offline")]);
    const ids = plan.placements.map((p) => p.personId).sort();
    expect(ids).toEqual(["a", "b"]);
    for (const p of plan.placements) {
      expect(p.area).toBe("desk");
      const seat = plan.seats.find((s) => s.id === p.seatId)!;
      const cubicle = plan.cubicles[Number(seat.id.slice(5))];
      expect(cubicle.ownerId).toBe(p.personId);
    }
    // The offline person keeps a desk, dark.
    const dark = plan.cubicles.find((c) => c.ownerId === "c")!;
    expect(dark.lit).toBe(false);
  });

  it("puts everyone on one call round the same meeting table", () => {
    const people = [person("a", "in-call"), person("b", "in-call"), person("c", "available")];
    const plan = planWorld(people, [], [{ id: "call1", participants: ["a", "b"], startedMs: 1 }]);
    const inRoom = plan.placements.filter((p) => p.area === "meeting");
    expect(inRoom.map((p) => p.personId).sort()).toEqual(["a", "b"]);
    expect(new Set(inRoom.map((p) => p.areaId)).size).toBe(1);
    const room = plan.rooms.find((r) => r.id === inRoom[0].areaId)!;
    expect(room.callId).toBe("call1");
    // The first two face each other across the table.
    const [s1, s2] = inRoom.map((p) => plan.seats.find((s) => s.id === p.seatId)!);
    expect(s1.x).toBeCloseTo(s2.x);
    expect(s1.z).not.toBeCloseTo(s2.z);
  });

  it("gives separate calls separate rooms, and the oldest call keeps the first", () => {
    const people = ["a", "b", "c", "d"].map((id) => person(id, "in-call"));
    const plan = planWorld(people, [], [
      { id: "late", participants: ["c", "d"], startedMs: 20 },
      { id: "early", participants: ["a", "b"], startedMs: 10 },
    ]);
    const roomOf = (id: string) => plan.placements.find((p) => p.personId === id)!.areaId;
    expect(roomOf("a")).toBe(roomOf("b"));
    expect(roomOf("c")).toBe(roomOf("d"));
    expect(roomOf("a")).not.toBe(roomOf("c"));
    expect(plan.rooms[0].callId).toBe("early");
  });

  it("adds rooms in pairs and widens the floor when more calls run than two rooms hold", () => {
    const people = ["a", "b", "c"].map((id) => person(id, "in-call"));
    const calls = people.map((p, i) => ({ id: `call${i}`, participants: [p.id], startedMs: i }));
    const two = planWorld(people.slice(0, 2), [], calls.slice(0, 2));
    const three = planWorld(people, [], calls);
    expect(two.rooms).toHaveLength(2);
    expect(three.rooms).toHaveLength(4);
    expect(three.halfW).toBeGreaterThan(two.halfW);
  });

  it("is a mirror image about the middle of the floor", () => {
    const people = Array.from({ length: 9 }, (_, i) => person(`p${i}`, "available"));
    for (const plan of [planWorld(people), planWorld(people, [], [1, 2, 3].map((i) => ({ id: `c${i}`, participants: [], startedMs: i })))]) {
      const mirrored = (xs: number[]) => {
        const sorted = [...xs].sort((a, b) => a - b);
        sorted.forEach((x, i) => expect(x).toBeCloseTo(-sorted[sorted.length - 1 - i]));
      };
      mirrored(plan.rooms.map((r) => r.x));
      mirrored(plan.cubicles.map((c) => c.x));
      mirrored([...plan.offices.map((o) => o.x), plan.hr.x]);
      mirrored(plan.plants.map(([x]) => x));
      expect(plan.lounge.x).toBe(0);
      expect(plan.signX).toBe(0);
      expect(plan.cubicles.filter((c) => c.side < 0)).toHaveLength(plan.cubicles.length / 2);
    }
  });

  it("keeps the cubicles clear of the lounge and inside the wings", () => {
    const plan = planWorld(Array.from({ length: 20 }, (_, i) => person(`p${i}`, "available")));
    for (const c of plan.cubicles) {
      expect(Math.abs(c.x) - 1.54).toBeGreaterThan(plan.lounge.w / 2);
      expect(Math.abs(c.x) + 1.54).toBeLessThan(plan.coreHalfW);
    }
  });

  it("groups people in a call no visible call names", () => {
    const groups = groupCalls([person("a", "in-call"), person("b", "in-call")], []);
    expect(groups).toEqual([{ callId: null, ids: ["a", "b"] }]);
  });

  it("ignores call participants the roster doesn't show as in a call", () => {
    const groups = groupCalls([person("a", "in-call"), person("b", "dnd")], [{ id: "x", participants: ["a", "b"], startedMs: 0 }]);
    expect(groups).toEqual([{ callId: "x", ids: ["a"] }]);
  });

  it("stands the overflow of a full meeting room along its front", () => {
    const ids = Array.from({ length: SEATS_PER_ROOM + 2 }, (_, i) => `p${String(i).padStart(2, "0")}`);
    const plan = planWorld(ids.map((id) => person(id, "in-call")), [], [{ id: "big", participants: ids, startedMs: 0 }]);
    const standing = plan.placements.filter((p) => p.area === "meeting" && p.seatId === null);
    expect(standing).toHaveLength(2);
  });

  it("sends people who are away to the lounge, sofas first", () => {
    const plan = planWorld(Array.from({ length: 8 }, (_, i) => person(`a${i}`, "away")));
    const lounge = plan.placements.filter((p) => p.area === "lounge");
    expect(lounge).toHaveLength(8);
    expect(lounge.filter((p) => p.seatId).length).toBe(6);
  });

  it("adds rows of cubicles as the team grows and keeps departments together", () => {
    const small = planWorld([person("a", "available")]);
    const people = Array.from({ length: 13 }, (_, i) => person(`p${i}`, "available", i % 2 ? "sales" : "ops"));
    const big = planWorld(people, [
      { id: "ops", name: "Ops", rgb: "1 2 3" },
      { id: "sales", name: "Sales", rgb: "4 5 6" },
    ]);
    expect(big.halfD).toBeGreaterThan(small.halfD);
    const owned = big.cubicles.filter((c) => c.ownerId);
    expect(owned.slice(0, 7).every((c) => c.rgb === "1 2 3")).toBe(true);
    expect(owned.slice(7).every((c) => c.rgb === "4 5 6")).toBe(true);
  });

  it("never seats two people in one chair", () => {
    const people = [
      ...Array.from({ length: 6 }, (_, i) => person(`c${i}`, "in-call")),
      ...Array.from({ length: 9 }, (_, i) => person(`w${i}`, "busy")),
      ...Array.from({ length: 4 }, (_, i) => person(`a${i}`, "away")),
    ];
    const plan = planWorld(people, [], [{ id: "k", participants: ["c0", "c1", "c2"], startedMs: 0 }]);
    const seatIds = plan.placements.map((p) => p.seatId).filter(Boolean);
    expect(new Set(seatIds).size).toBe(seatIds.length);
    expect(plan.placements).toHaveLength(people.length);
  });

  it("meets in the room a call was started from", () => {
    const people = ["a", "b"].map((id) => person(id, "in-call"));
    const plan = planWorld(people, [], [{ id: "m", participants: ["a", "b"], startedMs: 0, roomId: "nova" }]);
    expect(plan.placements.every((p) => p.areaId === "nova")).toBe(true);
    expect(plan.rooms.find((r) => r.id === "nova")!.callId).toBe("m");
  });

  it("opens enough rooms for the room asked for, and gives a taken room's latecomer the next free one", () => {
    const people = ["a", "b", "c"].map((id) => person(id, "in-call"));
    const plan = planWorld(people, [], [
      { id: "first", participants: ["a"], startedMs: 1, roomId: "orion" },
      { id: "second", participants: ["b"], startedMs: 2, roomId: "orion" },
      { id: "third", participants: ["c"], startedMs: 3 },
    ]);
    expect(plan.rooms).toHaveLength(4);
    const roomOf = (id: string) => plan.placements.find((p) => p.personId === id)!.areaId;
    expect(roomOf("a")).toBe("orion");
    expect(new Set([roomOf("a"), roomOf("b"), roomOf("c")]).size).toBe(3);
  });

  it("ignores a room that doesn't exist", () => {
    const plan = planWorld([person("a", "in-call")], [], [{ id: "x", participants: ["a"], startedMs: 0, roomId: "basement" }]);
    expect(plan.placements[0].areaId).toBe("atlas");
  });

  it("is the same plan for the same people", () => {
    const people = [person("b", "available"), person("a", "away"), person("c", "in-call")];
    expect(planWorld(people)).toEqual(planWorld([...people].reverse()));
  });
});

describe("directors' offices", () => {
  const director = (id: string, seniority: number, presence: WorldPerson["presence"] = "available"): WorldPerson => ({ ...person(id, presence), seniority });

  it("gives the Owner the first office and Executives the next, three at most", () => {
    const plan = planWorld([person("m", "available"), director("e2", 1), director("own", 2), director("e1", 1), director("e3", 1)]);
    expect(plan.offices.map((o) => o.ownerId)).toEqual(["own", "e1", "e2"]);
    // The fourth director keeps a cubicle; directors with an office don't get one too.
    expect(plan.cubicles.filter((c) => c.ownerId).map((c) => c.ownerId).sort()).toEqual(["e3", "m"]);
  });

  it("seats a director who is in at their office desk, and leaves an empty office dark", () => {
    const plan = planWorld([director("own", 2), director("ex", 1, "offline")]);
    const at = plan.placements.find((p) => p.personId === "own")!;
    expect(at).toMatchObject({ area: "office", areaId: "office-0", seatId: "office-0" });
    expect(plan.placements.find((p) => p.personId === "ex")).toBeUndefined();
    expect(plan.offices[1]).toMatchObject({ ownerId: "ex", lit: false });
    expect(plan.offices[2].ownerId).toBeNull();
  });

  it("still sends a director on a call to the meeting room", () => {
    const plan = planWorld([director("own", 2, "in-call")]);
    expect(plan.placements[0].area).toBe("meeting");
  });

  it("keeps the offices in the wings, inside the floor and outside the middle", () => {
    const plan = planWorld([person("a", "available")]);
    for (const o of [...plan.offices, plan.hr]) {
      expect(Math.abs(o.x) + o.w / 2).toBeCloseTo(plan.halfW);
      expect(Math.abs(o.x) - o.w / 2).toBeCloseTo(plan.coreHalfW);
      expect(Math.abs(o.z) + o.d / 2).toBeLessThanOrEqual(plan.halfD + 1e-9);
    }
    // The Owner's office is top left, two each side.
    expect(plan.offices[0]).toMatchObject({ side: -1, row: 0 });
    expect([...plan.offices, plan.hr].filter((o) => o.side < 0)).toHaveLength(2);
  });

  it("puts the HR office at the front of the right wing, below a director's, with two free chairs", () => {
    const plan = planWorld([person("a", "available")]);
    const above = plan.offices.find((o) => o.side === 1 && o.row === 0)!;
    expect(plan.hr.side).toBe(1);
    expect(plan.hr.x).toBeCloseTo(above.x);
    expect(plan.hr.z - plan.hr.d / 2).toBeCloseTo(above.z + above.d / 2);
    expect(plan.hr.z + plan.hr.d / 2).toBeCloseTo(plan.halfD);
    expect(plan.seats.filter((s) => s.areaId === "hr").map((s) => s.id)).toEqual(["hr-desk", "hr-visit"]);
    expect(plan.placements.some((p) => p.areaId === "hr")).toBe(false);
  });
});

describe("officeCounts", () => {
  it("counts who is here, in a call and away", () => {
    expect(officeCounts([person("a", "in-call"), person("b", "away"), person("c", "offline"), person("d", "dnd")])).toEqual({
      here: 3,
      inCall: 1,
      away: 1,
    });
  });
});
