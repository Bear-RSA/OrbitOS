import { collection, doc, onSnapshot, serverTimestamp, setDoc, type Timestamp } from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import { spotOf, spotPayload, type OfficeSpot } from "@/lib/office/spots";

/* ------------------------------------------------------------------ */
/*  The office's live spots (see `lib/office/spots`)                   */
/* ------------------------------------------------------------------ */

const spots = (orgId: string) => collection(db, "organizations", orgId, "officeSpots");

/** Everyone's spot in the workspace, as they move. A document that isn't a sound spot is left out. */
export function subscribeToOfficeSpots(orgId: string, callback: (spots: Map<string, OfficeSpot>) => void) {
  return onSnapshot(
    spots(orgId),
    (snap) => {
      const out = new Map<string, OfficeSpot>();
      for (const d of snap.docs) {
        // A write still on its way has no server time yet: count it as now.
        const at = (d.get("at", { serverTimestamps: "estimate" }) as Timestamp | null)?.toMillis?.() ?? null;
        const spot = spotOf(d.data(), at);
        if (spot) out.set(d.id, spot);
      }
      callback(out);
    },
    (err) => {
      console.error("[Office] Could not follow where people are:", err);
      callback(new Map());
    }
  );
}

/** Your own spot. Failures are quiet: the next move writes again. */
export async function saveOfficeSpot(orgId: string, uid: string, spot: Omit<OfficeSpot, "at">) {
  try {
    await setDoc(doc(spots(orgId), uid), { ...spotPayload(spot), at: serverTimestamp() });
  } catch (err) {
    console.warn("[Office] Could not share where you are:", err);
  }
}
