import { Timestamp, doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import type { PresenceMode, UserPreferences } from "@/types/preferences";
import { MAX_STATUS_MESSAGE_LENGTH } from "@/lib/members/presence";

/* ------------------------------------------------------------------ */
/*  Your own status                                                    */
/*                                                                     */
/*  Every write a person makes about how they want to be seen: the     */
/*  status they pick, the line they leave, and whether they are in a   */
/*  call. All three are profile edits on their own user doc, which the */
/*  rules allow for nobody else.                                       */
/* ------------------------------------------------------------------ */

/**
 * Picks a status, or hands it back to "auto".
 *
 * Three fields at once, as Settings always wrote them: the preference,
 * `manualOverride` so the status engine in `syncOperationalStatusAction`
 * leaves a deliberate choice alone, and the status itself.
 */
export async function setPresenceMode(
  uid: string,
  preferences: UserPreferences,
  next: PresenceMode
): Promise<void> {
  await updateDoc(doc(db, "users", uid), {
    preferences: { ...preferences, presence: next },
    manualOverride: next !== "auto",
    /* Back to auto clears a hand-picked status; the engine sets
       "focused" again from workload if it applies. */
    operationalStatus: next === "auto" ? "available" : next,
  });
}

/** Leaves a status message, or clears it with null. */
export async function setStatusMessage(
  uid: string,
  message: { text: string; expiresAtMs: number | null; outOfOffice: boolean } | null
): Promise<void> {
  await updateDoc(doc(db, "users", uid), {
    statusMessage: message
      ? {
          text: message.text.trim().slice(0, MAX_STATUS_MESSAGE_LENGTH),
          expiresAt: message.expiresAtMs ? Timestamp.fromMillis(message.expiresAtMs) : null,
          outOfOffice: message.outOfOffice,
        }
      : null,
  });
}

/** Marks the start of a call, or its end. Stamped by the server's clock. */
export async function setInCall(uid: string, inCall: boolean): Promise<void> {
  await updateDoc(doc(db, "users", uid), {
    inCallAt: inCall ? serverTimestamp() : null,
  });
}
