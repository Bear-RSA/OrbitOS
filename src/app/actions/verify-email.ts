"use server";

import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { getServerSession } from "@/lib/auth/session";
import { repointToOurHandler } from "@/lib/auth/reset-link";
import { sendVerifyEmail } from "@/lib/email/sendVerifyEmail";

/* ------------------------------------------------------------------ */
/*  Confirm your email before opening a workspace                       */
/*                                                                     */
/*  The Firestore rules let a workspace be created only by someone     */
/*  whose email is verified, so a sign-up cannot open trials under an  */
/*  address it does not own. This sends the confirmation link to the   */
/*  signed-in caller's own address and nowhere else, at most once a    */
/*  minute and five times an hour.                                     */
/* ------------------------------------------------------------------ */

export type VerifyEmailResult = { ok: true; alreadyVerified?: boolean } | { ok: false; error: string };

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const MAX_PER_HOUR = 5;

/** Who is asking: their ID token when the page has one (right after sign-up the
 *  session cookie may not be set yet), else the session cookie. */
async function callerUid(idToken?: string): Promise<string | null> {
  if (typeof idToken === "string" && idToken) {
    try {
      return (await adminAuth.verifyIdToken(idToken)).uid;
    } catch {
      /* fall through to the cookie */
    }
  }
  return (await getServerSession())?.uid ?? null;
}

export async function sendVerifyEmailAction(idToken?: string): Promise<VerifyEmailResult> {
  const uid = await callerUid(idToken);
  if (!uid) return { ok: false, error: "Sign in again, then try once more." };

  let email: string | undefined;
  try {
    const user = await adminAuth.getUser(uid);
    if (user.emailVerified) return { ok: true, alreadyVerified: true };
    email = user.email;
  } catch (err) {
    console.error("[VerifyEmail] Could not load the account:", err);
    return { ok: false, error: "Couldn't send the email right now. Try again shortly." };
  }
  if (!email) return { ok: false, error: "This account has no email address to confirm." };

  // Throttle per account. The doc has no client rules, so only the server touches it.
  const ref = adminDb.collection("emailVerifySends").doc(uid);
  const now = Date.now();
  try {
    const verdict = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const recent = ((snap.data()?.sentAt as number[] | undefined) ?? []).filter((t) => now - t < HOUR);
      if (recent.length && now - Math.max(...recent) < MINUTE) return "wait";
      if (recent.length >= MAX_PER_HOUR) return "hour";
      tx.set(ref, { sentAt: [...recent, now] });
      return "ok";
    });
    if (verdict === "wait") return { ok: false, error: "We just sent one. Give it a minute, and check your spam folder." };
    if (verdict === "hour") return { ok: false, error: "That's a few emails already. Try again in an hour." };
  } catch (err) {
    console.error("[VerifyEmail] Throttle check failed:", err);
    return { ok: false, error: "Couldn't send the email right now. Try again shortly." };
  }

  let link: string | null = null;
  try {
    link = repointToOurHandler(await adminAuth.generateEmailVerificationLink(email), "verifyEmail");
  } catch (err) {
    console.error("[VerifyEmail] Could not generate a link:", err);
  }
  // A send that never left does not count against them.
  const unclaim = () => ref.update({ sentAt: FieldValue.arrayRemove(now) }).catch(() => {});
  if (!link) {
    await unclaim();
    return { ok: false, error: "Couldn't send the email right now. Try again shortly." };
  }

  const sent = await sendVerifyEmail({ email, verifyLink: link });
  if (!sent.success) await unclaim();
  if (!sent.success) return { ok: false, error: "Couldn't send the email right now. Try again shortly." };
  return { ok: true };
}
