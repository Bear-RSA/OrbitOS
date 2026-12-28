/* ------------------------------------------------------------------ */
/*  Open a workspace for a company that sales signed up                 */
/*                                                                     */
/*  Makes the owner's login (no password: they choose it through       */
/*  "Forgot password" on the sign-in page, or the --link printed       */
/*  here), the workspace on the agreed plan, and the owner's profile.  */
/*  The same writes the onboarding page makes for a self sign-up,      */
/*  except the plan, which sales sets here instead of a trial.         */
/*                                                                     */
/*  An address that already has a login is used as it is, if it is in */
/*  no workspace yet; one already in a workspace is refused.           */
/*                                                                     */
/*  DRY RUN BY DEFAULT. Nothing is written without --apply.            */
/*                                                                     */
/*    node scripts/create-workspace.js --email=owner@example.com \     */
/*         --name="Owner Name" --workspace="Company" \                 */
/*         --tier=foundational [--billing=yearly] [--link] [--apply]   */
/*                                                                     */
/*  Tiers: exploration (Free), foundational (Starter), studio_core     */
/*  (Growth), business (Business), total_visibility (Enterprise).      */
/*  Needs the production admin credentials in .env.local, as           */
/*  scripts/set-plan.js does.                                          */
/* ------------------------------------------------------------------ */

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
/* firebase-admin exports only its modular entry points (firebase-admin/app and so on). */
const { initializeApp, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");

const TIERS = ["exploration", "foundational", "studio_core", "business", "total_visibility"];
const args = process.argv.slice(2);
const arg = (name) => (args.find((a) => a.startsWith(`--${name}=`)) || "").slice(name.length + 3).trim();
const APPLY = args.includes("--apply");
const LINK = args.includes("--link");
const EMAIL = arg("email").toLowerCase();
const NAME = arg("name").replace(/\s+/g, " ");
const WORKSPACE = arg("workspace").replace(/\s+/g, " ");
const TIER = arg("tier") || "foundational";
const BILLING = arg("billing") || "monthly";

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

if (!/^[^\s@<>,;"']+@[^\s@<>,;"']+\.[a-z]{2,}$/i.test(EMAIL)) fail("--email=<owner's email> is required");
if (NAME.length < 2 || NAME.length > 80) fail('--name="<owner\'s full name>" is required (2 to 80 characters)');
if (WORKSPACE.length < 2 || WORKSPACE.length > 80) fail('--workspace="<company name>" is required (2 to 80 characters)');
if (!TIERS.includes(TIER)) fail(`--tier must be one of ${TIERS.join(", ")}`);
if (!["monthly", "yearly"].includes(BILLING)) fail("--billing must be monthly or yearly");

function loadEnv() {
  const file = path.join(ROOT, ".env.local");
  if (!fs.existsSync(file)) throw new Error(".env.local not found. Admin credentials are required.");
  const env = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
    env[m[1]] = v;
  }
  return env;
}

async function main() {
  const env = loadEnv();
  const projectId = env.FIREBASE_PROJECT_ID || env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  initializeApp({
    credential: cert({
      projectId,
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: (env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
    }),
  });
  const auth = getAuth();
  const db = getFirestore();

  let existing = null;
  try {
    existing = await auth.getUserByEmail(EMAIL);
  } catch (err) {
    if (err && err.code !== "auth/user-not-found") throw err;
  }
  if (existing) {
    const profile = (await db.collection("users").doc(existing.uid).get()).data() || {};
    if (profile.orgId) fail(`${EMAIL} is already in a workspace (${profile.orgId}). Nothing changed.`);
  }

  const now = Timestamp.now();
  const subscription = { tier: TIER, status: "active", billing: BILLING, updatedAt: now };

  console.log(`Project:   ${projectId}`);
  console.log(`Owner:     ${NAME} <${EMAIL}> (${existing ? `existing login ${existing.uid}` : "new login, no password"})`);
  console.log(`Workspace: ${WORKSPACE}, on ${TIER} (${BILLING})`);
  if (!APPLY) {
    console.log("\nDry run: nothing written. Add --apply to create it.");
    return;
  }

  const user = existing || (await auth.createUser({ email: EMAIL, displayName: NAME, emailVerified: false }));
  const orgRef = db.collection("organizations").doc();
  const batch = db.batch();
  batch.set(orgRef, { name: WORKSPACE, ownerId: user.uid, createdAt: now, subscription });
  batch.set(
    db.collection("users").doc(user.uid),
    { id: user.uid, email: EMAIL, name: NAME, orgId: orgRef.id, role: "OWNER", createdAt: now },
    { merge: true }
  );
  await batch.commit();

  console.log(`\nCreated workspace ${orgRef.id} for ${EMAIL}.`);
  console.log("They sign in at https://www.orbit-os.co.za/login: \"Forgot password\" with this address sets their password.");
  if (LINK) {
    const link = await auth.generatePasswordResetLink(EMAIL, { url: "https://www.orbit-os.co.za/login" });
    console.log(`Set-password link (works for an hour; send it to the owner only):\n${link}`);
  }
}

main().catch((err) => {
  console.error(err && err.message ? err.message : err);
  process.exit(1);
});
