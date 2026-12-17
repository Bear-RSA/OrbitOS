"use server";

import { requireCaller } from "@/lib/auth/caller";
import { adminDb } from "@/lib/firebase/admin";
import { normaliseRole } from "@/lib/members/rank";
import { parseAvatarLook } from "@/lib/office/avatar";
import { officeDeskOf, parseOfficeDesk, type OfficeDesk } from "@/lib/office/desk";
import { parseOfficeSettings } from "@/lib/office/themes";

/* ------------------------------------------------------------------ */
/*  The office's theme and branding                                    */
/*                                                                     */
/*  How a workspace's virtual office looks: theme, accent, logo, and   */
/*  whether its name shows. Kept on `organizations/{orgId}.office`,    */
/*  which every member may read and only this action writes (the      */
/*  organization document has no client write rule).                  */
/*                                                                     */
/*  Owners only: it is the workspace's face. The caller and their role */
/*  come from the session; the settings are checked whole by           */
/*  `parseOfficeSettings`, so a bad field saves nothing.               */
/* ------------------------------------------------------------------ */

export async function saveOfficeSettingsAction(
  input: unknown
): Promise<{ success: true } | { success: false; error: string }> {
  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };
  if (normaliseRole(caller.role) !== "OWNER") return { success: false, error: "Only an Owner can change how the office looks." };

  const parsed = parseOfficeSettings(input);
  if (!parsed.ok) return { success: false, error: parsed.error };

  try {
    await adminDb
      .collection("organizations")
      .doc(caller.orgId)
      .set({ office: { ...parsed.settings, updatedAt: new Date(), updatedBy: caller.uid } }, { merge: true });
    return { success: true };
  } catch (err) {
    console.error("[Office] Could not save the office settings:", err);
    return { success: false, error: "Could not save. Try again." };
  }
}

/* ------------------------------------------------------------------ */
/*  Your avatar                                                        */
/*                                                                     */
/*  On your own user document as `officeAvatar`, so the whole          */
/*  workspace sees the same figure. Only ever the caller's own:        */
/*  the uid comes from the session, never from the request.            */
/* ------------------------------------------------------------------ */

export async function saveOfficeAvatarAction(
  input: unknown
): Promise<{ success: true } | { success: false; error: string }> {
  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };

  const parsed = parseAvatarLook(input);
  if (!parsed.ok) return { success: false, error: parsed.error };

  try {
    await adminDb.collection("users").doc(caller.uid).set({ officeAvatar: parsed.look }, { merge: true });
    return { success: true };
  } catch (err) {
    console.error("[Office] Could not save the avatar:", err);
    return { success: false, error: "Could not save your avatar. Try again." };
  }
}

/* ------------------------------------------------------------------ */
/*  Your desk: tasks, room notes, focus sessions                       */
/*                                                                     */
/*  Private, so at `users/{uid}/private/office`, which no client rule  */
/*  opens; these two actions are the only way in, each for the caller  */
/*  alone. A save is checked whole by `parseOfficeDesk`.               */
/* ------------------------------------------------------------------ */

const deskRef = (uid: string) => adminDb.collection("users").doc(uid).collection("private").doc("office");

export async function getOfficeDeskAction(): Promise<{ success: true; desk: OfficeDesk } | { success: false; error: string }> {
  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };
  try {
    const snap = await deskRef(caller.uid).get();
    return { success: true, desk: officeDeskOf(snap.data()) };
  } catch (err) {
    console.error("[Office] Could not read the desk:", err);
    return { success: false, error: "Could not load your tasks and notes." };
  }
}

export async function saveOfficeDeskAction(
  input: unknown
): Promise<{ success: true } | { success: false; error: string }> {
  const caller = await requireCaller();
  if (!caller.ok) return { success: false, error: caller.error };

  const parsed = parseOfficeDesk(input);
  if (!parsed.ok) return { success: false, error: parsed.error };

  try {
    await deskRef(caller.uid).set({ ...parsed.desk, orgId: caller.orgId, updatedAt: new Date() });
    return { success: true };
  } catch (err) {
    console.error("[Office] Could not save the desk:", err);
    return { success: false, error: "Could not save your tasks and notes." };
  }
}
