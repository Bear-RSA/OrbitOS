import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { resolveVideoLimit } from "@/lib/auth/permissions";
import { getCallProvider } from "./provider";
import {
  meterSessions,
  planVideoJoin,
  readVideoUsage,
  sessionSeconds,
  videoAllowance,
  type MeetingSession,
} from "./video-usage";

/* ------------------------------------------------------------------ */
/*  The video meter: Daily's sessions, counted per workspace           */
/*                                                                     */
/*  callRooms/{room}           which workspace a room belongs to,      */
/*                             written when a pass is granted          */
/*  videoMeetings/{session}    seconds already counted for a session   */
/*  organizations/{org}        videoUsage {periodKey, seconds}         */
/*                                                                     */
/*  All three are server-owned: callRooms and videoMeetings have no    */
/*  rule (the catch-all denies browsers), and videoUsage is on the     */
/*  organization's list of fields an owner may not edit.               */
/*                                                                     */
/*  The cron (/api/cron/video-usage) reads the last hours of sessions  */
/*  every few minutes and adds what each has gained since the last     */
/*  read, in one transaction per workspace, so a run that overlaps    */
/*  another never counts a second twice.                               */
/* ------------------------------------------------------------------ */

const rooms = () => adminDb.collection("callRooms");
const counted = () => adminDb.collection("videoMeetings");
const org = (orgId: string) => adminDb.collection("organizations").doc(orgId);

/** How far back each run looks. Calls are capped at 4 hours, so 6 covers any still running. */
export const METER_WINDOW_SECONDS = 6 * 3600;

/** Whether this workspace may join a call now, and for how long its minutes last. */
export async function videoJoinCheck(orgId: string, callMinutes: number) {
  const [snap, limit] = await Promise.all([org(orgId).get(), resolveVideoLimit(orgId)]);
  const allowance = videoAllowance(limit);
  const usage = readVideoUsage(snap.data());
  return { ...planVideoJoin({ usedSeconds: usage.seconds, allowance, callMinutes }), allowance, usedSeconds: usage.seconds };
}

/** Notes which workspace a room bills to. Rooms are named per call, so this is set once. */
export async function recordCallRoom(roomId: string, orgId: string): Promise<void> {
  await rooms().doc(roomId).set({ orgId, at: FieldValue.serverTimestamp() }, { merge: true });
}

async function getAllChunked(refs: FirebaseFirestore.DocumentReference[]) {
  const out: FirebaseFirestore.DocumentSnapshot[] = [];
  for (let i = 0; i < refs.length; i += 300) out.push(...(await adminDb.getAll(...refs.slice(i, i + 300))));
  return out;
}

export interface VideoMeterRun {
  sessions: number;
  workspaces: number;
  secondsAdded: number;
  unknownRooms: number;
}

/** One pass of the meter. */
export async function runVideoMeter(now: Date = new Date()): Promise<VideoMeterRun> {
  const provider = await getCallProvider();
  const nowSeconds = Math.floor(now.getTime() / 1000);
  const sessions = await provider.listMeetings(nowSeconds - METER_WINDOW_SECONDS);
  if (!sessions.length) return { sessions: 0, workspaces: 0, secondsAdded: 0, unknownRooms: 0 };

  const roomNames = [...new Set(sessions.map((s) => s.room).filter(Boolean))];
  const roomSnaps = await getAllChunked(roomNames.map((r) => rooms().doc(r)));
  const roomOrg = new Map<string, string>();
  for (const s of roomSnaps) {
    const o = s.exists ? s.get("orgId") : null;
    if (typeof o === "string" && o) roomOrg.set(s.id, o);
  }

  const byOrg = new Map<string, MeetingSession[]>();
  let unknownRooms = 0;
  for (const s of sessions) {
    const o = roomOrg.get(s.room);
    if (!o) {
      unknownRooms++;
      continue;
    }
    // Nothing to count yet: skip the transaction.
    if (sessionSeconds(s, nowSeconds) <= 0) continue;
    byOrg.set(o, [...(byOrg.get(o) ?? []), s]);
  }

  let secondsAdded = 0;
  for (const [orgId, list] of byOrg) {
    try {
      secondsAdded += await adminDb.runTransaction(async (tx) => {
        const refs = list.map((s) => counted().doc(s.id));
        const [orgSnap, ...done] = await tx.getAll(org(orgId), ...refs);
        const before = new Map<string, number>();
        done.forEach((d, i) => before.set(list[i].id, d.exists ? Number(d.get("seconds")) || 0 : 0));
        const { perOrg, next } = meterSessions({
          sessions: list,
          counted: before,
          roomOrg: new Map(list.map((s) => [s.room, orgId])),
          nowSeconds,
        });
        const add = perOrg.get(orgId) ?? 0;
        if (add <= 0) return 0;
        const usage = readVideoUsage(orgSnap.data(), now);
        tx.set(org(orgId), { videoUsage: { periodKey: usage.periodKey, seconds: usage.seconds + add } }, { merge: true });
        for (const [id, v] of next) tx.set(counted().doc(id), { orgId, seconds: v.seconds, at: FieldValue.serverTimestamp() });
        return add;
      });
    } catch (err) {
      // One workspace failing must not stop the others; the next run picks its seconds up.
      console.error(`[VideoMeter] Could not count ${orgId}:`, (err as Error)?.message);
    }
  }
  return { sessions: sessions.length, workspaces: byOrg.size, secondsAdded, unknownRooms };
}

/** The least time between two meter runs started by people joining calls. */
export const METER_EVERY_MS = 5 * 60_000;

/**
 * Runs the meter unless it ran in the last few minutes. Called after every
 * call is joined (Vercel's Hobby plan allows a cron only once a day, and a
 * join is when the count matters), plus once a day by the cron. A lease in
 * one small document means a burst of joins starts one run, not many.
 */
export async function maybeRunVideoMeter(now: Date = new Date()): Promise<VideoMeterRun | null> {
  const ref = adminDb.collection("videoMeter").doc("state");
  const mine = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const last = Number(snap.get("startedAt")) || 0;
    if (now.getTime() - last < METER_EVERY_MS) return false;
    tx.set(ref, { startedAt: now.getTime() }, { merge: true });
    return true;
  });
  if (!mine) return null;
  const run = await runVideoMeter(now);
  await ref.set({ finishedAt: Date.now(), last: run }, { merge: true });
  return run;
}
