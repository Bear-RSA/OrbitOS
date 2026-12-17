import type { Presence } from "@/lib/members/presence";

/* ------------------------------------------------------------------ */
/*  The virtual office, planned                                        */
/*                                                                     */
/*  Where everything stands in the 3D office, and where everyone is.   */
/*  The page draws it (`components/office/world`); nothing here knows  */
/*  about three.js or pixels, so the plan can be tested on its own.    */
/*                                                                     */
/*  The floor, seen from the front: meeting rooms along the back wall  */
/*  either side of the brand sign, cubicles on the left, the coffee    */
/*  lounge in the middle, and three private offices down the right for */
/*  the directors (Owner, then Executives). Where a person is follows  */
/*  their presence:                                                    */
/*                                                                     */
/*    available, focused, busy, dnd   at their own cubicle or office   */
/*    in a call                       a meeting room, one per call,    */
/*                                    everyone on it round one table   */
/*    away                            the lounge                       */
/*    offline                         not in; their cubicle stays,     */
/*                                    its screen dark                  */
/*                                                                     */
/*  The office grows with the team: a row of cubicles for every few    */
/*  people, and a wider floor when more calls run than two rooms hold. */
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
}

export type SeatKind = "desk" | "office" | "meeting" | "lounge";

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
  column: number;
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

/** A director's private office, down the right of the floor. */
export interface DirectorOffice {
  index: number;
  x: number;
  z: number;
  w: number;
  d: number;
  ownerId: string | null;
  /** The computer is on while its owner is in. */
  lit: boolean;
  door: [number, number];
}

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
  rooms: MeetingRoom[];
  cubicles: Cubicle[];
  offices: DirectorOffice[];
  lounge: Lounge;
  /** Where the brand sign hangs on the back wall, between the meeting rooms. */
  signX: number;
  seats: WorldSeat[];
  placements: Placement[];
  /** Decorative plants: x, z, size. */
  plants: [number, number, number][];
}

/* ---------- the building's measurements ---------- */

export const ROOM_NAMES = ["Atlas", "Nova", "Orion", "Vega"] as const;
export const DIRECTOR_OFFICES = 3;
/** The width of the directors' wing down the right of the floor. */
const WING_W = 5.4;
export const MAX_ROOMS = ROOM_NAMES.length;
const ROOM_W = 9.7;
const ROOM_D = 6;
const ROOM_PITCH = 10.1;
/** From the floor's centre line to the inner wall of the first rooms; the brand sign sits between. */
const ROOM_INSET = 2.8;
const CUBICLE_PITCH_X = 3.19;
const CUBICLE_PITCH_Z = 4.1;
/** From the back wall to the first row of desks. */
const FIRST_DESK_Z = 9.61;
/** The chair sits this far in front of its desk. */
const CHAIR_OFFSET = 1.14;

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

/** Lounge furniture, from the lounge's centre. */
export const LOUNGE_LAYOUT = {
  sofaA: { x: -0.08, z: -1.68, angle: 0 },
  sofaB: { x: 3.08, z: 0.32, angle: -Math.PI / 2 },
  coffeeTable: { x: 0.35, z: 0.26 },
  bar: { x: -2.05, z: 2.72, w: 2.54, d: 1.12 },
  plants: [
    [3.67, 2.64, 1.15],
    [-3.42, -2.12, 0.9],
    [4.22, -2.81, 1.03],
  ] as [number, number, number][],
};

/** Where people who are away stand once the sofas are full: x, z, angle. */
const LOUNGE_STANDING: [number, number, number][] = [
  [-2.6, 1.55, 0],
  [-1.45, 1.55, 0],
  [-3.25, -0.2, Math.PI / 2],
  [1.45, 1.75, Math.PI],
  [0.2, 1.85, Math.PI],
  [-1.15, 0.25, Math.PI / 2],
  [-2.3, -0.75, Math.PI / 3],
  [1.9, 0.9, -Math.PI / 2],
];

const byName = (a: WorldPerson, b: WorldPerson) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id.localeCompare(b.id);

const atDesk = (p: Presence) => p !== "in-call" && p !== "away" && p !== "offline";

/**
 * Who meets where. Each call running now gets a room, oldest call first, and
 * keeps only the people the roster says are in a call. Anyone in a call that
 * isn't visible here (a scheduled meeting's room, say) shares one more group.
 */
export function groupCalls(people: WorldPerson[], calls: WorldCall[]): { callId: string | null; ids: string[] }[] {
  const inCall = new Set(people.filter((p) => p.presence === "in-call").map((p) => p.id));
  const placed = new Set<string>();
  const groups: { callId: string | null; ids: string[] }[] = [];
  const ordered = [...calls].sort((a, b) => a.startedMs - b.startedMs || a.id.localeCompare(b.id));
  for (const call of ordered) {
    const ids = call.participants.filter((id) => inCall.has(id) && !placed.has(id));
    if (ids.length === 0) continue;
    ids.forEach((id) => placed.add(id));
    groups.push({ callId: call.id, ids });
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
  const roomCount = Math.max(2, Math.min(MAX_ROOMS, groups.length));
  const sideRooms = Math.ceil(roomCount / 2);
  const coreHalfW = 3.1 + ROOM_PITCH * sideRooms;
  // The directors' wing adds its width on the right; everything else shifts left by half of it.
  const halfW = coreHalfW + WING_W / 2;
  const ox = -WING_W / 2;

  /* Directors first: the Owner, then Executives, by name, three at most. */
  const directors = people
    .filter((p) => (p.seniority ?? 0) > 0)
    .sort((a, b) => (b.seniority ?? 0) - (a.seniority ?? 0) || byName(a, b))
    .slice(0, DIRECTOR_OFFICES);
  const directorIds = new Set(directors.map((p) => p.id));

  /* Cubicles fill the left of the floor, a column for every pitch it has room for. */
  const columns = Math.max(4, Math.floor((coreHalfW + 0.2 - 2.18) / CUBICLE_PITCH_X + 0.5));
  const deptOrder = new Map(departments.map((d, i) => [d.id, i]));
  const deptRgb = new Map(departments.map((d) => [d.id, d.rgb]));
  const deskOrder = people.filter((p) => !directorIds.has(p.id)).sort((a, b) => {
    const da = a.departmentId && deptOrder.has(a.departmentId) ? deptOrder.get(a.departmentId)! : departments.length;
    const db = b.departmentId && deptOrder.has(b.departmentId) ? deptOrder.get(b.departmentId)! : departments.length;
    return da - db || byName(a, b);
  });
  const rows = Math.max(2, Math.ceil(deskOrder.length / columns));
  const halfD = (12.3 + CUBICLE_PITCH_Z * (rows - 1)) / 2;
  const back = -halfD;

  const seats: WorldSeat[] = [];
  const placements: Placement[] = [];

  /* ---------- meeting rooms ---------- */
  const rooms: MeetingRoom[] = [];
  for (let i = 0; i < roomCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const step = Math.floor(i / 2);
    const x = ox + side * (ROOM_INSET + ROOM_W / 2 + ROOM_PITCH * step);
    const z = back + 3.22;
    const id = ROOM_NAMES[i].toLowerCase();
    rooms.push({ id, name: ROOM_NAMES[i], x, z, w: ROOM_W, d: ROOM_D, colour: i, callId: null, occupantIds: [], door: [x, z + ROOM_D / 2 + 0.73] });
    MEETING_SEATS.forEach(([dx, dz, angle], n) =>
      seats.push({ id: `${id}-${n}`, kind: "meeting", areaId: id, x: x + dx, z: z + dz, angle, lift: 0, label: `${ROOM_NAMES[i]} · Chair ${n + 1}` })
    );
  }

  const seatById = new Map(seats.map((s) => [s.id, s]));
  groups.forEach((group, g) => {
    // More calls than rooms: the extra calls share the last room.
    const room = rooms[Math.min(g, rooms.length - 1)];
    if (room.callId === null && g < rooms.length) room.callId = group.callId;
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
  const cubicles: Cubicle[] = deskOrder.map((p, i) => {
    const column = i % columns;
    const row = Math.floor(i / columns);
    return {
      index: i,
      x: -halfW + 2.18 + CUBICLE_PITCH_X * column,
      z: back + FIRST_DESK_Z + CUBICLE_PITCH_Z * row,
      ownerId: p.id,
      rgb: (p.departmentId && deptRgb.get(p.departmentId)) || null,
      lit: p.presence !== "offline",
      column,
    };
  });
  // Every desk of the bottom two rows stands, owned or not, so a small team's floor isn't bare.
  for (let i = cubicles.length; i < columns * rows; i++) {
    const column = i % columns;
    cubicles.push({
      index: i,
      x: -halfW + 2.18 + CUBICLE_PITCH_X * column,
      z: back + FIRST_DESK_Z + CUBICLE_PITCH_Z * Math.floor(i / columns),
      ownerId: null,
      rgb: null,
      lit: false,
      column,
    });
  }
  for (const c of cubicles) {
    const seat: WorldSeat = { id: `desk-${c.index}`, kind: "desk", areaId: "cubicles", x: c.x, z: c.z + CHAIR_OFFSET, angle: Math.PI, lift: 0, label: `Cubicle ${c.index + 1}` };
    seats.push(seat);
    const owner = c.ownerId ? people.find((p) => p.id === c.ownerId) : undefined;
    if (owner && atDesk(owner.presence)) {
      placements.push({ personId: owner.id, area: "desk", areaId: "cubicles", seatId: seat.id, x: seat.x, z: seat.z, angle: seat.angle });
    }
  }

  /* ---------- the directors' offices ---------- */
  const officeD = (halfD * 2) / DIRECTOR_OFFICES;
  const offices: DirectorOffice[] = [];
  for (let i = 0; i < DIRECTOR_OFFICES; i++) {
    const owner = directors[i] ?? null;
    const x = halfW - WING_W / 2;
    const z = back + officeD * (i + 0.5);
    offices.push({ index: i, x, z, w: WING_W, d: officeD, ownerId: owner?.id ?? null, lit: !!owner && owner.presence !== "offline", door: [halfW - WING_W - 0.75, z] });
    // The director's chair behind the desk, facing the door; a visitor's chair across it.
    const seat: WorldSeat = { id: `office-${i}`, kind: "office", areaId: `office-${i}`, x: x + 0.95, z, angle: -Math.PI / 2, lift: 0, label: `Office ${i + 1}` };
    seats.push(seat, { id: `visit-${i}`, kind: "office", areaId: `office-${i}`, x: x - 1.15, z, angle: Math.PI / 2, lift: 0, label: `Office ${i + 1} · Visitor` });
    if (owner && atDesk(owner.presence)) {
      placements.push({ personId: owner.id, area: "office", areaId: `office-${i}`, seatId: seat.id, x: seat.x, z: seat.z, angle: seat.angle });
    }
  }

  /* ---------- the lounge ---------- */
  const lounge: Lounge = { x: coreHalfW - 5.05 + ox, z: back + 12.62, w: 8.14, d: 6.77, door: [coreHalfW - 8.16 + ox, back + 14.12] };
  for (const sofa of [LOUNGE_LAYOUT.sofaA, LOUNGE_LAYOUT.sofaB]) {
    for (const along of [-1, 0, 1]) {
      // Seats along the sofa's length, turned with the sofa.
      const lx = along;
      const lz = 0.1;
      const x = lounge.x + sofa.x + lx * Math.cos(sofa.angle) + lz * Math.sin(sofa.angle);
      const z = lounge.z + sofa.z - lx * Math.sin(sofa.angle) + lz * Math.cos(sofa.angle);
      seats.push({ id: `lounge-${seats.filter((s) => s.kind === "lounge").length}`, kind: "lounge", areaId: "lounge", x, z, angle: sofa.angle, lift: 0.1, label: "Lounge sofa" });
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
      x: lounge.x + dx + round * 0.42,
      z: lounge.z + dz - round * 0.3,
      angle,
    });
  });

  const plants: [number, number, number][] = [
    [ox - 1.15, back + 0.95, 1.1],
    [ox + 1.15, back + 0.95, 1.1],
    [-halfW + 0.72, back + 7.55, 1.2],
    [coreHalfW + ox - 0.76, back + 7.54, 1.15],
    ...LOUNGE_LAYOUT.plants.map(([x, z, s]) => [lounge.x + x, lounge.z + z, s] as [number, number, number]),
  ];

  return { halfW, halfD, rooms, cubicles, offices, lounge, signX: ox, seats, placements, plants };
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
