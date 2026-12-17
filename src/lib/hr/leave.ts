import { normaliseRole, rankLevel } from "@/lib/members/rank";

/* ------------------------------------------------------------------ */
/*  Leave requests                                                     */
/*                                                                     */
/*  Someone asks for days off; a Manager, Executive or the Owner       */
/*  approves or declines. Kept at                                      */
/*  `organizations/{orgId}/leave/{id}`, which no client rule opens:    */
/*  `app/actions/leave` is the only way in, and it reads and writes    */
/*  through the rules here.                                            */
/*                                                                     */
/*  Dates are calendar days, "YYYY-MM-DD", compared as strings. Days   */
/*  are working days, Monday to Friday; a half day is one day only.    */
/*                                                                     */
/*  Pure functions, so the action, the HR panel and the tests agree.   */
/* ------------------------------------------------------------------ */

export const LEAVE_TYPES = ["annual", "sick", "compassionate", "unpaid", "other"] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];

export const LEAVE_LABEL: Record<LeaveType, string> = {
  annual: "Annual leave",
  sick: "Sick leave",
  compassionate: "Compassionate leave",
  unpaid: "Unpaid leave",
  other: "Other",
};

export type LeaveStatus = "pending" | "approved" | "declined" | "cancelled";

export const LEAVE_STATUS_LABEL: Record<LeaveStatus, string> = {
  pending: "Waiting for approval",
  approved: "Approved",
  declined: "Declined",
  cancelled: "Cancelled",
};

export interface LeaveRequest {
  id: string;
  requesterId: string;
  requesterName: string;
  type: LeaveType;
  start: string;
  end: string;
  halfDay: boolean;
  /** Working days, worked out when it was asked for. */
  days: number;
  reason: string;
  status: LeaveStatus;
  /** Unix millis. */
  createdAt: number;
  decidedBy: string | null;
  decidedByName: string | null;
  decidedAt: number | null;
  decisionNote: string;
}

/** What someone asks for, before it has an id or a status. */
export interface LeaveInput {
  type: LeaveType;
  start: string;
  end: string;
  halfDay: boolean;
  reason: string;
}

export const MAX_LEAVE_REASON = 500;
export const MAX_DECISION_NOTE = 300;
/** The longest one request may run, in calendar days. Longer leave is two requests, or a conversation. */
export const MAX_LEAVE_SPAN_DAYS = 90;
/** How far back a request may start: sick leave is often logged after the fact. */
export const MAX_DAYS_BACK = 30;

const DAY_MS = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Today as "YYYY-MM-DD", in UTC. */
export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Millis at UTC midnight for a real "YYYY-MM-DD", or null for anything else (2026-02-30 included). */
function dayMs(iso: unknown): number | null {
  if (typeof iso !== "string" || !ISO_DATE.test(iso)) return null;
  const ms = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString().slice(0, 10) === iso ? ms : null;
}

/** Monday to Friday from `start` to `end`, both included; half a day when `halfDay`. */
export function workingDays(start: string, end: string, halfDay = false): number {
  const from = dayMs(start);
  const to = dayMs(end);
  if (from === null || to === null || to < from) return 0;
  let days = 0;
  for (let ms = from; ms <= to; ms += DAY_MS) {
    const weekday = new Date(ms).getUTCDay();
    if (weekday !== 0 && weekday !== 6) days++;
  }
  return halfDay && days === 1 ? 0.5 : days;
}

/** A request from the browser, checked whole. */
export function parseLeaveInput(input: unknown, today: string): { ok: true; leave: LeaveInput } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "That request is incomplete." };
  const v = input as Record<string, unknown>;

  if (typeof v.type !== "string" || !(LEAVE_TYPES as readonly string[]).includes(v.type)) {
    return { ok: false, error: "Pick the kind of leave." };
  }
  const from = dayMs(v.start);
  const to = dayMs(v.end);
  const now = dayMs(today);
  if (from === null || to === null || now === null) return { ok: false, error: "Pick a first and last day." };
  if (to < from) return { ok: false, error: "The last day is before the first." };
  if ((to - from) / DAY_MS + 1 > MAX_LEAVE_SPAN_DAYS) {
    return { ok: false, error: `One request can cover ${MAX_LEAVE_SPAN_DAYS} days at most. Split longer leave into two.` };
  }
  if ((now - from) / DAY_MS > MAX_DAYS_BACK) {
    return { ok: false, error: `Leave can start at most ${MAX_DAYS_BACK} days ago.` };
  }

  const halfDay = v.halfDay === true;
  if (halfDay && v.start !== v.end) return { ok: false, error: "A half day is one day: make the first and last day the same." };

  const reason = typeof v.reason === "string" ? v.reason.trim() : "";
  if (reason.length > MAX_LEAVE_REASON) return { ok: false, error: `Keep the note under ${MAX_LEAVE_REASON} characters.` };

  const start = v.start as string;
  const end = v.end as string;
  if (workingDays(start, end, halfDay) === 0) return { ok: false, error: "Those days are all weekend: there's nothing to take off." };

  return { ok: true, leave: { type: v.type as LeaveType, start, end, halfDay, reason } };
}

/** Whether two date ranges share a day. */
export function overlaps(a: { start: string; end: string }, b: { start: string; end: string }): boolean {
  return a.start <= b.end && b.start <= a.end;
}

/** Leave that still counts: asked for and not turned down or withdrawn. */
export const isLive = (r: Pick<LeaveRequest, "status">) => r.status === "pending" || r.status === "approved";

/** The live request of this person's that the new dates clash with, if any. */
export function clashWith(existing: LeaveRequest[], wanted: { start: string; end: string }): LeaveRequest | null {
  return existing.find((r) => isLive(r) && overlaps(r, wanted)) ?? null;
}

/** Managers and up approve leave. */
export function isLeaveApprover(role: unknown): boolean {
  return rankLevel(normaliseRole(role)) >= rankLevel("MANAGER");
}

/**
 * Whether this person may approve or decline this request. Nobody decides
 * their own, except the Owner, who has nobody above them to ask.
 */
export function canDecideLeave(role: unknown, deciderUid: string, request: Pick<LeaveRequest, "requesterId" | "status">): boolean {
  if (request.status !== "pending" || !isLeaveApprover(role)) return false;
  return request.requesterId !== deciderUid || normaliseRole(role) === "OWNER";
}

/** The requester may withdraw a request still waiting, or approved leave that hasn't started. */
export function canCancelLeave(uid: string, request: Pick<LeaveRequest, "requesterId" | "status" | "start">, today: string): boolean {
  if (request.requesterId !== uid) return false;
  return request.status === "pending" || (request.status === "approved" && request.start > today);
}

/** Approved working days of one kind that start in `year`. */
export function daysTaken(requests: LeaveRequest[], year: number, type: LeaveType = "annual"): number {
  const prefix = `${year}-`;
  return requests
    .filter((r) => r.status === "approved" && r.type === type && r.start.startsWith(prefix))
    .reduce((sum, r) => sum + r.days, 0);
}

/** "3 days", "½ day", "1 day". */
export function daysLabel(days: number): string {
  if (days === 0.5) return "½ day";
  const whole = Number.isInteger(days) ? String(days) : days.toFixed(1);
  return `${whole} ${days === 1 ? "day" : "days"}`;
}

/** "Mon 3 Mar", or "Mon 3 – Fri 7 Mar", or across months and years as needed. */
export function rangeLabel(start: string, end: string): string {
  const a = dayMs(start);
  const b = dayMs(end);
  if (a === null || b === null) return `${start} – ${end}`;
  const da = new Date(a);
  const db = new Date(b);
  const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });
  const full: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" };
  const thisYear = new Date().getUTCFullYear();
  const withYear = (d: Date) => (d.getUTCFullYear() !== thisYear ? { ...full, year: "numeric" as const } : full);
  if (start === end) return fmt(da, withYear(da));
  const sameMonth = da.getUTCFullYear() === db.getUTCFullYear() && da.getUTCMonth() === db.getUTCMonth();
  return `${fmt(da, sameMonth ? { weekday: "short", day: "numeric" } : withYear(da))} – ${fmt(db, withYear(db))}`;
}

/** A stored document, read defensively: anything malformed comes back null and is skipped. */
export function leaveOf(id: string, data: Record<string, unknown> | undefined): LeaveRequest | null {
  if (!data) return null;
  const millis = (v: unknown): number | null => {
    if (typeof v === "number") return v;
    if (v && typeof (v as { toMillis?: unknown }).toMillis === "function") return (v as { toMillis: () => number }).toMillis();
    return null;
  };
  const type = data.type;
  const status = data.status;
  if (typeof type !== "string" || !(LEAVE_TYPES as readonly string[]).includes(type)) return null;
  if (typeof status !== "string" || !["pending", "approved", "declined", "cancelled"].includes(status)) return null;
  if (typeof data.requesterId !== "string" || dayMs(data.start) === null || dayMs(data.end) === null) return null;
  return {
    id,
    requesterId: data.requesterId,
    requesterName: typeof data.requesterName === "string" ? data.requesterName : "Someone",
    type: type as LeaveType,
    start: data.start as string,
    end: data.end as string,
    halfDay: data.halfDay === true,
    days: typeof data.days === "number" ? data.days : workingDays(data.start as string, data.end as string, data.halfDay === true),
    reason: typeof data.reason === "string" ? data.reason : "",
    status: status as LeaveStatus,
    createdAt: millis(data.createdAt) ?? 0,
    decidedBy: typeof data.decidedBy === "string" ? data.decidedBy : null,
    decidedByName: typeof data.decidedByName === "string" ? data.decidedByName : null,
    decidedAt: millis(data.decidedAt),
    decisionNote: typeof data.decisionNote === "string" ? data.decisionNote : "",
  };
}
