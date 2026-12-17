import { signInWithCustomToken } from "firebase/auth";
import { auth } from "./client";

/* ------------------------------------------------------------------ */
/*  Automatic sign-in for local work                                   */
/*                                                                     */
/*  Only with NEXT_PUBLIC_FIREBASE_EMULATORS=true, which production    */
/*  never sets, and the server route behind it (app/api/dev/           */
/*  local-sign-in) refuses anything but local Firebase as well.        */
/*                                                                     */
/*  Signing in with the token fires the auth listener again, signed    */
/*  in this time, and `AuthProvider` carries on as after any sign-in:  */
/*  session cookie, then profile.                                      */
/* ------------------------------------------------------------------ */

export const LOCAL_SIGN_IN = process.env.NEXT_PUBLIC_FIREBASE_EMULATORS === "true";

let tried = false;

/**
 * Signs in as the local account. True when it did. Tried once per page
 * load, so a failure (emulators not running) falls back to the normal
 * signed-out screens instead of retrying in a loop.
 */
export async function signInLocally(): Promise<boolean> {
  if (!LOCAL_SIGN_IN || tried || typeof window === "undefined") return false;
  tried = true;
  try {
    const res = await fetch("/api/dev/local-sign-in", { cache: "no-store" });
    const body = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
    if (!res.ok || !body.token) throw new Error(body.error || `HTTP ${res.status}`);
    await signInWithCustomToken(auth, body.token);
    return true;
  } catch (err) {
    console.error("[Local sign-in] Falling back to the sign-in screen:", err);
    return false;
  }
}
