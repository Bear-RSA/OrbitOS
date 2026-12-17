import type { Presence } from "@/lib/members/presence";

/* ------------------------------------------------------------------ */
/*  The virtual office, planned                                        */
/*                                                                     */
/*  Where everything stands in the 3D office, and where everyone is.   */
/*  The page draws it (`components/office/world`); nothing here knows  */
/*  about three.js or pixels, so the plan can be tested on its own.    */
/*                                                                     */
/*  The floor, seen from the front, mirrored about its middle: meeting */
/*  rooms in pairs along the back wall either side of the brand sign,  */
/*  the coffee lounge in the middle with a matching block of cubicles  */
/*  either side, and a wing down each side with two rooms: the         */
/*  directors' offices (Owner top left, then Executives) and HR at the */
/*  front of the right wing. Where a person is follows their presence: */
/*                                                                     */
/*    available, focused, busy, dnd   at their own cubicle or office   */
/*    in a call                       a meeting room, one per call,    */
/*                                    everyone on it round one table;  */
/*                                    the room it was started from, if */
/*                                    nobody else has it               */
/*    away                            the lounge                       */
/*    offline                         not in; their cubicle stays,     */
/*                                    its screen dark                  */
/*                                                                     */
/*  The office grows with the team: a row of cubicles for every few    */
/*  people, and a wider floor, two more rooms at a time, when more     */
/*  calls run than two rooms hold.                                     */
/*  Units are metres-ish; the origin is the middle of the floor, x     */
/*  runs right and z towards the viewer. Pure and deterministic.       */
/* ------------------------------------------------------------------ */

export interface WorldPerson {
  id: string;
  name: string;
  departmentId?: string | null;
  presence: Presence;
  /** 2 for the Owner, 1 for an Executive (a director), 0 for everyone else. Directors get the private offices. */
  seniority?: number;
}

export interface WorldDepartment {
  id: string;
  name: string;
  /** "r g b", as `DEPARTMENT_TINTS` gives it. */
  rgb: string;
}

/** A call running now: who is on it, and when it started (oldest calls keep their room). */
export interface WorldCall {
  id: string;
  participants: string[];
  startedMs: number;
  /** The meeting room it was started from (one of `ROOM_IDS`), which it gets if nobody else has it. */
  roomId?: string | null;
}

/** One meeting's people, and the room they asked for. */
export interface CallGroup {
  callId: string | null;
  ids: string[];
  roomId?: string;
}

export type SeatKind = "desk" | "office" | "meeting" | "lounge" | "hr";

export interface WorldSeat {
  id: string;
  kind: SeatKind;
  /** The meeting room's id, "cubicles" or "lounge". */
  areaId: string;
  x: number;
  z: number;
  /** Which way a person sitting here faces, as a rotation about the vertical. 0 faces the viewer. */
  angle: number;
  /** How much higher the seat is than a chair's (sofas are deeper). */
  lift: number;
  /** "Atlas · Chair 3", "Cubicle 5", "Lounge sofa". */
  label: string;
}

export interface Cubicle {
  index: number;
  /** The desk's centre. Its chair is seat `desk-{index}`, in front of it. */
  x: number;
  z: number;
  ownerId: string | null;
  /** The owner's department colour, "r g b", or null for the default. */
  rgb: string | null;
  /** The screen is on while its owner is in. */
  lit: boolean;
  /** Left to right within its block. */
  column: number;
  /** Which block: -1 left of the lounge, 1 right of it. Its outer side is towards the wing. */
  side: -1 | 1;
  /** The column nearest the lounge, which closes its block with a partition on that side too. */
  inner: boolean;
}

export interface MeetingRoom {
  id: string;
  name: string;
  x: number;
  z: number;
  w: number;
  d: number;
  /** Index into the room colours. */
  colour: number;
  /** The call meeting here, if any. */
  callId: string | null;
  /** Who is in it, in seat order. */
  occupantIds: string[];
  /** Where to walk to go in. */
  door: [number, number];
}

/** A room in one of the two wings down the sides of the floor. */
interface WingRoom {
  x: number;
  z: number;
  w: number;
  d: number;
  /** -1 the left wing, 1 the right. Its door is on the side facing the floor. */
  side: -1 | 1;
  /** 0 at the back of the wing, 1 at the front. */
  row: 0 | 1;
  door: [number, number];
}

/** A director's private office, in the wings. */
export interface DirectorOffice extends WingRoom {
  index: number;
  ownerId: string | null;
  /** The computer is on while its owner is in. */
  lit: boolean;
}

/** The HR office, at the front of the right wing. Its computer opens HR. */
export type HrOffice = WingRoom;

export interface Lounge {
  x: number;
  z: number;
  w: number;
  d: number;
  door: [number, number];
}

/** Where one person is: in a seat, or standing on a spot. */
export interface Placement {
  personId: string;
  area: SeatKind;
  areaId: string;
  seatId: string | null;
  x: number;
  z: number;
  angle: number;
}

export interface WorldPlan {
  halfW: number;
  halfD: number;
  /** Half the width between the wings: the meeting rooms, the cubicles and the lounge. */
  coreHalfW: number;
  rooms: MeetingRoom[];
  cubicles: Cubicle[];
  offices: DirectorOffice[];
  hr: HrOffice;
  lounge: Lounge;
  /** Where the brand sign hangs on the back wall, between the meeting rooms: the middle. */
  signX: number;
  seats: WorldSeat[];
  placements: Placement[];
  /** Decorative plants: x, z, size. */
  plants: [number, number, number][];
}

/* ---------- the building's measurements ---------- */

export const ROOM_NAMES = ["Atlas", "Nova", "Orion", "Vega"] as const;
export const ROOM_IDS: readonly string[] = ROOM_NAMES.map((n) => n.toLowerCase());
export const DIRECTOR_OFFICES = 3;
/** The width of each wing down the sides of the floor. */
const WING_W = 5.4;
export const MAX_ROOMS = ROOM_NAMES.length;
const ROOM_W = 9.7;
const ROOM_D = 6;
const ROOM_PITCH = 10.1;
/** From the floor's centre line to the inner wall of the first rooms; the brand sign sits between. */
const ROOM_INSET = 2.8;
const CUBICLE_PITCH_X = 3.19;
const CUBICLE_PITCH_Z = 4.1;
/** From the wall of the wing to the middle of the outermost desk: leaves a walkway along the wing. */
const CUBICLE_MARGIN = 2.9;
/** Half a cubicle's width, partition to partition. */
const CUBICLE_HALF = 1.54;
/** From the back wall to the first row of desks. */
const FIRST_DESK_Z = 9.61;
/** The chair sits this far in front of its desk. */
const CHAIR_OFFSET = 1.14;
const LOUNGE_W = 8.14;
const LOUNGE_D = 6.77;
/** The walkway kept clear between the lounge and the desks either side of it. */
const LOUNGE_AISLE = 1.2;

/** Where each director's office is, Owner first, and HR: [side, row]. */
const WING_SLOTS: [-1 | 1, 0 | 1][] = [
  [-1, 0],
  [1, 0],
  [-1, 1],
];
const HR_SLOT: [-1 | 1, 0 | 1] = [1, 1];

/** Around each meeting table: two facing first, so a pair of callers sit opposite each other. */
const MEETING_SEATS: [number, number, number][] = [
  [-0.77, 1.42, Math.PI],
  [-0.77, -1.42, 0],
  [0.77, 1.42, Math.PI],
  [0.77, -1.42, 0],
  [-2.32, 1.42, Math.PI],
  [-2.32, -1.42, 0],
  [2.32, 1.42, Math.PI],
  [2.32, -1.42, 0],
  [-3.52, 0, Math.PI / 2],
  [3.52, 0, -Math.PI / 2],
];
export const SEATS_PER_ROOM = MEETING_SEATS.length;

/** Lounge furniture, from the lounge's centre: mirrored about its middle, like the floor. */
export const LOUNGE_LAYOUT = {
  sofaA: { x: -2.45, z: 0.25, angle: Math.PI / 2 },
  sofaB: { x: 2.45, z: 0.25, angle: -Math.PI / 2 },
  coffeeTable: { x: 0, z: 0.25 },
  bar: { x: 0, z: -2.55, w: 3.2, d: 1.0 },
  // Only by the bar at the back: plants at the front corners stood in the way in.
  plants: [
    [-3.6, -2.75, 1.0],
    [3.6, -2.75, 1.0],
  ] as [number, number, number][],
};

/** Where people who are away stand once the sofas are full: x, z, angle. Mirrored pairs. */
const LOUNGE_STANDING: [number, number, number][] = [
  [-0.9, 2.3, Math.PI],
  [0.9, 2.3, Math.PI],
  [-1.25, -1.5, 0],
  [1.25, -1.5, 0],
  [-3.75, 1.35, Math.PI / 2],
  [3.75, 1.35, -Math.PI / 2],
  [-2.1, 2.55, Math.PI],
  [2.1, 2.55, Math.PI],
];

const byName = (a: WorldPerson, b: WorldPerson) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id.localeCompare(b.id);

const atDesk = (p: Presence) => p !== "in-call" && p !== "away" && p !== "offline";

/**
 * Who meets where. Each call running now gets a room, oldest call first, and
 * keeps only the people the roster says are in a call. Anyone in a call that
 * isn't visible here (a scheduled meeting's room, say) shares one more group.
 */
export function groupCalls(people: WorldPerson[], calls: WorldCall[]): CallGroup[] {
  const inCall = new Set(people.filter((p) => p.presence === "in-call").map((p) => p.id));
  const placed = new Set<string>();
  const groups: CallGroup[] = [];
  const ordered = [...calls].sort((a, b) => a.startedMs - b.startedMs || a.id.localeCompare(b.id));
  for (const call of ordered) {
    const ids = call.participants.filter((id) => inCall.has(id) && !placed.has(id));
    if (ids.length === 0) continue;
    ids.forEach((id) => placed.add(id));
    groups.push(call.roomId && ROOM_IDS.includes(call.roomId) ? { callId: call.id, ids, roomId: call.roomId } : { callId: call.id, ids });
  }
  const rest = [...people].sort(byName).filter((p) => inCall.has(p.id) && !placed.has(p.id)).map((p) => p.id);
  if (rest.length) groups.push({ callId: null, ids: rest });
  return groups;
}

export function planWorld(
  people: WorldPerson[],
  departments: WorldDepartment[] = [],
  calls: WorldCall[] = []
): WorldPlan {
  const groups = groupCalls(people, calls);
  // Enough rooms for every call, and for the furthest room a call was started from; in pairs, one each side of the sign.
  const furthestAsked = Math.max(-1, ...groups.map((g) => (g.roomId ? ROOM_IDS.indexOf(g.roomId) : -1)));
  const wanted = Math.max(2, Math.min(MAX_ROOMS, Math.max(groups.length, furthestAsked + 1)));
  const roomCount = Math.min(MAX_ROOMS, wanted + (wanted % 2));
  const sideRooms = roomCount / 2;
  // Room to walk: the aisles down the sides and beside the lounge are kept wide enough to pass in.
  const coreHalfW = 3.9 + ROOM_PITCH * sideRooms;
  // A wing down each side.
  const halfW = coreHalfW + WING_W;

  /* Directors first: the Owner, then Executives, by name, three at most. */
  const directors = people
    .filter((p) => (p.seniority ?? 0) > 0)
    .sort((a, b) => (b.seniority ?? 0) - (a.seniority ?? 0) || byName(a, b))
    .slice(0, DIRECTOR_OFFICES);
  const directorIds = new Set(directors.map((p) => p.id));

  /* Cubicles: two matching blocks, left and right of the lounge, as many columns as fit beside it. */
  const reach = coreHalfW - CUBICLE_MARGIN - CUBICLE_HALF - LOUNGE_W / 2 - LOUNGE_AISLE;
  const columns = Math.max(2, Math.floor(reach / CUBICLE_PITCH_X) + 1);
  const perRow = columns * 2;
  const deptOrder = new Map(departments.map((d, i) => [d.id, i]));
  const deptRgb = new Map(departments.map((d) => [d.id, d.rgb]));
  const deskOrder = people.filter((p) => !directorIds.has(p.id)).sort((a, b) => {
    const da = a.departmentId && deptOrder.has(a.departmentId) ? deptOrder.get(a.departmentId)! : departments.length;
    const db = b.departmentId && deptOrder.has(b.departmentId) ? deptOrder.get(b.departmentId)! : departments.length;
    return da - db || byName(a, b);
  });
  const rows = Math.max(2, Math.ceil(deskOrder.length / perRow));
  const halfD = (12.3 + CUBICLE_PITCH_Z * (rows - 1)) / 2;
  const back = -halfD;

  const seats: WorldSeat[] = [];
  const placements: Placement[] = [];

  /* ---------- meeting rooms ---------- */
  const rooms: MeetingRoom[] = [];
  for (let i = 0; i < roomCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const step = Math.floor(i / 2);
    const x = side * (ROOM_INSET + ROOM_W / 2 + ROOM_PITCH * step);
    const z = back + 3.22;
    const id = ROOM_IDS[i];
    rooms.push({ id, name: ROOM_NAMES[i], x, z, w: ROOM_W, d: ROOM_D, colour: i, callId: null, occupantIds: [], door: [x, z + ROOM_D / 2 + 0.73] });
    MEETING_SEATS.forEach(([dx, dz, angle], n) =>
      seats.push({ id: `${id}-${n}`, kind: "meeting", areaId: id, x: x + dx, z: z + dz, angle, lift: 0, label: `${ROOM_NAMES[i]} · Chair ${n + 1}` })
    );
  }

  /* Which room each call gets: the one it was started from, oldest call
     first, if nobody has it yet; otherwise the first free room. With more
     calls than rooms, the extra calls share the last. */
  const roomFor: number[] = [];
  const used = new Set<number>();
  groups.forEach((group, g) => {
    const asked = group.roomId ? ROOM_IDS.indexOf(group.roomId) : -1;
    if (asked >= 0 && asked < rooms.length && !used.has(asked)) {
      roomFor[g] = asked;
      used.add(asked);
    }
  });
  groups.forEach((_, g) => {
    if (roomFor[g] !== undefined) return;
    const free = rooms.findIndex((_, i) => !used.has(i));
    roomFor[g] = free >= 0 ? free : rooms.length - 1;
    if (free >= 0) used.add(free);
  });

  const seatById = new Map(seats.map((s) => [s.id, s]));
  groups.forEach((group, g) => {
    const room = rooms[roomFor[g]];
    if (room.occupantIds.length === 0) room.callId = group.callId;
    for (const id of group.ids) {
      const n = room.occupantIds.length;
      room.occupantIds.push(id);
      if (n < SEATS_PER_ROOM) {
        const seat = seatById.get(`${room.id}-${n}`)!;
        placements.push({ personId: id, area: "meeting", areaId: room.id, seatId: seat.id, x: seat.x, z: seat.z, angle: seat.angle });
      } else {
        // A full room: the rest stand along its front, facing the table.
        const k = n - SEATS_PER_ROOM;
        const x = room.x - 3.6 + (k % 9) * 0.9;
        const z = room.z + 2.3 - Math.floor(k / 9) * 0.6;
        placements.push({ personId: id, area: "meeting", areaId: room.id, seatId: null, x, z, angle: Math.PI });
      }
    }
  });

  /* ---------- cubicles ---------- */
  // The left block's column `c`, counted from the wing inwards; the right block mirrors it.
  const leftX = (c: number) => -coreHalfW + CUBICLE_MARGIN + CUBICLE_PITCH_X * c;
  const cubicleAt = (i: number, ownerId: string | null, rgb: string | null, lit: boolean): Cubicle => {
    const row = Math.floor(i / perRow);
    const k = i % perRow;
    const side: -1 | 1 = k < columns ? -1 : 1;
    // Left to right within the block: the left block from its wing, the right block from the lounge.
    const column = k % columns;
    const x = side < 0 ? leftX(column) : -leftX(columns - 1 - column);
    return {
      index: i,
      x,
      z: back + FIRST_DESK_Z + CUBICLE_PITCH_Z * row,
      ownerId,
      rgb,
      lit,
      column,
      side,
      inner: side < 0 ? column === columns - 1 : column === 0,
    };
  };
  const cubicles: Cubicle[] = deskOrder.map((p, i) =>
    cubicleAt(i, p.id, (p.departmentId && deptRgb.get(p.departmentId)) || null, p.presence !== "offline")
  );
  // Every desk of the rows the floor has stands, owned or not, so both blocks match and a small team's floor isn't bare.
  for (let i = cubicles.length; i < perRow * rows; i++) cubicles.push(cubicleAt(i, null, null, false));
  for (const c of cubicles) {
    const seat: WorldSeat = { id: `desk-${c.index}`, kind: "desk", areaId: "cubicles", x: c.x, z: c.z + CHAIR_OFFSET, angle: Math.PI, lift: 0, label: `Cubicle ${c.index + 1}` };
    seats.push(seat);
    const owner = c.ownerId ? people.find((p) => p.id === c.ownerId) : undefined;
    if (owner && atDesk(owner.presence)) {
      placements.push({ personId: owner.id, area: "desk", areaId: "cubicles", seatId: seat.id, x: seat.x, z: seat.z, angle: seat.angle });
    }
  }

  /* ---------- the wings: directors' offices, and HR ---------- */
  const wingD = halfD; // two rooms down each wing
  const wingRoom = ([side, row]: [-1 | 1, 0 | 1]): WingRoom => {
    const x = side * (halfW - WING_W / 2);
    const z = back + wingD * (row + 0.5);
    return { x, z, w: WING_W, d: wingD, side, row, door: [side * (coreHalfW - 0.75), z] };
  };
  /** The desk chair, behind the desk facing the door, and a visitor's chair across it. */
  const wingChairs = (room: WingRoom, deskId: string, visitId: string, areaId: string, kind: SeatKind, label: string): [WorldSeat, WorldSeat] => [
    { id: deskId, kind, areaId, x: room.x + room.side * 0.95, z: room.z, angle: -room.side * (Math.PI / 2), lift: 0, label },
    { id: visitId, kind, areaId, x: room.x - room.side * 1.15, z: room.z, angle: room.side * (Math.PI / 2), lift: 0, label: `${label} · Visitor` },
  ];

  const offices: DirectorOffice[] = WING_SLOTS.map((slot, i) => {
    const owner = directors[i] ?? null;
    const room = wingRoom(slot);
    const [seat, visit] = wingChairs(room, `office-${i}`, `visit-${i}`, `office-${i}`, "office", `Office ${i + 1}`);
    seats.push(seat, visit);
    if (owner && atDesk(owner.presence)) {
      placements.push({ personId: owner.id, area: "office", areaId: `office-${i}`, seatId: seat.id, x: seat.x, z: seat.z, angle: seat.angle });
    }
    return { ...room, index: i, ownerId: owner?.id ?? null, lit: !!owner && owner.presence !== "offline" };
  });
  const hr: HrOffice = wingRoom(HR_SLOT);
  // Nobody is placed here; anyone may sit at the HR desk, or across it.
  seats.push(...wingChairs(hr, "hr-desk", "hr-visit", "hr", "hr", "HR office"));

  /* ---------- the lounge, in the middle ---------- */
  const lounge: Lounge = { x: 0, z: back + 12.62, w: LOUNGE_W, d: LOUNGE_D, door: [0, back + 12.62 + 2.6] };
  let sofaSeat = 0;
  for (const sofa of [LOUNGE_LAYOUT.sofaA, LOUNGE_LAYOUT.sofaB]) {
    for (const along of [-1, 0, 1]) {
      // Seats along the sofa's length, turned with the sofa.
      const lx = along;
      const lz = 0.1;
      const x = lounge.x + sofa.x + lx * Math.cos(sofa.angle) + lz * Math.sin(sofa.angle);
      const z = lounge.z + sofa.z - lx * Math.sin(sofa.angle) + lz * Math.cos(sofa.angle);
      seats.push({ id: `lounge-${sofaSeat++}`, kind: "lounge", areaId: "lounge", x, z, angle: sofa.angle, lift: 0.1, label: "Lounge sofa" });
    }
  }
  const sofaSeats = seats.filter((s) => s.kind === "lounge");
  const away = [...people].filter((p) => p.presence === "away").sort(byName);
  away.forEach((p, i) => {
    if (i < sofaSeats.length) {
      const s = sofaSeats[i];
      placements.push({ personId: p.id, area: "lounge", areaId: "lounge", seatId: s.id, x: s.x, z: s.z, angle: s.angle });
      return;
    }
    const k = i - sofaSeats.length;
    const [dx, dz, angle] = LOUNGE_STANDING[k % LOUNGE_STANDING.length];
    const round = Math.floor(k / LOUNGE_STANDING.length);
    placements.push({
      personId: p.id,
      area: "lounge",
      areaId: "lounge",
      seatId: null,
      x: lounge.x + dx + Math.sign(dx || 1) * round * 0.42,
      z: lounge.z + dz - round * 0.3,
      angle,
    });
  });

  const plants: [number, number, number][] = [
    [-1.15, back + 0.95, 1.1],
    [1.15, back + 0.95, 1.1],
    // In the dead corner beside the outer meeting rooms, not where the walkways meet.
    [-coreHalfW + 0.7, back + 0.9, 1.1],
    [coreHalfW - 0.7, back + 0.9, 1.1],
    ...LOUNGE_LAYOUT.plants.map(([x, z, s]) => [lounge.x + x, lounge.z + z, s] as [number, number, number]),
  ];

  return { halfW, halfD, coreHalfW, rooms, cubicles, offices, hr, lounge, signX: 0, seats, placements, plants };
}

/** Headcounts for the page's summary line. */
export function officeCounts(people: WorldPerson[]): { here: number; inCall: number; away: number } {
  let here = 0;
  let inCall = 0;
  let away = 0;
  for (const p of people) {
    if (p.presence === "offline") continue;
    here++;
    if (p.presence === "in-call") inCall++;
    if (p.presence === "away") away++;
  }
  return { here, inCall, away };
}
