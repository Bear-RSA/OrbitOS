import type { PresenceMode } from "@/types/preferences";

/* ------------------------------------------------------------------ */
/*  Your desk in the office                                            */
/*                                                                     */
/*  The personal things the office's tools keep: a to-do list, notes   */
/*  for each meeting room, the minutes of your recent calls, the focus */
/*  session or coffee break running now, and how many focus sessions   */
/*  you have finished.                                                 */
/*                                                                     */
/*  Private to the person, so not on their user document (which the    */
/*  whole workspace reads): kept at `users/{uid}/private/office`, read */
/*  and written only by the office's server actions on the Admin SDK.  */
/*  Every save is checked whole by `parseOfficeDesk`. Pure.            */
/* ------------------------------------------------------------------ */

export const MAX_TASKS = 100;
export const MAX_TASK_LENGTH = 160;
export const MAX_NOTES_LENGTH = 5000;

export interface DeskTask {
  id: string;
  text: string;
  done: boolean;
}

/** A focus session or a coffee break, while it runs. */
export interface DeskTimer {
  kind: "focus" | "break";
  /** When it ends, in millis. */
  endsAt: number;
  /** The status to go back to when it ends: it sets "focused" or "away" while it runs. */
  before: PresenceMode;
}

/** What a call left behind, in bullet points. */
export interface MeetingMinutes {
  id: string;
  room: string;
  startedAt: number;
  endedAt: number;
  attendees: string[];
  /** The notes taken during the call, a point per line. */
  points: string[];
  /** Tasks added during the call. */
  actions: string[];
}

export const MAX_MINUTES = 20;

export interface OfficeDesk {
  tasks: DeskTask[];
  /** Newest first, MAX_MINUTES at most. */
  minutes: MeetingMinutes[];
  /** Notes by meeting room id. */
  roomNotes: Record<string, string>;
  /** Focus sessions finished. */
  sessions: number;
  timer: DeskTimer | null;
}

export const EMPTY_DESK: OfficeDesk = { tasks: [], minutes: [], roomNotes: {}, sessions: 0, timer: null };

const MODES: readonly PresenceMode[] = ["auto", "available", "focused", "busy", "dnd", "away", "offline"];
const ROOM_ID = /^[a-z0-9-]{1,40}$/;
const TASK_ID = /^[A-Za-z0-9_-]{1,40}$/;

/** A desk sent to be saved, checked whole: the desk, or the reason it can't be saved. */
export function parseOfficeDesk(input: unknown): { ok: true; desk: OfficeDesk } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Nothing to save." };
  const v = input as Record<string, unknown>;

  if (!Array.isArray(v.tasks) || v.tasks.length > MAX_TASKS) return { ok: false, error: `Keep the list to ${MAX_TASKS} tasks.` };
  const tasks: DeskTask[] = [];
  for (const t of v.tasks) {
    const task = t as Record<string, unknown> | null;
    if (
      !task ||
      typeof task.id !== "string" ||
      !TASK_ID.test(task.id) ||
      typeof task.text !== "string" ||
      !task.text.trim() ||
      task.text.length > MAX_TASK_LENGTH ||
      typeof task.done !== "boolean"
    ) {
      return { ok: false, error: `Each task needs some text, up to ${MAX_TASK_LENGTH} characters.` };
    }
    tasks.push({ id: task.id, text: task.text.trim(), done: task.done });
  }

  if (!v.roomNotes || typeof v.roomNotes !== "object" || Array.isArray(v.roomNotes)) return { ok: false, error: "Notes are malformed." };
  const roomNotes: Record<string, string> = {};
  const entries = Object.entries(v.roomNotes as Record<string, unknown>);
  if (entries.length > 20) return { ok: false, error: "Notes are malformed." };
  for (const [room, text] of entries) {
    if (!ROOM_ID.test(room) || typeof text !== "string") return { ok: false, error: "Notes are malformed." };
    if (text.length > MAX_NOTES_LENGTH) return { ok: false, error: `Keep each room's notes under ${MAX_NOTES_LENGTH} characters.` };
    if (text) roomNotes[room] = text;
  }

  if (typeof v.sessions !== "number" || !Number.isInteger(v.sessions) || v.sessions < 0 || v.sessions > 1_000_000) {
    return { ok: false, error: "The session count is malformed." };
  }

  // Absent on desks saved before minutes existed.
  const rawMinutes = v.minutes ?? [];
  if (!Array.isArray(rawMinutes) || rawMinutes.length > MAX_MINUTES) return { ok: false, error: "The minutes are malformed." };
  const minutes: MeetingMinutes[] = [];
  const strings = (x: unknown, max: number, len: number) =>
    Array.isArray(x) && x.length <= max && x.every((t) => typeof t === "string" && t.length <= len) ? (x as string[]) : null;
  for (const raw of rawMinutes) {
    const m = raw as Record<string, unknown> | null;
    const attendees = strings(m?.attendees, 40, 80);
    const points = strings(m?.points, 60, 300);
    const actions = strings(m?.actions, 60, MAX_TASK_LENGTH);
    if (
      !m ||
      typeof m.id !== "string" ||
      !TASK_ID.test(m.id) ||
      typeof m.room !== "string" ||
      m.room.length > 60 ||
      typeof m.startedAt !== "number" ||
      typeof m.endedAt !== "number" ||
      !attendees ||
      !points ||
      !actions
    ) {
      return { ok: false, error: "The minutes are malformed." };
    }
    minutes.push({ id: m.id, room: m.room, startedAt: m.startedAt, endedAt: m.endedAt, attendees, points, actions });
  }

  let timer: DeskTimer | null = null;
  if (v.timer !== null && v.timer !== undefined) {
    const t = v.timer as Record<string, unknown>;
    if (
      typeof t !== "object" ||
      (t.kind !== "focus" && t.kind !== "break") ||
      typeof t.endsAt !== "number" ||
      !Number.isFinite(t.endsAt) ||
      !MODES.includes(t.before as PresenceMode)
    ) {
      return { ok: false, error: "The timer is malformed." };
    }
    timer = { kind: t.kind, endsAt: t.endsAt, before: t.before as PresenceMode };
  }

  return { ok: true, desk: { tasks, minutes, roomNotes, sessions: v.sessions, timer } };
}

/** The desk as stored, or an empty one when it is missing or malformed. For reading. */
export function officeDeskOf(stored: unknown): OfficeDesk {
  const parsed = parseOfficeDesk(stored);
  return parsed.ok ? parsed.desk : EMPTY_DESK;
}

/** "mm:ss" left until `endsAt`, never below zero. */
export function timeLeft(endsAt: number, now: number): string {
  const sec = Math.max(0, Math.ceil((endsAt - now) / 1000));
  return [Math.floor(sec / 60), sec % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

/** The note lines in `after` that weren't in `before`, as bullet points: what was written during a call. */
export function newNoteLines(before: string, after: string): string[] {
  const had = new Set(before.split("\n").map((l) => l.trim()));
  return after
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !had.has(l))
    .map((l) => l.replace(/^([-*•·]|\d+[.)])\s*/, "").trim())
    .filter(Boolean)
    .map((l) => l.slice(0, 300))
    .slice(0, 60);
}

/** The minutes of a call that just ended: who was there, what was noted, what was agreed to do. */
export function buildMinutes(call: {
  id: string;
  room: string;
  startedAt: number;
  endedAt: number;
  attendees: string[];
  notesBefore: string;
  notesAfter: string;
  tasksBefore: DeskTask[];
  tasksAfter: DeskTask[];
}): MeetingMinutes {
  const had = new Set(call.tasksBefore.map((t) => t.id));
  return {
    id: call.id,
    room: call.room.slice(0, 60),
    startedAt: call.startedAt,
    endedAt: call.endedAt,
    attendees: [...new Set(call.attendees)].slice(0, 40).map((n) => n.slice(0, 80)),
    points: newNoteLines(call.notesBefore, call.notesAfter),
    actions: call.tasksAfter.filter((t) => !had.has(t.id)).map((t) => t.text).slice(0, 60),
  };
}

/** "Wed 17 Dec, 14:05 · 32 min" */
export function minutesWhen(m: MeetingMinutes): string {
  const start = new Date(m.startedAt);
  const mins = Math.max(1, Math.round((m.endedAt - m.startedAt) / 60_000));
  return `${start.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}, ${start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · ${mins} min`;
}
