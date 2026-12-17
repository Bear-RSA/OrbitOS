import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";

/* ------------------------------------------------------------------ */
/*  Automatic sign-in for local work                                   */
/*                                                                     */
/*  With OrbitOS pointed at local Firebase (`npm run emulators`, see   */
/*  the end of .env.example), the app signs itself in so there is no   */
/*  login screen to get past. This hands it a custom token for one     */
/*  local account; `lib/firebase/local-sign-in` uses it, and the usual */
/*  session cookie and profile follow as they would after a sign-in.   */
/*                                                                     */
/*  Who: LOCAL_SIGN_IN_EMAIL in .env.local, default dev@orbitos.local. */
/*  With a copy of production loaded, set it to anyone's email to see  */
/*  OrbitOS as them. Their record keeps its uid, so their workspace,   */
/*  role and desk access come with it. An email with no record gets a  */
/*  new Owner with no workspace, who is taken through onboarding once. */
/*                                                                     */
/*  Answers 404 unless every one of these holds, so it cannot exist    */
/*  anywhere production runs:                                          */
/*    - not a production build                                         */
/*    - both emulator hosts set (then the Admin SDK reaches only them) */
/*    - a `demo-` project id, which Firebase never connects to a real  */
/*      project                                                        */
/* ------------------------------------------------------------------ */

function isLocalFirebase(): boolean {
  const project = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "";
  return (
    process.env.NODE_ENV !== "production" &&
    Boolean(process.env.FIRESTORE_EMULATOR_HOST) &&
    Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST) &&
    project.startsWith("demo-")
  );
}

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** The uid behind `email`, making the local account (and a profile, when there is none) as needed. */
async function localUid(email: string): Promise<string> {
  const existing = await adminAuth.getUserByEmail(email).catch(() => null);
  if (existing) return existing.uid;

  // A copied workspace: the person's record names their uid.
  const found = await adminDb.collection("users").where("email", "==", email).limit(1).get();
  if (!found.empty) {
    const uid = found.docs[0].id;
    const name = found.docs[0].get("name");
    await adminAuth.createUser({ uid, email, emailVerified: true, displayName: typeof name === "string" ? name : undefined });
    return uid;
  }

  // Nobody yet: a new Owner, shaped as the signup page writes one.
  const user = await adminAuth.createUser({ email, emailVerified: true, displayName: "Local Developer" });
  await adminDb.collection("users").doc(user.uid).set({
    id: user.uid,
    email,
    name: "Local Developer",
    orgId: "",
    role: "OWNER",
    createdAt: new Date(),
  });
  return user.uid;
}

export async function GET() {
  if (!isLocalFirebase()) return json({ error: "Not found." }, 404);

  const email = (process.env.LOCAL_SIGN_IN_EMAIL || "dev@orbitos.local").trim().toLowerCase();
  try {
    const uid = await localUid(email);
    return json({ token: await adminAuth.createCustomToken(uid), email });
  } catch (err) {
    console.error("[Local sign-in] Could not sign in locally:", err);
    return json({ error: "Could not sign in locally. Is `npm run emulators` running?" }, 500);
  }
}
