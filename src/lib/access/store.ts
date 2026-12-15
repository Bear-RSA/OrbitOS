import { FieldValue, type WriteBatch } from "firebase-admin/firestore";

import { isDeskOrg } from "@/lib/desk/access-client";
import { deskRole, deskUsers } from "@/lib/desk/people";
import { adminDb } from "@/lib/firebase/admin";

import { pagesOf, type AccessGrant } from "./pages";

/* ------------------------------------------------------------------ */
/*  Page access, saved                                                 */
/*                                                                     */
/*  The pages sit on the person's own user document, where the nav and */
/*  firestore.rules can both see them. The sales desk level sits with  */
/*  the desk's other settings for them, so the desk's own team screen  */
/*  and Admin Tools change one value, not two.                         */
/*                                                                     */
/*  No "use server": callers check who is asking before they get here. */
/* ------------------------------------------------------------------ */

/** Adds the writes that give `uid` this access. The caller commits. */
export function writeAccess(batch: WriteBatch, orgId: string, uid: string, grant: AccessGrant): void {
  batch.set(adminDb.collection("users").doc(uid), { pageAccess: grant.pages }, { merge: true });

  if (isDeskOrg(orgId)) {
    // Closed means employee underneath, so reopening it later never hands back admin.
    const role = grant.desk === "admin" ? "admin" : "employee";
    batch.set(deskUsers(orgId).doc(uid), { role }, { merge: true });
  }
  if (!grant.pages.includes("vault")) {
    batch.delete(adminDb.collection("organizations").doc(orgId).collection("vaultUnlocks").doc(uid));
  }
}

/** Forgets any access left from an earlier stay, so the person starts with everything. */
export function clearAccess(batch: WriteBatch, uid: string): void {
  batch.set(adminDb.collection("users").doc(uid), { pageAccess: FieldValue.delete() }, { merge: true });
}

/** The desk role chosen for each person, by uid. Empty where there is no desk. */
export async function loadDeskChoices(orgId: string): Promise<Map<string, unknown>> {
  if (!isDeskOrg(orgId)) return new Map();
  const snap = await deskUsers(orgId).get();
  return new Map(snap.docs.map((d) => [d.id, d.data().role]));
}

/** What someone has now, as the checklist shows it. */
export function grantOf(
  orgId: string,
  person: { role?: unknown; pageAccess?: unknown },
  deskChoice: unknown
): AccessGrant {
  const pages = pagesOf(person).filter((page) => page !== "desk" || isDeskOrg(orgId));
  return { pages, desk: pages.includes("desk") ? deskRole(person.role, deskChoice) : "none" };
}
