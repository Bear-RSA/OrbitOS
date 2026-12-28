import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase/admin";
import { SESSION_COOKIE_NAME, SESSION_MAX_AGE_MS } from "@/lib/auth/session";

/* ------------------------------------------------------------------ */
/*  Session Cookie Exchange                                            */
/*                                                                     */
/*  Firebase Auth lives client-side, so the server has no way to know  */
/*  who is calling. This route trades a freshly-minted Firebase ID     */
/*  token for an httpOnly session cookie the server can verify on      */
/*  every request.                                                     */
/*                                                                     */
/*  POST   — establish a session (called after sign-in / sign-up)      */
/*  DELETE — tear it down (called on sign-out)                         */
/* ------------------------------------------------------------------ */

// firebase-admin is Node-only; it cannot run on the Edge runtime.
export const runtime = "nodejs";

function sessionCookieOptions(maxAgeSeconds: number) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

/**
 * Only the app's own fetch may mint a session. A form on another site can post here but can't
 * send JSON (that needs a CORS preflight we never answer), and a browser names the page it came
 * from in Origin. Without both checks, another site could sign a visitor into the attacker's
 * account (login CSRF), and whatever they typed next would land in that account.
 *
 * No freshness check on the token's auth_time: the auth provider re-mints this cookie from the
 * browser's saved Firebase sign-in on every load, which can be weeks old by design.
 */
function fromOurOwnPage(req: NextRequest): boolean {
  const type = req.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("application/json")) return false;
  const origin = req.headers.get("origin");
  if (!origin) return true; // same-origin fetches may leave it out; the JSON check still holds
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host);
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  if (!fromOurOwnPage(req)) {
    return NextResponse.json({ error: "Sign in from OrbitOS itself." }, { status: 403 });
  }
  try {
    const body = await req.json();
    const idToken = body?.idToken;

    if (!idToken || typeof idToken !== "string") {
      return NextResponse.json({ error: "Missing idToken." }, { status: 400 });
    }

    // Verify before minting. `checkRevoked` rejects tokens belonging to
    // users who have been disabled or had their sessions revoked.
    await adminAuth.verifyIdToken(idToken, true);

    const sessionCookie = await adminAuth.createSessionCookie(idToken, {
      expiresIn: SESSION_MAX_AGE_MS,
    });

    const response = NextResponse.json({ success: true });
    response.cookies.set({
      ...sessionCookieOptions(SESSION_MAX_AGE_MS / 1000),
      value: sessionCookie,
    });
    return response;
  } catch (error) {
    console.error("[Session] Failed to establish session:", error);
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.set({ ...sessionCookieOptions(0), value: "" });
  return response;
}
