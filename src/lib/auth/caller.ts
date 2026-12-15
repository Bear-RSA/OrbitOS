import { adminDb } from "@/lib/firebase/admin";
import { canOpenPage, PAGE_LABEL, pagesOf, type PageKey } from "@/lib/access/pages";
import { requireServerUid } from "./session";

/* ------------------------------------------------------------------ */
/*  Who is making this request?                                        */
/*                                                                     */
/*  Server actions run with the Admin SDK, which bypasses Firestore    */
/*  rules by design. That makes the identity a server action acts on   */
/*  the whole of its authorization, and it has to come from the        */
/*  session cookie.                                                    */
/*                                                                     */
/*  Many actions here used to take a `uid` in their payload instead.   */
/*  A uid from the browser is a claim, not a credential: any signed-in */
/*  user could send someone else's and act as them — delete their      */
/*  work, read their workspace, file log entries under their name.     */
/*  The uid parameters survive in some signatures so existing call     */
/*  sites keep compiling, but they are ignored; this is the only       */
/*  answer to "who is calling" that any of them trust.                 */
/*                                                                     */
/*  `calls.ts` and `messages.ts` each grew a private copy of this      */
/*  guard first. This is that same shape, lifted somewhere the rest of */
/*  the action layer can reach it.                                     */
/* ------------------------------------------------------------------ */

export type Caller =
  | {
      ok: true;
      uid: string;
      orgId: string;
      name: string;
      role: string;
      /** The department (team) they are filed in, or null. */
      departmentId: string | null;
      /** The pages they may open. See `lib/access/pages`. */
      pages: PageKey[];
    }
  | { ok: false; error: string };

/**
 * Resolves the caller from the session cookie and guarantees they belong
 * to an organization. Never throws — the failure is a value, so actions
 * can return it as their own error without a try/catch.
 */
export async function requireCaller(): Promise<Caller> {
  let uid: string;
  try {
    uid = await requireServerUid();
  } catch {
    return { ok: false, error: "Your session has expired. Sign in again." };
  }

  const snap = await adminDb.collection("users").doc(uid).get();
  if (!snap.exists) return { ok: false, error: "User not found." };

  const data = snap.data()!;
  if (!data.orgId) return { ok: false, error: "Unauthorized." };

  return {
    ok: true,
    uid,
    orgId: data.orgId as string,
    name: (data.name as string) || "Operative",
    role: (data.role as string) || "MEMBER",
    departmentId: typeof data.departmentId === "string" ? data.departmentId : null,
    pages: pagesOf(data),
  };
}

/** What a refused page says, here and on the API. */
export function pageRefusal(page: PageKey): string {
  return `You don't have access to ${PAGE_LABEL[page]}. Ask Internal Management to turn it on.`;
}

/** The caller, required to have been given this page in Admin Tools. */
export async function requirePage(page: PageKey): Promise<Caller> {
  const caller = await requireCaller();
  if (!caller.ok) return caller;
  return caller.pages.includes(page) ? caller : { ok: false, error: pageRefusal(page) };
}

/**
 * The caller, required to hold OWNER clearance.
 *
 * A convenience over `requireCaller` for the actions that are owner-only,
 * so the role check reads the same way everywhere rather than being
 * re-spelled per call site.
 */
export async function requireOwner(): Promise<Caller> {
  const caller = await requireCaller();
  if (!caller.ok) return caller;
  if (caller.role !== "OWNER") {
    return { ok: false, error: "Only the workspace owner can do this." };
  }
  return caller;
}

/**
 * Whether this caller has entered the Vault passcode recently enough that
 * `organizations/{orgId}/vaultUnlocks/{uid}` is still within its expiry.
 *
 * Firestore rules already gate every direct client read of the Vault on
 * this same document (via `get()`, mirroring how `userData()` above reads
 * across documents for a rule check). This is the matching check for the
 * server actions, which run on the Admin SDK and are not subject to rules
 * at all — without it, a member locked out of the UI could still call
 * `getVaultDownloadUrlAction` or the other vault actions directly.
 */
export async function requireVaultUnlock(orgId: string, uid: string): Promise<boolean> {
  try {
    const [snap, userSnap] = await Promise.all([
      adminDb.collection("organizations").doc(orgId).collection("vaultUnlocks").doc(uid).get(),
      adminDb.collection("users").doc(uid).get(),
    ]);
    // Losing the Vault page closes it at once, even mid-unlock.
    if (!snap.exists || !canOpenPage(userSnap.data(), "vault")) return false;

    const unlockedUntil = snap.data()?.unlockedUntil;
    if (!unlockedUntil?.toDate) return false;

    return unlockedUntil.toDate().getTime() > Date.now();
  } catch (err) {
    console.error("[Vault] Could not check unlock state:", err);
    return false;
  }
}
