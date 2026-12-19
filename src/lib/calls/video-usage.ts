import { periodKeyFor } from "@/types/transcript";

/* ------------------------------------------------------------------ */
/*  Video minutes                                                      */
/*                                                                     */
/*  Daily bills every minute each person spends in a call (a           */
/*  "person-minute", about $0.004). Each plan includes a number of     */
/*  them a month (TierLimits.maxVideoMinutesPerMonth), and a hard      */
/*  ceiling applies to every workspace whatever its plan says or       */
/*  whether BILLING_GUARDRAILS_ENABLED is on, as recordings have.      */
/*                                                                     */
/*  Counted from Daily's own session records, not from the browser:    */
/*  a cron reads Daily's meetings (lib/calls/video-meter), and adds    */
/*  the seconds each session has gained since the last read to its    */
/*  workspace's month. So the count matches Daily's bill, a closed tab */
/*  still counts, and nothing a page does can hide minutes.            */
/*                                                                     */
/*  Joining a call is refused once the month is spent. Someone who     */
/*  joins with only a little left is let out of the call when it runs  */
/*  out (a pass that ends the session after that many minutes).        */
/*  Pure, so it is tested on its own.                                  */
/* ------------------------------------------------------------------ */

/** Person-minutes one workspace may use in a month, whatever its plan says (about R4,200). */
export const HARD_MAX_VIDEO_MINUTES_PER_MONTH = 60_000;

/** Below this many minutes left, a new join is refused rather than cut off almost at once. */
export const MIN_VIDEO_MINUTES_TO_JOIN = 2;

/** Extra minutes are sold in packs of this size. */
export const VIDEO_MINUTES_PACK = 5_000;
export const VIDEO_MINUTES_PACK_PRICE = "R499";

export interface VideoUsage {
  periodKey: string;
  /** Person-seconds this month. Seconds, so many small additions never round away. */
  seconds: number;
}

/** What a plan's limit allows once the hard ceiling is applied. -1 (no plan limit) is the ceiling. */
export function videoAllowance(tierMax: number): number {
  if (!Number.isFinite(tierMax) || tierMax < 0) return HARD_MAX_VIDEO_MINUTES_PER_MONTH;
  return Math.min(Math.floor(tierMax), HARD_MAX_VIDEO_MINUTES_PER_MONTH);
}

/** This month's usage from the organization document; last month's counts as nothing. */
export function readVideoUsage(orgData: unknown, at: Date = new Date()): VideoUsage {
  const period = periodKeyFor(at);
  const usage = (orgData as { videoUsage?: Partial<VideoUsage> } | undefined)?.videoUsage;
  if (!usage || usage.periodKey !== period) return { periodKey: period, seconds: 0 };
  const seconds = Number(usage.seconds);
  return { periodKey: period, seconds: Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0 };
}

export const usedMinutes = (u: VideoUsage) => Math.ceil(u.seconds / 60);

/**
 * Whether someone may join a call now, and for how long the allowance lets
 * them stay: null when it does not narrow the call.
 */
export function planVideoJoin(params: {
  usedSeconds: number;
  allowance: number;
  /** How long the call itself lasts at most, in minutes. */
  callMinutes: number;
}): { allowed: true; maxMinutes: number | null } | { allowed: false; error: string } {
  const { usedSeconds, allowance, callMinutes } = params;
  const left = Math.floor((allowance * 60 - usedSeconds) / 60);
  if (allowance <= 0 || left < MIN_VIDEO_MINUTES_TO_JOIN) {
    return {
      allowed: false,
      error:
        allowance <= 0
          ? "Calls aren't included in this workspace's plan."
          : `This workspace has used its ${allowance.toLocaleString("en-ZA").replace(/\s/g, ",")} video minutes this month. Calls open again on the 1st, or ask the owner to add ${VIDEO_MINUTES_PACK.toLocaleString("en-ZA").replace(/\s/g, ",")} more minutes (${VIDEO_MINUTES_PACK_PRICE}) or move up a plan.`,
    };
  }
  return { allowed: true, maxMinutes: left < callMinutes ? left : null };
}

/** One call session as Daily reports it. */
export interface MeetingSession {
  id: string;
  room: string;
  ongoing: boolean;
  participants: Array<{ joinTime: number; durationSeconds: number | null }>;
}

/**
 * Person-seconds in a session so far. Someone still in a running call may
 * not have a duration yet; their time is counted up to now.
 */
export function sessionSeconds(m: MeetingSession, nowSeconds: number): number {
  let total = 0;
  for (const p of m.participants) {
    const d = Number(p.durationSeconds);
    if (Number.isFinite(d) && d > 0) total += Math.floor(d);
    else if (m.ongoing && Number.isFinite(p.joinTime)) total += Math.max(0, Math.floor(nowSeconds - p.joinTime));
  }
  return total;
}

/**
 * What a meter run adds: for each session whose room belongs to a
 * workspace, the seconds gained since the last run counted it. A session
 * never counts down (Daily's numbers can settle slightly lower after a
 * call ends), and a room no workspace owns is left out.
 */
export function meterSessions(params: {
  sessions: MeetingSession[];
  /** Seconds already counted per session id. */
  counted: Map<string, number>;
  /** Workspace per room name. */
  roomOrg: Map<string, string>;
  nowSeconds: number;
}): { perOrg: Map<string, number>; next: Map<string, { orgId: string; seconds: number }>; unknownRooms: number } {
  const perOrg = new Map<string, number>();
  const next = new Map<string, { orgId: string; seconds: number }>();
  let unknownRooms = 0;
  for (const s of params.sessions) {
    const orgId = params.roomOrg.get(s.room);
    if (!orgId) {
      unknownRooms++;
      continue;
    }
    const before = params.counted.get(s.id) ?? 0;
    const total = sessionSeconds(s, params.nowSeconds);
    const delta = total - before;
    if (delta <= 0) continue;
    perOrg.set(orgId, (perOrg.get(orgId) ?? 0) + delta);
    next.set(s.id, { orgId, seconds: total });
  }
  return { perOrg, next, unknownRooms };
}
