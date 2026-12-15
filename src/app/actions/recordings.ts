"use server";

import { FieldValue, Timestamp as AdminTimestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { requireCaller } from "@/lib/auth/caller";
import { resolveRecordingLimit } from "@/lib/auth/permissions";
import { getCallProvider } from "@/lib/calls/provider";
import { callParticipants, type PartyShapedCall } from "@/lib/calls/party";
import {
  planRecording,
  readRecordingUsage,
  recordingAllowance,
  settleRecording,
} from "@/lib/calls/recording-ceiling";

/* ------------------------------------------------------------------ */
/*  Call recordings                                                    */
/*                                                                     */
/*  A member starts and stops a cloud recording through here, never    */
/*  through Daily's own button (hidden on every pass), so each minute  */
/*  is counted against the plan before Daily bills it. See             */
/*  `lib/calls/recording-ceiling` for the reserve-then-settle rule.    */
/*                                                                     */
/*  A recording is kept as `recordings/{id}`: whose room, who may      */
/*  download it, and the minutes it used. The file itself stays with   */
/*  Daily and is fetched by a short-lived link when somebody asks.     */
/*                                                                     */
/*  Everyone in the room sees Daily's own "recording" badge while it   */
/*  runs; that is the notice to the people being recorded.             */
/* ------------------------------------------------------------------ */

const RECORDINGS = "recordings";

const roomSchema = z.object({ roomId: z.string().trim().min(1).max(128) });
const idSchema = z.object({ id: z.string().trim().min(1).max(200) });

type Outcome = { success: true } | { success: false; error: string };

export interface RecordingSummary {
  id: string;
  title: string;
  startedByName: string;
  /** Unix millis. */
  startedAt: number;
  minutes: number | null;
  status: "recording" | "stopped" | "failed";
}

/** Who a room belongs to, and who in the workspace may see its recordings. */
interface RoomOwner {
  orgId: string;
  title: string;
  participantIds: string[];
}

async function ownerOfRoom(roomId: string): Promise<RoomOwner | null> {
  const [events, conversations, calls] = await Promise.all([
    adminDb.collection("events").where("roomId", "==", roomId).limit(1).get(),
    adminDb.collection("conversations").where("call.roomId", "==", roomId).limit(1).get(),
    adminDb.collection("calls").where("roomId", "==", roomId).limit(1).get(),
  ]);

  if (!events.empty) {
    const e = events.docs[0].data();
    return {
      orgId: e.orgId as string,
      title: (e.title as string) || "Meeting",
      participantIds: [e.createdBy as string, ...((e.attendees as string[]) ?? [])].filter(Boolean),
    };
  }
  if (!conversations.empty) {
    const c = conversations.docs[0].data();
    return {
      orgId: c.orgId as string,
      title: (c.name as string) || "Group call",
      participantIds: (c.participantIds as string[]) ?? [],
    };
  }
  if (!calls.empty) {
    const c = calls.docs[0].data();
    return {
      orgId: c.orgId as string,
      title: "Call",
      participantIds: callParticipants(c as PartyShapedCall),
    };
  }
  return null;
}

async function activeRecording(roomId: string) {
  const snap = await adminDb
    .collection(RECORDINGS)
    .where("roomId", "==", roomId)
    .where("status", "==", "recording")
    .limit(1)
    .get();
  return snap.empty ? null : snap.docs[0];
}

export async function startRecordingAction(input: unknown): Promise<Outcome> {
  const parsed = roomSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Invalid room." };
  const { roomId } = parsed.data;

  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };

  const owner = await ownerOfRoom(roomId);
  if (!owner || owner.orgId !== caller.orgId || !owner.participantIds.includes(caller.uid)) {
    return { success: false, error: "Only people in this call can record it." };
  }
  if (await activeRecording(roomId)) return { success: false, error: "This call is already being recorded." };

  const allowance = recordingAllowance(await resolveRecordingLimit(caller.orgId));
  const orgRef = adminDb.collection("organizations").doc(caller.orgId);
  const recordingRef = adminDb.collection(RECORDINGS).doc();

  /* Reserve the minutes first, in one transaction with the check, so two
     members pressing Record at once cannot both spend the last of them. */
  const reserved = await adminDb.runTransaction(async (tx) => {
    const org = await tx.get(orgRef);
    const usage = readRecordingUsage(org.data());
    const plan = planRecording({ used: usage.minutes, max: allowance });
    if (!plan.allowed) return plan;

    tx.set(
      orgRef,
      { recordingUsage: { periodKey: usage.periodKey, minutes: usage.minutes + plan.minutes } },
      { merge: true }
    );
    tx.set(recordingRef, {
      orgId: caller.orgId,
      roomId,
      title: owner.title,
      participantIds: [...new Set([...owner.participantIds, caller.uid])],
      startedBy: caller.uid,
      startedByName: caller.name,
      startedAt: AdminTimestamp.now(),
      periodKey: usage.periodKey,
      reservedMinutes: plan.minutes,
      minutes: null,
      status: "recording",
      providerRecordingId: null,
    });
    return plan;
  });
  if (!reserved.allowed) return { success: false, error: reserved.error };

  try {
    const provider = await getCallProvider();
    await provider.startRecording(roomId, { maxSeconds: reserved.minutes * 60 });
    return { success: true };
  } catch (err) {
    /* Nothing was recorded: hand the whole reservation back. */
    await refund(caller.orgId, readRecordingUsage(undefined).periodKey, reserved.minutes);
    await recordingRef.update({ status: "failed", minutes: 0 });
    return { success: false, error: err instanceof Error ? err.message : "The recording did not start." };
  }
}

async function refund(orgId: string, periodKey: string, minutes: number) {
  if (minutes <= 0) return;
  const orgRef = adminDb.collection("organizations").doc(orgId);
  await adminDb.runTransaction(async (tx) => {
    const usage = readRecordingUsage((await tx.get(orgRef)).data());
    /* A refund for last month's reservation is not this month's credit. */
    if (usage.periodKey !== periodKey) return;
    tx.set(orgRef, { recordingUsage: { periodKey, minutes: Math.max(0, usage.minutes - minutes) } }, { merge: true });
  });
}

export async function stopRecordingAction(input: unknown): Promise<Outcome> {
  const parsed = roomSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Invalid room." };
  const { roomId } = parsed.data;

  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };

  const doc = await activeRecording(roomId);
  const data = doc?.data();
  if (!doc || !data || data.orgId !== caller.orgId || !(data.participantIds as string[]).includes(caller.uid)) {
    return { success: false, error: "This call is not being recorded." };
  }

  const provider = await getCallProvider();
  try {
    await provider.stopRecording(roomId);
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "The recording did not stop." };
  }

  const reservedMinutes = data.reservedMinutes as number;
  const used = settleRecording({
    startedAtMs: (data.startedAt as FirebaseFirestore.Timestamp).toMillis(),
    stoppedAtMs: Date.now(),
    reserved: reservedMinutes,
  });
  await doc.ref.update({ status: "stopped", minutes: used, stoppedAt: FieldValue.serverTimestamp() });
  await refund(caller.orgId, data.periodKey as string, reservedMinutes - used);
  return { success: true };
}

/** Recordings of calls this person was part of, newest first. */
export async function listRecordingsAction(): Promise<
  { success: true; recordings: RecordingSummary[] } | { success: false; error: string }
> {
  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };

  /* One array-contains, no composite index; the org check and the order
     are done here. */
  const snap = await adminDb
    .collection(RECORDINGS)
    .where("participantIds", "array-contains", caller.uid)
    .limit(200)
    .get();

  const recordings = snap.docs
    .map((doc) => ({ id: doc.id, data: doc.data() }))
    .filter(({ data }) => data.orgId === caller.orgId && data.status !== "failed")
    .map(
      ({ id, data }): RecordingSummary => ({
        id,
        title: data.title as string,
        startedByName: data.startedByName as string,
        startedAt: (data.startedAt as FirebaseFirestore.Timestamp).toMillis(),
        minutes: (data.minutes as number | null) ?? null,
        status: data.status as RecordingSummary["status"],
      })
    )
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, 50);

  return { success: true, recordings };
}

/** A download link, good for an hour. */
export async function getRecordingLinkAction(
  input: unknown
): Promise<{ success: true; url: string } | { success: false; error: string }> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Invalid recording." };

  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };

  const ref = adminDb.collection(RECORDINGS).doc(parsed.data.id);
  const data = (await ref.get()).data();
  if (!data || data.orgId !== caller.orgId || !(data.participantIds as string[]).includes(caller.uid)) {
    return { success: false, error: "That recording is gone." };
  }

  try {
    const provider = await getCallProvider();
    let providerId = data.providerRecordingId as string | null;

    /* Daily's start call does not say which recording it made, so the
       first download matches it by start time and remembers it. */
    if (!providerId) {
      const startedAt = (data.startedAt as FirebaseFirestore.Timestamp).toMillis();
      const match = (await provider.listRecordings(data.roomId as string)).find(
        (r) => Math.abs(r.startedAt - startedAt) < 5 * 60_000
      );
      if (!match) return { success: false, error: "Daily has not finished this recording yet. Try again in a few minutes." };
      if (!match.finished) return { success: false, error: "This recording is still being processed. Try again in a few minutes." };
      providerId = match.id;
      await ref.update({ providerRecordingId: providerId });
    }

    const { url } = await provider.recordingLink(providerId);
    return { success: true, url };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Could not get a download link." };
  }
}
