/* ------------------------------------------------------------------ */
/*  Copy the live Firestore data into local Firebase                   */
/*                                                                     */
/*  For working on the UI and logic against real-looking data without  */
/*  touching production. Two steps, kept apart on purpose:             */
/*                                                                     */
/*  1. dump: READS production with a service account key and writes    */
/*     every document to .local-firebase/dump.ndjson. Read-only: it    */
/*     never writes to production.                                     */
/*                                                                     */
/*       node scripts/clone-firestore.js dump --key=C:/path/key.json   */
/*                                                                     */
/*     The key: Firebase console -> Project settings -> Service        */
/*     accounts -> Generate new private key. Keep it outside the repo, */
/*     and delete it from the console when the copy is done.           */
/*                                                                     */
/*  2. load: with `npm run emulators` running, writes the dump into    */
/*     the local Firestore emulator and makes a local sign-in for      */
/*     everyone in `users`. No key: it only knows the emulators, and   */
/*     refuses any project that is not a `demo-` one.                  */
/*                                                                     */
/*       node scripts/clone-firestore.js load [--password=...]         */
/*                                                                     */
/*  Sign-in is not copied. No password or account record leaves        */
/*  Firebase Auth: each person gets a local account with the same uid  */
/*  and email as their `users` document, so their records line up,     */
/*  and one shared local password (default "orbitlocal").              */
/*                                                                     */
/*  The dump is real customer data. It stays in .local-firebase/,      */
/*  which git ignores. Delete the folder to remove it.                 */
/* ------------------------------------------------------------------ */

const fs = require("fs");
const path = require("path");
const readline = require("readline");

const ROOT = path.join(__dirname, "..");
const OUT_DIR = path.join(ROOT, ".local-firebase");
const DUMP = path.join(OUT_DIR, "dump.ndjson");
const LOCAL_PROJECT = "demo-orbitos";

const arg = (name) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : "";
};

/* ---------- Firestore values <-> JSON, keeping their types ---------- */

const T = "__fsType";

function encode(v, fs_) {
  if (v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map((x) => encode(x, fs_));
  if (v instanceof fs_.Timestamp) return { [T]: "ts", s: v.seconds, n: v.nanoseconds };
  if (v instanceof fs_.GeoPoint) return { [T]: "geo", lat: v.latitude, lng: v.longitude };
  if (v instanceof fs_.DocumentReference) return { [T]: "ref", path: v.path };
  if (Buffer.isBuffer(v) || v instanceof Uint8Array) return { [T]: "bytes", b64: Buffer.from(v).toString("base64") };
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x, fs_)]));
}

function decode(v, db, fs_) {
  if (v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map((x) => decode(x, db, fs_));
  switch (v[T]) {
    case "ts": return new fs_.Timestamp(v.s, v.n);
    case "geo": return new fs_.GeoPoint(v.lat, v.lng);
    case "ref": return db.doc(v.path);
    case "bytes": return Buffer.from(v.b64, "base64");
  }
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decode(x, db, fs_)]));
}

/* ---------- 1. dump (reads production) ---------- */

async function dump() {
  const keyPath = arg("key");
  if (!keyPath || !fs.existsSync(keyPath)) {
    console.error("Give the service account key: node scripts/clone-firestore.js dump --key=C:/path/key.json");
    process.exit(1);
  }
  if (path.resolve(keyPath).toLowerCase().startsWith(ROOT.toLowerCase() + path.sep)) {
    console.error("Move the key outside the OrbitOS folder first, so it can never be committed.");
    process.exit(1);
  }
  for (const v of ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"]) delete process.env[v];

  const { initializeApp, cert, deleteApp } = require("firebase-admin/app");
  const fs_ = require("firebase-admin/firestore");
  const key = JSON.parse(fs.readFileSync(keyPath, "utf8"));
  const app = initializeApp({ credential: cert(key), projectId: key.project_id }, "source");
  const db = fs_.getFirestore(app);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const tmp = DUMP + ".part";
  const out = fs.createWriteStream(tmp);
  const counts = {};
  let total = 0;

  async function walk(col) {
    // listDocuments also returns documents that hold only subcollections.
    const refs = await col.listDocuments();
    for (let i = 0; i < refs.length; i += 200) {
      const chunk = refs.slice(i, i + 200);
      const snaps = await db.getAll(...chunk);
      for (const s of snaps) {
        if (!s.exists) continue;
        out.write(JSON.stringify({ path: s.ref.path, data: encode(s.data(), fs_) }) + "\n");
        const top = s.ref.path.split("/")[0] + (s.ref.path.split("/").length > 2 ? "/…/" + col.id : "");
        counts[top] = (counts[top] || 0) + 1;
        if (++total % 1000 === 0) console.log(`  ${total} documents…`);
      }
      // Subcollections, a few documents at a time.
      for (let j = 0; j < chunk.length; j += 20) {
        const subs = await Promise.all(chunk.slice(j, j + 20).map((r) => r.listCollections()));
        for (const list of subs) for (const sub of list) await walk(sub);
      }
    }
  }

  console.log(`Reading ${key.project_id} (read-only)…`);
  for (const col of await db.listCollections()) await walk(col);
  await new Promise((r) => out.end(r));
  fs.renameSync(tmp, DUMP);

  console.log(`\nCopied ${total} documents to ${path.relative(ROOT, DUMP)}:`);
  for (const [k, n] of Object.entries(counts).sort()) console.log(`  ${k.padEnd(48)} ${n}`);
  console.log("\nNext: start `npm run emulators`, then run: node scripts/clone-firestore.js load");
  await deleteApp(app);
}

/* ---------- 2. load (writes the emulators only) ---------- */

async function load() {
  if (!fs.existsSync(DUMP)) {
    console.error(`No dump yet. Run: node scripts/clone-firestore.js dump --key=...`);
    process.exit(1);
  }
  // Set before firebase-admin loads, so it can only ever reach the emulators.
  process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
  process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
  delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!LOCAL_PROJECT.startsWith("demo-")) throw new Error("Refusing a non-demo project");

  const { initializeApp, deleteApp } = require("firebase-admin/app");
  const { getAuth } = require("firebase-admin/auth");
  const fs_ = require("firebase-admin/firestore");
  const app = initializeApp({ projectId: LOCAL_PROJECT }, "local");
  const db = fs_.getFirestore(app);
  const auth = getAuth(app);

  try {
    await db.listCollections();
  } catch {
    console.error("The local Firestore isn't answering on 127.0.0.1:8080. Start it with `npm run emulators` first.");
    process.exit(1);
  }

  const password = arg("password") || "orbitlocal";
  const writer = db.bulkWriter();
  writer.onWriteError((e) => e.failedAttempts < 5);
  const people = [];
  let n = 0;

  const lines = readline.createInterface({ input: fs.createReadStream(DUMP), crlfDelay: Infinity });
  for await (const line of lines) {
    if (!line.trim()) continue;
    const { path: p, data } = JSON.parse(line);
    writer.set(db.doc(p), decode(data, db, fs_));
    const parts = p.split("/");
    if (parts.length === 2 && parts[0] === "users") people.push({ uid: parts[1], data });
    if (++n % 2000 === 0) console.log(`  ${n} documents…`);
  }
  await writer.close();
  console.log(`Loaded ${n} documents into the local Firestore.`);

  // Local sign-ins: same uid and email as the users document, a shared local password.
  let made = 0;
  const seen = new Set();
  for (const { uid, data } of people) {
    const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
    if (!email || seen.has(email)) continue;
    seen.add(email);
    const user = { uid, email, password, emailVerified: true, displayName: typeof data.name === "string" ? data.name : undefined };
    try {
      await auth.createUser(user);
      made++;
    } catch (e) {
      if (e.code === "auth/uid-already-exists" || e.code === "auth/email-already-exists") {
        await auth.updateUser(uid, { email, password, emailVerified: true }).catch(() => {});
        made++;
      } else {
        console.warn(`  Skipped a local sign-in for ${email}: ${e.message}`);
      }
    }
  }
  console.log(`Made ${made} local sign-ins. Each signs in with its own email and the password "${password}".`);

  const orgs = (await db.collection("organizations").get()).docs.map((d) => `  ${d.id}  ${d.get("name") || ""}`);
  console.log(`\nWorkspaces in the copy:\n${orgs.join("\n")}`);
  console.log("\nStop the emulators with Ctrl+C to save this copy to .local-firebase/data.");
  await deleteApp(app);
}

const step = process.argv[2];
if (step === "dump") dump().catch((e) => { console.error(e); process.exit(1); });
else if (step === "load") load().catch((e) => { console.error(e); process.exit(1); });
else {
  console.error("Use: node scripts/clone-firestore.js dump --key=C:/path/key.json   (reads production)");
  console.error("     node scripts/clone-firestore.js load [--password=...]       (writes the local emulators)");
  process.exit(1);
}
