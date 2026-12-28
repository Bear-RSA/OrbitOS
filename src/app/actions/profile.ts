"use server";

import { adminDb } from "@/lib/firebase/admin";
import { requireServerUid } from "@/lib/auth/session";
import { cleanDisplayName, nameRefusal } from "@/lib/members/display-name";

export type SaveProfileResult = { success: true } | { success: false; error: string };

const clip = (raw: unknown, max: number) => String(raw ?? "").trim().slice(0, max);

/**
 * Saves the caller's own name, title and bio. The name goes through the server because the
 * desk files leads, proposals and commission under it (lib/members/display-name); the rules
 * refuse a name changed from the browser.
 */
export async function saveProfileAction(input: { name: string; roleDescriptor?: string; bio?: string }): Promise<SaveProfileResult> {
  let uid: string;
  try {
    uid = await requireServerUid();
  } catch {
    return { success: false, error: "Your session has expired. Sign in again." };
  }
  try {
    const ref = adminDb.collection("users").doc(uid);
    const snap = await ref.get();
    if (!snap.exists) return { success: false, error: "Your profile was not found." };
    const data = snap.data() ?? {};

    const name = cleanDisplayName(input?.name);
    const refusal = await nameRefusal(String(data.orgId || ""), uid, name, String(data.name || ""));
    if (refusal) return { success: false, error: refusal };

    const update: Record<string, string> = { name };
    if (input && "roleDescriptor" in input) update.roleDescriptor = clip(input.roleDescriptor, 120);
    if (input && "bio" in input) update.bio = clip(input.bio, 2000);
    await ref.set(update, { merge: true });
    return { success: true };
  } catch (err) {
    console.error("[Profile] Could not save:", err);
    return { success: false, error: "Couldn't save your profile. Try again." };
  }
}
