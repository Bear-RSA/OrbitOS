"use server";

import { FieldValue, Timestamp as AdminTimestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { requireCaller } from "@/lib/auth/caller";
import { resolveRecapLimit } from "@/lib/auth/permissions";
import { logActivity } from "@/lib/telemetry";
import { HARD_MAX_LINES_PER_SESSION } from "@/lib/transcripts/ceiling";
import {
  RECAP_CLAIM_TTL_MS,
  admitRecap,
  clipForRecap,
  parseRecap,
  readRecapUsage,
  recapAllowance,
} from "@/lib/transcripts/recap-ceiling";
import { RecapUnavailableError, requestRecap } from "@/lib/transcripts/recap-model";
import { renderTranscript } from "@/lib/transcripts/render";
import { transcriptRoomSchema } from "@/lib/validations/transcript";
import type { RecapContent, RecapPayload, StoredRecap } from "@/types/recap";
import type { ConsentDecision, TranscriptLine } from "@/types/transcript";

/* ------------------------------------------------------------------ */
/*  Meeting recaps                                                     */
/*                                                                     */
/*  Read and make the recap of a finished transcript. Who may do       */
/*  either is exactly who may read the transcript: anyone who was      */
/*  asked to consent to it. See `getTranscriptAction`.                 */
/*                                                                     */
/*  Making one is claimed in a transaction before the model is called, */
/*  so two people pressing Recap together pay for one recap, and the   */
/*  monthly counter moves only when a recap is actually stored.        */
/* ------------------------------------------------------------------ */

type Result<T = object> = ({ success: true } & T) | { success: false; error: string };

const TRANSCRIPTS = "transcripts";
const ORGANIZATIONS = "organizations";

/** The same sentence a missing transcript gets — see `getTranscriptAction`. */
const GONE = "That transcript is gone.";

function toPayload(recap: StoredRecap | undefined): RecapPayload | null {
  if (!recap || recap.status !== "ready" || !recap.summary) return null;
  return {
    summary: recap.summary,
    keyPoints: recap.keyPoints ?? [],
    decisions: recap.decisions ?? [],
    actionItems: recap.actionItems ?? [],
    generatedAt: recap.generatedAt?.toMillis?.() ?? Date.now(),
    clipped: recap.clipped === true,
  };
}

/** The recap of this meeting, if one has been made. Free: it is a read. */
export async function getRecapAction(input: unknown): Promise<Result<{ recap: RecapPayload | null }>> {
  try {
    const parsed = transcriptRoomSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: "Invalid call." };

    const caller = await requireCaller();
    if (!caller.ok) return { success: false, error: caller.error };

    const snap = await adminDb.collection(TRANSCRIPTS).doc(parsed.data.roomId).get();
    const data = snap.data();
    if (!data || data.orgId !== caller.orgId || !data.consent?.[caller.uid]) {
      return { success: false, error: GONE };
    }

    return { success: true, recap: toPayload(data.recap as StoredRecap | undefined) };
  } catch (err) {
    console.error("[Recap] Failed to read a recap:", err);
    return { success: false, error: "Could not open the recap." };
  }
}

/**
 * Makes the recap, or hands back the one already made.
 *
 * Idempotent from the reader's side: pressing it on a meeting that has a
 * recap costs nothing and returns that recap.
 */
export async function generateRecapAction(input: unknown): Promise<Result<{ recap: RecapPayload }>> {
  const parsed = transcriptRoomSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Invalid call." };

  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };

  const roomId = parsed.data.roomId;
  const ref = adminDb.collection(TRANSCRIPTS).doc(roomId);
  const orgRef = adminDb.collection(ORGANIZATIONS).doc(caller.orgId);
  const tierMax = await resolveRecapLimit(caller.orgId);

  /* ---- Claim ---- */
  type Claim =
    | { kind: "ready"; recap: RecapPayload }
    | { kind: "refused"; error: string }
    | { kind: "claimed"; title: string; consent: Record<string, { name: string; decision: ConsentDecision }>; startedAt: number; endedAt: number };

  let claim: Claim;
  try {
    claim = await adminDb.runTransaction(async (tx): Promise<Claim> => {
      const snap = await tx.get(ref);
      const data = snap.data();
      if (!data || data.orgId !== caller.orgId || !data.consent?.[caller.uid]) {
        return { kind: "refused", error: GONE };
      }

      const existing = data.recap as StoredRecap | undefined;
      const ready = toPayload(existing);
      if (ready) return { kind: "ready", recap: ready };

      if (data.status !== "ended") {
        return { kind: "refused", error: "The recap is ready to make once the call has ended." };
      }
      if (!Number(data.lineCount)) {
        return { kind: "refused", error: "Nothing was captured in this meeting, so there is nothing to recap." };
      }

      const claimedAt = existing?.claimedAt?.toMillis?.() ?? 0;
      if (existing?.status === "generating" && Date.now() - claimedAt < RECAP_CLAIM_TTL_MS) {
        return { kind: "refused", error: "Someone in this meeting is already making the recap. It will be here in a moment." };
      }

      const orgSnap = await tx.get(orgRef);
      const usage = readRecapUsage(orgSnap.data());
      const admission = admitRecap({ used: usage.recaps, max: recapAllowance(tierMax) });
      if (!admission.allowed) return { kind: "refused", error: admission.error! };

      tx.update(ref, {
        recap: { status: "generating", claimedAt: AdminTimestamp.now(), generatedBy: caller.uid },
      });

      const startedAt = (data.startedAt as FirebaseFirestore.Timestamp | null)?.toMillis?.() ?? Date.now();
      return {
        kind: "claimed",
        title: (data.title as string) || "Meeting",
        consent: data.consent,
        startedAt,
        endedAt: (data.endedAt as FirebaseFirestore.Timestamp | null)?.toMillis?.() ?? startedAt,
      };
    });
  } catch (err) {
    console.error("[Recap] Failed to claim a recap:", err);
    return { success: false, error: "Could not start the recap." };
  }

  if (claim.kind === "ready") return { success: true, recap: claim.recap };
  if (claim.kind === "refused") return { success: false, error: claim.error };

  /* ---- Generate ---- */
  const release = async (error: string) => {
    await ref.update({ recap: { status: "failed", error } }).catch(() => {});
  };

  try {
    const lineSnap = await ref.collection("lines").orderBy("at", "asc").limit(HARD_MAX_LINES_PER_SESSION).get();
    const lines: TranscriptLine[] = lineSnap.docs.map((doc) => {
      const d = doc.data();
      return {
        uid: (d.uid as string) ?? "",
        name: (d.name as string) ?? "Operative",
        seq: Number(d.seq) || 0,
        at: Number(d.at) || claim.startedAt,
        text: (d.text as string) ?? "",
      };
    });

    const text = renderTranscript({
      title: claim.title,
      startedAt: claim.startedAt,
      endedAt: claim.endedAt,
      lines,
      participants: Object.entries(claim.consent).map(([uid, record]) => ({
        uid,
        name: record.name,
        decision: record.decision,
      })),
    });

    const { text: input, clipped } = clipForRecap(text);
    const raw = await requestRecap(input);

    const names: Record<string, string> = {};
    for (const [uid, record] of Object.entries(claim.consent)) names[uid] = record.name;
    const content: RecapContent | null = parseRecap(raw, names);
    if (!content) {
      await release("The recap came back in a shape OrbitOS could not read.");
      return { success: false, error: "The recap came back unreadable. Try again." };
    }

    const generatedAt = AdminTimestamp.now();
    const stored: StoredRecap = {
      ...content,
      status: "ready",
      generatedAt: generatedAt as unknown as StoredRecap["generatedAt"],
      generatedBy: caller.uid,
      clipped,
    };

    const batch = adminDb.batch();
    batch.update(ref, { recap: stored, updatedAt: generatedAt });
    /* Counted after the fact and outside the claim's transaction, on
       purpose: a failed call should not spend the allowance. The worst
       a race does here is let one recap past the line, never bill one
       that was not made. */
    const usage = readRecapUsage((await orgRef.get()).data());
    /* A counter from last month reads as zero, and is restarted rather
       than added to. */
    batch.set(
      orgRef,
      { recapUsage: { periodKey: usage.periodKey, recaps: usage.recaps === 0 ? 1 : FieldValue.increment(1) } },
      { merge: true }
    );
    await batch.commit();

    await logActivity({
      eventType: "MEETING_RECAPPED",
      orgId: caller.orgId,
      projectId: null,
      actor: { uid: caller.uid, name: caller.name },
      metadata: { title: claim.title, actionItems: content.actionItems.length },
    });

    return {
      success: true,
      recap: { ...content, generatedAt: generatedAt.toMillis(), clipped },
    };
  } catch (err) {
    if (err instanceof RecapUnavailableError) {
      await release(err.message);
      return { success: false, error: err.message };
    }
    console.error("[Recap] Failed to generate a recap:", err);
    await release("The recap service did not answer.");
    return { success: false, error: "The recap service did not answer. Try again in a minute." };
  }
}
