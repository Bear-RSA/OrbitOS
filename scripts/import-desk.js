/* ------------------------------------------------------------------ */
/*  Import the standalone MiraiStack sales desk into OrbitOS           */
/*                                                                     */
/*  Reads everything from the old desk (miraistack-desk.vercel.app)    */
/*  through its own API, signed in with its team password, and writes  */
/*  it where OrbitOS's /desk keeps it:                                 */
/*                                                                     */
/*    records and history   organizations/{org}/deskItems, deskHistory */
/*    bank statements       organizations/{org}/deskBankTxns, deskBank */
/*    company documents     re-uploaded to Cloudinary (authenticated)  */
/*                                                                     */
/*  Links to concept sites on the old desk (…/s/<id>) are rewritten to */
/*  OrbitOS's own /s/<id> when --site-origin is given.                 */
/*                                                                     */
/*  DRY RUN BY DEFAULT. Nothing is written without --apply. It refuses */
/*  to write into a desk that already has records unless --force.      */
/*                                                                     */
/*    DESK_TEAM_PASSWORD=... node scripts/import-desk.js               */
/*        --from=https://miraistack-desk.vercel.app                    */
/*        --site-origin=https://www.orbit-os.co.za                     */
/*        [--apply] [--force]                                          */
/*                                                                     */
/*  The workspace is NEXT_PUBLIC_SALES_DESK_ORG_ID from .env.local.    */
/* ------------------------------------------------------------------ */

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const admin = require(path.join(ROOT, "node_modules", "firebase-admin"));
const { v2: cloudinary } = require(path.join(ROOT, "node_modules", "cloudinary"));

const args = process.argv.slice(2);
const arg = (name) => (args.find((a) => a.startsWith(`--${name}=`)) || "").slice(name.length + 3);
const APPLY = args.includes("--apply");
const FORCE = args.includes("--force");
const FROM = arg("from").replace(/\/+$/, "");
const SITE_ORIGIN = arg("site-origin").replace(/\/+$/, "");
const PASSWORD = process.env.DESK_TEAM_PASSWORD || "";

if (!/^https:\/\//.test(FROM) || !PASSWORD) {
  console.error("Usage: DESK_TEAM_PASSWORD=... node scripts/import-desk.js --from=https://<old desk> [--site-origin=https://<orbitos>] [--apply] [--force]");
  process.exit(1);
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

const env = loadEnv();
const ORG = (env.NEXT_PUBLIC_SALES_DESK_ORG_ID || "").trim();
if (!ORG) {
  console.error("Set NEXT_PUBLIC_SALES_DESK_ORG_ID in .env.local to the MiraiStack workspace id first.");
  process.exit(1);
}

admin.initializeApp({
  credential: admin.credential.cert({
    projectId: env.FIREBASE_PROJECT_ID,
    clientEmail: env.FIREBASE_CLIENT_EMAIL,
    privateKey: (env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
  }),
});
cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
  secure: true,
});
const db = admin.firestore();
const orgRef = db.collection("organizations").doc(ORG);

async function oldDesk(p) {
  const r = await fetch(FROM + p, { headers: { "x-team-key": PASSWORD } });
  if (r.status === 401) throw new Error("The old desk refused the password.");
  if (!r.ok) throw new Error(`${p} answered ${r.status}`);
  return r;
}

/** Old concept-site links point at the old desk; point them at OrbitOS. */
function relink(value) {
  if (!SITE_ORIGIN) return value;
  const from = FROM + "/s/";
  const json = JSON.stringify(value);
  return json.includes(from) ? JSON.parse(json.split(from).join(SITE_ORIGIN + "/s/")) : value;
}

const safe = (n) =>
  String(n || "document").normalize("NFKD").replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "-").slice(0, 100) || "document";

async function commit(writes) {
  for (let i = 0; i < writes.length; i += 450) {
    const batch = db.batch();
    writes.slice(i, i + 450).forEach((w) => w(batch));
    await batch.commit();
  }
}

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN (no writes)"}: ${FROM} -> organizations/${ORG}\n`);

  const org = await orgRef.get();
  if (!org.exists) throw new Error(`No workspace with id ${ORG}.`);
  const existing = await orgRef.collection("deskItems").limit(1).get();
  if (!existing.empty && !FORCE) throw new Error("This workspace's desk already has records. Re-run with --force to import on top of them.");

  const { state } = await (await oldDesk("/api/state")).json();
  const { bank } = await (await oldDesk("/api/bank")).json();

  const writes = [];
  const counts = {};
  let files = 0;

  for (const [col, records] of Object.entries(state || {})) {
    if (col === "history" || !records || typeof records !== "object") continue;
    for (const [id, rawDoc] of Object.entries(records)) {
      let doc = relink(rawDoc);

      // A stored document file moves from the old private blob store to Cloudinary.
      const filePath = doc && doc.file && doc.file.path;
      if (col === "docs" && typeof filePath === "string" && filePath.startsWith("desk/docs/")) {
        files++;
        if (APPLY) {
          const r = await oldDesk("/api/docfile?path=" + encodeURIComponent(filePath));
          const buf = Buffer.from(await r.arrayBuffer());
          const type = doc.file.type || r.headers.get("content-type") || "application/octet-stream";
          const publicId = `orbitos/desk/${ORG}/docs/${id}/${Date.now().toString(36)}-${safe(doc.file.name || filePath.split("/").pop())}`;
          await cloudinary.uploader.upload(`data:${type};base64,${buf.toString("base64")}`, {
            resource_type: "raw",
            type: "authenticated",
            public_id: publicId,
            overwrite: true,
          });
          doc = { ...doc, file: { ...doc.file, path: publicId } };
          console.log(`  moved file ${filePath}`);
        }
      }

      const ref = orgRef.collection("deskItems").doc(`${col}:${id}`);
      const body = { col, id, json: JSON.stringify(doc), updatedAt: doc.updatedAt || new Date().toISOString() };
      writes.push((b) => b.set(ref, body));
      counts[col] = (counts[col] || 0) + 1;
    }
  }

  const history = Array.isArray(state.history) ? state.history : [];
  for (const line of history) {
    writes.push((b) => b.set(orgRef.collection("deskHistory").doc(), { t: line.t || "", json: JSON.stringify(line) }));
  }

  const txns = Object.values((bank && bank.txns) || {});
  for (const t of txns) {
    writes.push((b) => b.set(orgRef.collection("deskBankTxns").doc(t.id), { imp: t.imp || "", json: JSON.stringify(t) }));
  }
  writes.push((b) =>
    b.set(orgRef.collection("deskBank").doc("meta"), {
      rules: JSON.stringify((bank && bank.rules) || {}),
      imports: JSON.stringify((bank && bank.imports) || {}),
    })
  );

  for (const [col, n] of Object.entries(counts)) console.log(`  ${col.padEnd(10)} ${n}`);
  console.log(`  history    ${history.length}`);
  console.log(`  bank txns  ${txns.length}`);
  console.log(`  doc files  ${files}${APPLY ? " (moved)" : " (would move)"}`);
  if (SITE_ORIGIN) console.log(`  concept-site links rewritten to ${SITE_ORIGIN}/s/<id>`);

  if (!APPLY) {
    console.log("\nNothing written. Re-run with --apply to import.");
    return;
  }
  await commit(writes);
  console.log(`\nImported ${writes.length} records.`);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error("\nImport failed:", err.message || err);
    process.exit(1);
  }
);
