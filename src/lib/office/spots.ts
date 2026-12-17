/* ------------------------------------------------------------------ */
/*  Where everyone is standing, and what they are doing                 */
/*                                                                     */
/*  Each person's own client writes one small document as they walk    */
/*  (`organizations/{orgId}/officeSpots/{uid}`), and everyone else's    */
/*  office walks their figure there. It also carries the last emote,   */
/*  numbered so the same one twice plays twice.                        */
/*                                                                     */
/*  The rules allow only your own document and only these fields, in   */
/*  these ranges; this module is the same check on the reading side,   */
/*  so a bad document is ignored rather than drawn.                    */
/* ------------------------------------------------------------------ */

export const EMOTES = [
  { id: "wave", label: "Wave", glyph: "👋", ms: 2600 },
  { id: "clap", label: "Clap", glyph: "👏", ms: 2800 },
  { id: "cheer", label: "Cheer", glyph: "🙌", ms: 2800 },
  { id: "bow", label: "Bow", glyph: "🙇", ms: 2600 },
  { id: "indlamu", label: "Zulu dance (Indlamu)", glyph: "🛡️", ms: 5200 },
] as const;

export type EmoteId = (typeof EMOTES)[number]["id"];

export const EMOTE_IDS: readonly EmoteId[] = EMOTES.map((e) => e.id);

export const emoteOf = (id: string) => EMOTES.find((e) => e.id === id) ?? null;

/** The office is never wider or deeper than this from its middle; anything further is nonsense. */
export const SPOT_LIMIT = 80;

/** A spot older than this is somebody who closed the office: the plan places them instead. */
export const SPOT_FRESH_MS = 10 * 60_000;

/** How often, at most, your client writes while you walk by the keys: Firestore
 *  holds one document to about a write a second, and faster writes queue up and lag. */
export const SPOT_WRITE_MS = 1000;

export interface OfficeSpot {
  x: number;
  z: number;
  /** Which way they face, in radians. */
  a: number;
  /** The chair they are sitting in, if any. */
  seat: string | null;
  /** The last emote and its number. */
  emote: EmoteId | null;
  emoteN: number;
  /** When it was written, in ms. */
  at: number;
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** A document as read, or null when it is not a spot this office can draw. */
export function spotOf(data: unknown, atMs: number | null): OfficeSpot | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (!finite(d.x) || !finite(d.z) || !finite(d.a)) return null;
  if (Math.abs(d.x) > SPOT_LIMIT || Math.abs(d.z) > SPOT_LIMIT) return null;
  const seat = typeof d.seat === "string" && d.seat.length > 0 && d.seat.length <= 40 ? d.seat : null;
  const emote = typeof d.emote === "string" && (EMOTE_IDS as readonly string[]).includes(d.emote) ? (d.emote as EmoteId) : null;
  const emoteN = finite(d.emoteN) && d.emoteN >= 0 ? Math.floor(d.emoteN) : 0;
  return { x: d.x, z: d.z, a: d.a, seat, emote, emoteN, at: atMs ?? 0 };
}

export const isFresh = (spot: OfficeSpot, now: number) => spot.at > 0 && now - spot.at < SPOT_FRESH_MS;

/** Rounded, so a write is small and two writes of the same place compare equal. */
export function spotPayload(spot: Omit<OfficeSpot, "at">) {
  const r = (n: number, p = 100) => Math.round(n * p) / p;
  return {
    x: r(Math.max(-SPOT_LIMIT, Math.min(SPOT_LIMIT, spot.x))),
    z: r(Math.max(-SPOT_LIMIT, Math.min(SPOT_LIMIT, spot.z))),
    a: r(Math.atan2(Math.sin(spot.a), Math.cos(spot.a))),
    seat: spot.seat && spot.seat.length <= 40 ? spot.seat : null,
    emote: spot.emote,
    emoteN: Math.max(0, Math.floor(spot.emoteN)),
  };
}
