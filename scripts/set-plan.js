/* ------------------------------------------------------------------ */
/*  Put one workspace on a plan, as sales agreed it                     */
/*                                                                     */
/*  Writes organizations/{org}.subscription: the plan, monthly or      */
/*  yearly billing, and any add-ons. Ends a trial (status "active").   */
/*  Marks the workspace's upgrade request done. Plans take effect in   */
/*  about a minute (the server caches plans for 60 seconds).           */
/*                                                                     */
/*  DRY RUN BY DEFAULT. Nothing is written without --apply.            */
/*                                                                     */
/*    node scripts/set-plan.js --org=<id> --tier=studio_core            */
/*    node scripts/set-plan.js --org=<id> --tier=foundational \         */
/*         --billing=yearly --addons=users:2,whatsappNumbers:1 --apply  */
/*                                                                     */
/*  Tiers: exploration (Free), foundational (Starter), studio_core     */
/*  (Growth), business (Business), total_visibility (Enterprise).      */
/*  Add-ons (counts): users, payrollEmployees, recaps,                 */
/*  recordingMinutes, vaultGb, whatsappNumbers. --addons=none clears.  */
/* ------------------------------------------------------------------ */

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
/* firebase-admin exports only its modular entry points (firebase-admin/app and so on). */
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");

const TIERS = ["exploration", "foundational", "studio_core", "business", "total_visibility"];
const ADDONS = ["users", "payrollEmployees", "recaps", "recordingMinutes", "videoMinutes", "vaultGb", "whatsappNumbers"];
/* Most add-ons are counted in ones; video minutes in minutes (a pack is 5,000). */
const ADDON_MAX = { videoMinutes: 100000 };

const args = process.argv.slice(2);
const arg = (name) => (args.find((a) => a.startsWith(`--${name}=`)) || "").slice(name.length + 3);
const APPLY = args.includes("--apply");
const ORG = arg("org");
const TIER = arg("tier");
const BILLING = arg("billing") || "monthly";
const ADDON_ARG = arg("addons");

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

if (!/^[\w-]{1,128}$/.test(ORG)) fail("--org=<workspace id> is required");
if (!TIERS.includes(TIER)) fail(`--tier must be one of ${TIERS.join(", ")}`);
if (!["monthly", "yearly"].includes(BILLING)) fail("--billing must be monthly or yearly");

let addOns = null;
if (ADDON_ARG && ADDON_ARG !== "none") {
  addOns = {};
  for (const pair of ADDON_ARG.split(",")) {
    const [k, v] = pair.split(":");
    const n = Number(v);
    if (!ADDONS.includes(k) || !Number.isInteger(n) || n < 0 || n > (ADDON_MAX[k] || 1000)) fail(`Bad add-on "${pair}". Use name:count with names ${ADDONS.join(", ")}`);
    if (n > 0) addOns[k] = n;
  }
}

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
  initializeApp({
    credential: cert({
      projectId: env.FIREBASE_PROJECT_ID || env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: (env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
    }),
  });
  const db = getFirestore();
  const ref = db.collection("organizations").doc(ORG);
  const snap = await ref.get();
  if (!snap.exists) fail(`No workspace ${ORG}`);

  const before = snap.data().subscription || {};
  const now = Timestamp.now();
  const sub = {
    ...before,
    tier: TIER,
    status: "active",
    billing: BILLING,
    updatedAt: now,
  };
  delete sub.trialEndsAt;
  // A paid-through date comes only from PayFast payments, and once it
  // passes the plan counts as Free (tierInForce). A plan set by sales has
  // none, so it doesn't lapse because of an old PayFast period.
  delete sub.currentPeriodEnd;
  if (ADDON_ARG === "none") delete sub.addOns;
  else if (addOns) sub.addOns = addOns;

  console.log(`${ORG}  "${snap.data().name || ""}"`);
  console.log("  before:", JSON.stringify({ tier: before.tier, status: before.status, billing: before.billing, addOns: before.addOns }));
  console.log("  after: ", JSON.stringify({ tier: sub.tier, status: sub.status, billing: sub.billing, addOns: sub.addOns }));
  if (!APPLY) {
    console.log("\nDRY RUN: nothing written. Add --apply to write it.");
    return;
  }
  await ref.update({ subscription: sub });
  const reqRef = db.collection("upgradeRequests").doc(ORG);
  if ((await reqRef.get()).exists) await reqRef.set({ status: "done", doneAt: now }, { merge: true });
  console.log("\nWritten.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
