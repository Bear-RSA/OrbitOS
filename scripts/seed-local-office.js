/* ------------------------------------------------------------------ */
/*  A demo workspace for local Firebase, to see the office filled      */
/*                                                                     */
/*  With `npm run emulators` running, makes "Local Studio": four       */
/*  departments and a dozen made-up people in every presence state,    */
/*  and makes the local sign-in account (LOCAL_SIGN_IN_EMAIL, default  */
/*  dev@orbitos.local) its Owner, so `npm run dev` opens straight      */
/*  into it.                                                           */
/*                                                                     */
/*    node scripts/seed-local-office.js          seed once             */
/*    node scripts/seed-local-office.js --live   and keep it alive     */
/*                                                                     */
/*  Presence trusts a heartbeat for 5 minutes, so a seeded office      */
/*  empties after that. --live re-stamps everyone every 2 minutes and  */
/*  moves somebody now and then (into a call, away, back to their      */
/*  desk), to watch the floor change. Ctrl+C to stop.                  */
/*                                                                     */
/*  Emulators only: it sets the emulator hosts itself, has no key, and */
/*  refuses a project that is not a `demo-` one. Safe to run again: it */
/*  rewrites the same documents.                                       */
/* ------------------------------------------------------------------ */

const fs = require("fs");
const path = require("path");

process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
delete process.env.GOOGLE_APPLICATION_CREDENTIALS;

const PROJECT = "demo-orbitos";
if (!PROJECT.startsWith("demo-")) throw new Error("Refusing a non-demo project");

const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");

const app = initializeApp({ projectId: PROJECT });
const db = getFirestore(app);
const auth = getAuth(app);

/** LOCAL_SIGN_IN_EMAIL from .env.local, read by hand (no dotenv here). */
function signInEmail() {
  try {
    const text = fs.readFileSync(path.join(__dirname, "..", ".env.local"), "utf8");
    const hit = text.match(/^LOCAL_SIGN_IN_EMAIL=(.+)$/m);
    if (hit) return hit[1].trim().toLowerCase();
  } catch {}
  return "dev@orbitos.local";
}

const ORG = "local-studio";

const DEPARTMENTS = [
  { id: "local-design", name: "Design", tint: "ocean" },
  { id: "local-engineering", name: "Engineering", tint: "violet" },
  { id: "local-sales", name: "Sales", tint: "amber" },
  { id: "local-ops", name: "Operations", tint: "emerald" },
];

// Made-up people. status: what they chose; call: in a call; seen: false means not in.
const PEOPLE = [
  { id: "local-amara", name: "Amara Dlamini", dept: "local-design", status: "available" },
  { id: "local-ben", name: "Ben Naidoo", dept: "local-design", status: "focused" },
  { id: "local-chloe", name: "Chloe van Wyk", dept: "local-design", status: "available", call: true },
  { id: "local-dev", name: "Dev Pillay", dept: "local-engineering", status: "busy" },
  { id: "local-eli", name: "Eli Mokoena", dept: "local-engineering", status: "available", call: true },
  { id: "local-fatima", name: "Fatima Khan", dept: "local-engineering", status: "dnd" },
  { id: "local-gugu", name: "Gugu Zulu", dept: "local-engineering", status: "available", seen: false },
  { id: "local-hannah", name: "Hannah Botha", dept: "local-sales", status: "away", note: "Client lunch, back at 2" },
  { id: "local-isaac", name: "Isaac Mahlangu", dept: "local-sales", status: "available" },
  { id: "local-jade", name: "Jade Petersen", dept: "local-sales", status: "available", seen: false },
  { id: "local-kyle", name: "Kyle Nkosi", dept: "local-ops", status: "available" },
  { id: "local-lerato", name: "Lerato Molefe", dept: null, status: "away" },
];

async function ownerUid(email) {
  const found = await auth.getUserByEmail(email).catch(() => null);
  if (found) return found.uid;
  const made = await auth.createUser({ email, emailVerified: true, displayName: "Local Developer" });
  return made.uid;
}

function presenceFields(p, now) {
  const seen = p.seen !== false;
  return {
    operationalStatus: p.status,
    manualOverride: p.status !== "available",
    lastActivity: seen ? Timestamp.fromMillis(now) : null,
    inCallAt: seen && p.call ? Timestamp.fromMillis(now) : null,
    statusMessage: p.note ? { text: p.note, expiresAt: null, outOfOffice: false } : null,
  };
}

async function seed() {
  try {
    await db.listCollections();
  } catch {
    console.error("Local Firestore isn't answering on 127.0.0.1:8080. Start it with `npm run emulators` first.");
    process.exit(1);
  }

  const email = signInEmail();
  const uid = await ownerUid(email);
  const now = Date.now();
  const batch = db.batch();

  batch.set(db.collection("organizations").doc(ORG), {
    name: "Local Studio",
    ownerId: uid,
    createdAt: new Date(now),
    subscription: { tier: "studio_core", status: "active", updatedAt: new Date(now) },
  });
  for (const d of DEPARTMENTS) {
    batch.set(db.collection("departments").doc(d.id), {
      orgId: ORG,
      name: d.name,
      leadId: null,
      executiveId: null,
      managerId: null,
      leadTitle: "Team lead",
      tint: d.tint,
      description: null,
      icon: null,
      createdAt: new Date(now),
      createdBy: uid,
    });
  }
  for (const p of PEOPLE) {
    batch.set(db.collection("users").doc(p.id), {
      id: p.id,
      name: p.name,
      email: `${p.id.replace("local-", "")}@example.test`,
      orgId: ORG,
      role: "MEMBER",
      departmentId: p.dept,
      createdAt: new Date(now),
      ...presenceFields(p, now),
    });
  }
  // Town Hall, as getOrCreateTownHallAction makes it on first opening Messages.
  // Without it the nav's unread badge is refused it on every page.
  batch.set(db.collection("conversations").doc(`townhall_${ORG}`), {
    orgId: ORG,
    type: "townhall",
    name: "Town Hall",
    participantIds: [],
    participantNames: {},
    createdBy: "local-seed",
    createdAt: Timestamp.fromMillis(now),
    lastMessageAt: null,
    lastMessagePreview: null,
    lastMessageBy: null,
    lastReadAt: {},
  });
  // The local sign-in: Owner of the studio, in Design, at their desk.
  batch.set(
    db.collection("users").doc(uid),
    {
      id: uid,
      name: "Local Developer",
      email,
      orgId: ORG,
      role: "OWNER",
      departmentId: "local-design",
      createdAt: new Date(now),
      operationalStatus: "available",
      manualOverride: false,
      lastActivity: Timestamp.fromMillis(now),
    },
    { merge: true }
  );
  await batch.commit();

  console.log(`Seeded "Local Studio" (${DEPARTMENTS.length} departments, ${PEOPLE.length} people).`);
  console.log(`${email} is its Owner. Open http://localhost:3000/office`);
}

/** Re-stamps everyone who is in, and now and then moves one person somewhere else. */
async function pulse(round) {
  const now = Date.now();
  const batch = db.batch();
  const mover = round > 0 ? PEOPLE[(round * 5) % PEOPLE.length] : null;
  if (mover && mover.seen !== false) {
    const next = mover.call ? { call: false, status: "available" } : mover.status === "away" ? { status: "available" } : round % 2 ? { call: true } : { status: "away" };
    Object.assign(mover, next);
    console.log(`  ${mover.name} → ${mover.call ? "in a call" : mover.status}`);
  }
  for (const p of PEOPLE) batch.update(db.collection("users").doc(p.id), presenceFields(p, now));
  await batch.commit();
}

(async () => {
  await seed();
  if (!process.argv.includes("--live")) return process.exit(0);
  console.log("Keeping the office alive (every 2 minutes). Ctrl+C to stop.");
  let round = 0;
  setInterval(() => pulse(++round).catch((e) => console.error("  pulse failed:", e.message)), 120_000);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
