"use server";

import { after } from "next/server";
import { Timestamp } from "firebase-admin/firestore";

import { requireCaller } from "@/lib/auth/caller";
import { adminDb } from "@/lib/firebase/admin";
import { normaliseRole } from "@/lib/members/rank";
import {
  canCancelLeave,
  canDecideLeave,
  clashWith,
  daysLabel,
  isLeaveApprover,
  LEAVE_LABEL,
  leaveOf,
  MAX_DECISION_NOTE,
  parseLeaveInput,
  rangeLabel,
  todayIso,
  workingDays,
  type LeaveRequest,
} from "@/lib/hr/leave";
import { sendLeavePush } from "@/lib/notifications/push-sender";

/* ------------------------------------------------------------------ */
/*  HR: leave requests                                                 */
/*                                                                     */
/*  At `organizations/{orgId}/leave/{id}`. No client rule opens that   */
/*  path (`match /{document=**}` refuses it), so these actions are the */
/*  only way in. The caller always comes from the session; who may    */
/*  approve, cancel or see what is decided in `lib/hr/leave`.          */
/*                                                                     */
/*  What each person sees:                                             */
/*    everyone     their own requests, and who else is off soon —      */
/*                 names and dates only, never the kind or the note,   */
/*                 since sick leave is nobody else's business          */
/*    approvers    every request in the workspace, to decide them      */
/* ------------------------------------------------------------------ */

type Outcome = { success: true } | { success: false; error: string };

/** Someone else off, as everyone may see it. */
export interface TeamAbsence {
  id: string;
  name: string;
  start: string;
  end: string;
}

export interface LeaveOverview {
  mine: LeaveRequest[];
  /** Every request in the workspace, newest first, for approvers; empty for everyone else. */
  all: LeaveRequest[];
  /** Approved leave of other people that hasn't ended, soonest first. */
  away: TeamAbsence[];
  isApprover: boolean;
  /** The Owner decides their own leave; nobody else does. */
  decidesOwn: boolean;
  today: string;
}

const leaveCol = (orgId: string) => adminDb.collection("organizations").doc(orgId).collection("leave");
const newestFirst = (a: LeaveRequest, b: LeaveRequest) => b.createdAt - a.createdAt;

export async function getLeaveOverviewAction(): Promise<{ success: true; overview: LeaveOverview } | { success: false; error: string }> {
  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };
  const today = todayIso();
  const approver = isLeaveApprover(caller.role);

  try {
    const col = leaveCol(caller.orgId);
    const [mineSnap, approvedSnap, allSnap] = await Promise.all([
      // Equality only, so no composite index; sorted here.
      col.where("requesterId", "==", caller.uid).limit(200).get(),
      col.where("status", "==", "approved").limit(500).get(),
      approver ? col.orderBy("createdAt", "desc").limit(200).get() : Promise.resolve(null),
    ]);
    const read = (snap: FirebaseFirestore.QuerySnapshot) =>
      snap.docs.map((d) => leaveOf(d.id, d.data())).filter((r): r is LeaveRequest => r !== null);

    const away = read(approvedSnap)
      .filter((r) => r.requesterId !== caller.uid && r.end >= today)
      .sort((a, b) => a.start.localeCompare(b.start))
      .slice(0, 30)
      .map((r) => ({ id: r.id, name: r.requesterName, start: r.start, end: r.end }));

    return {
      success: true,
      overview: {
        mine: read(mineSnap).sort(newestFirst),
        all: allSnap ? read(allSnap).sort(newestFirst) : [],
        away,
        isApprover: approver,
        decidesOwn: normaliseRole(caller.role) === "OWNER",
        today,
      },
    };
  } catch (err) {
    console.error("[Leave] Could not read leave:", err);
    return { success: false, error: "Could not load leave. Try again." };
  }
}

export async function requestLeaveAction(input: unknown): Promise<Outcome> {
  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };

  const parsed = parseLeaveInput(input, todayIso());
  if (!parsed.ok) return { success: false, error: parsed.error };
  const leave = parsed.leave;

  try {
    const col = leaveCol(caller.orgId);
    const existing = (await col.where("requesterId", "==", caller.uid).limit(200).get()).docs
      .map((d) => leaveOf(d.id, d.data()))
      .filter((r): r is LeaveRequest => r !== null);
    const clash = clashWith(existing, leave);
    if (clash) {
      return { success: false, error: `That overlaps your ${LEAVE_LABEL[clash.type].toLowerCase()} on ${rangeLabel(clash.start, clash.end)}.` };
    }

    const days = workingDays(leave.start, leave.end, leave.halfDay);
    const ref = await col.add({
      ...leave,
      orgId: caller.orgId,
      requesterId: caller.uid,
      requesterName: caller.name,
      days,
      status: "pending",
      createdAt: Timestamp.now(),
      decidedBy: null,
      decidedByName: null,
      decidedAt: null,
      decisionNote: "",
    });

    // Tell whoever can approve it, after the response so a slow push never holds up the form.
    after(async () => {
      try {
        const team = await adminDb.collection("users").where("orgId", "==", caller.orgId).get();
        const approvers = team.docs.filter((d) => d.id !== caller.uid && isLeaveApprover(d.data().role)).map((d) => d.id);
        await sendLeavePush({
          toUids: approvers,
          title: `${caller.name} asked for leave`,
          body: `${LEAVE_LABEL[leave.type]} · ${rangeLabel(leave.start, leave.end)} · ${daysLabel(days)}`,
          requestId: ref.id,
        });
      } catch (err) {
        console.error("[Leave] Could not tell the approvers:", err);
      }
    });
    return { success: true };
  } catch (err) {
    console.error("[Leave] Could not save the request:", err);
    return { success: false, error: "Could not send your request. Try again." };
  }
}

export async function decideLeaveAction(input: unknown): Promise<Outcome> {
  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };

  const v = (input ?? {}) as Record<string, unknown>;
  const id = typeof v.id === "string" ? v.id : "";
  const decision = v.decision;
  const note = typeof v.note === "string" ? v.note.trim() : "";
  if (!id || id.length > 128 || id.includes("/")) return { success: false, error: "That request wasn't found." };
  if (decision !== "approved" && decision !== "declined") return { success: false, error: "Approve or decline." };
  if (note.length > MAX_DECISION_NOTE) return { success: false, error: `Keep the note under ${MAX_DECISION_NOTE} characters.` };

  const ref = leaveCol(caller.orgId).doc(id);
  let decided: LeaveRequest | null = null;
  let refusal: string | null = null;
  try {
    // In a transaction, so two approvers clicking at once can't both decide it.
    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const request = snap.exists ? leaveOf(snap.id, snap.data()) : null;
      if (!request) {
        refusal = "That request wasn't found.";
        return;
      }
      if (!canDecideLeave(caller.role, caller.uid, request)) {
        refusal =
          request.status !== "pending"
            ? "Someone has already dealt with that request."
            : request.requesterId === caller.uid
              ? "Someone else has to decide your own leave."
              : "Only a Manager, Executive or the Owner can decide leave.";
        return;
      }
      tx.update(ref, { status: decision, decidedBy: caller.uid, decidedByName: caller.name, decidedAt: Timestamp.now(), decisionNote: note });
      decided = request;
    });
  } catch (err) {
    console.error("[Leave] Could not decide the request:", err);
    return { success: false, error: "Could not save that. Try again." };
  }
  if (refusal) return { success: false, error: refusal };

  const request = decided as LeaveRequest | null;
  if (request && request.requesterId !== caller.uid) {
    after(() =>
      sendLeavePush({
        toUids: [request.requesterId],
        title: decision === "approved" ? "Your leave is approved" : "Your leave was declined",
        body: `${LEAVE_LABEL[request.type]} · ${rangeLabel(request.start, request.end)}${note ? ` · "${note}"` : ""} · ${caller.name}`,
        requestId: request.id,
      })
    );
  }
  return { success: true };
}

export async function cancelLeaveAction(input: unknown): Promise<Outcome> {
  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };

  const id = typeof (input as { id?: unknown })?.id === "string" ? (input as { id: string }).id : "";
  if (!id || id.length > 128 || id.includes("/")) return { success: false, error: "That request wasn't found." };

  const ref = leaveCol(caller.orgId).doc(id);
  let refusal: string | null = null;
  try {
    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const request = snap.exists ? leaveOf(snap.id, snap.data()) : null;
      if (!request || request.requesterId !== caller.uid) {
        refusal = "That request wasn't found.";
        return;
      }
      if (!canCancelLeave(caller.uid, request, todayIso())) {
        refusal = request.status === "approved" ? "That leave has already started. Ask your manager to change it." : "That request is already closed.";
        return;
      }
      tx.update(ref, { status: "cancelled", decidedAt: Timestamp.now() });
    });
  } catch (err) {
    console.error("[Leave] Could not cancel the request:", err);
    return { success: false, error: "Could not cancel that. Try again." };
  }
  return refusal ? { success: false, error: refusal } : { success: true };
}
