/* Firestore rules, exercised against the local emulator.
 *
 * Run from the repo root with `npm run test:rules` (needs Java). Each
 * check names who is acting and whether the rules should let them —
 * the refusals are the point, so a PERMISSION_DENIED in the log is
 * expected; only the "FAIL:" lines and the final count matter. */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import {
  doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs, orderBy, limit,
  serverTimestamp, arrayUnion, Timestamp, deleteDoc,
} from "firebase/firestore";

const RULES = fileURLToPath(new URL("../../firestore.rules", import.meta.url));
const env = await initializeTestEnvironment({
  projectId: "demo-orbit",
  firestore: { rules: readFileSync(RULES, "utf8"), host: "127.0.0.1", port: 8080 },
});

const ORG = "org1";
const CH = "chan_design";
const ARCH = "chan_archived";
await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  const u = (id, role, dept) => setDoc(doc(db, "users", id), { orgId: ORG, role, name: id, ...(dept ? { departmentId: dept } : {}) });
  await u("owner", "OWNER"); await u("exec", "EXECUTIVE"); await u("sarah", "MEMBER", "design");
  await u("marcus", "MEMBER", "sales"); await u("nodept", "MEMBER"); await u("lead", "TEAM_LEAD", "design");
  await setDoc(doc(db, "users", "outsider"), { orgId: "org2", role: "OWNER", name: "o" });
  const base = { orgId: ORG, participantIds: [], participantNames: {}, createdBy: "sarah", lastMessageAt: null, lastMessagePreview: null, lastMessageBy: null, lastReadAt: {} };
  await setDoc(doc(db, "conversations", CH), { ...base, type: "channel", name: "General", departmentId: "design", isDefaultChannel: true, archivedAt: null });
  await setDoc(doc(db, "conversations", ARCH), { ...base, type: "channel", name: "Old", departmentId: "design", archivedAt: Timestamp.now() });
  await setDoc(doc(db, "conversations", "th"), { ...base, type: "townhall", name: "Town Hall" });
  await setDoc(doc(db, "conversations", "dm1"), { ...base, type: "dm", participantIds: ["marcus", "sarah"] });
  for (const c of [CH, ARCH, "th", "dm1"]) {
    await setDoc(doc(db, "conversations", c, "messages", "m1"), { senderId: "sarah", text: "hi", createdAt: Timestamp.now(), attachment: null, editedAt: null, deletedAt: null });
  }
});

const as = (uid) => env.authenticatedContext(uid).firestore();
let pass = 0, fail = 0;
async function t(name, p, ok) {
  try { await (ok ? assertSucceeds(p) : assertFails(p)); pass++; }
  catch (e) { fail++; console.log("FAIL:", name, e.message?.slice(0, 200)); }
}
const chQ = (db, dept) => query(collection(db, "conversations"), where("orgId", "==", ORG), where("type", "==", "channel"), ...(dept ? [where("departmentId", "==", dept)] : []), limit(300));
const msg = (uid, extra = {}) => ({ senderId: uid, text: "hello", createdAt: serverTimestamp(), attachment: null, editedAt: null, deletedAt: null, ...extra });
const newMsg = (db, c) => doc(collection(db, "conversations", c, "messages"));

// reading channels
await t("team member reads channel", getDoc(doc(as("sarah"), "conversations", CH)), true);
await t("other team cannot", getDoc(doc(as("marcus"), "conversations", CH)), false);
await t("no-dept cannot", getDoc(doc(as("nodept"), "conversations", CH)), false);
await t("a Town Hall nobody has posted in yet reads as missing", getDoc(doc(as("sarah"), "conversations", "townhall-not-yet")), true);
await t("signed out still cannot", getDoc(doc(env.unauthenticatedContext().firestore(), "conversations", "townhall-not-yet")), false);
await t("owner reads", getDoc(doc(as("owner"), "conversations", CH)), true);
await t("exec reads", getDoc(doc(as("exec"), "conversations", CH)), true);
await t("outsider owner cannot", getDoc(doc(as("outsider"), "conversations", CH)), false);
await t("member lists own team", getDocs(chQ(as("sarah"), "design")), true);
await t("member cannot list other team", getDocs(chQ(as("sarah"), "sales")), false);
await t("member cannot list all", getDocs(chQ(as("sarah"))), false);
await t("owner lists all", getDocs(chQ(as("owner"))), true);
await t("exec lists all", getDocs(chQ(as("exec"))), true);
await t("rail query still works", getDocs(query(collection(as("sarah"), "conversations"), where("orgId", "==", ORG), where("participantIds", "array-contains", "sarah"), orderBy("lastMessageAt", "desc"), limit(50))), true);
await t("dm still private", getDoc(doc(as("owner"), "conversations", "dm1")), false);
await t("townhall still readable", getDoc(doc(as("nodept"), "conversations", "th")), true);
await t("channel messages readable by team", getDocs(collection(as("sarah"), "conversations", CH, "messages")), true);
await t("channel messages hidden from others", getDocs(collection(as("marcus"), "conversations", CH, "messages")), false);
await t("client cannot create channel", setDoc(doc(as("owner"), "conversations", "x"), { orgId: ORG, type: "channel", departmentId: "design" }), false);

// posting
await t("team member posts", setDoc(newMsg(as("sarah"), CH), msg("sarah")), true);
await t("lead posts", setDoc(newMsg(as("lead"), CH), msg("lead")), true);
await t("other team cannot post", setDoc(newMsg(as("marcus"), CH), msg("marcus")), false);
await t("nobody posts in archived", setDoc(newMsg(as("sarah"), ARCH), msg("sarah")), false);
await t("owner cannot post in archived", setDoc(newMsg(as("owner"), ARCH), msg("owner")), false);
await t("archived still readable", getDocs(collection(as("sarah"), "conversations", ARCH, "messages")), true);
await t("rail trio update in channel", updateDoc(doc(as("sarah"), "conversations", CH), { lastMessageAt: serverTimestamp(), lastMessagePreview: "x", lastMessageBy: "sarah" }), true);
await t("rail trio refused in archived", updateDoc(doc(as("sarah"), "conversations", ARCH), { lastMessageAt: serverTimestamp(), lastMessagePreview: "x", lastMessageBy: "sarah" }), false);
await t("read receipt in archived ok", updateDoc(doc(as("sarah"), "conversations", ARCH), { "lastReadAt.sarah": serverTimestamp() }), true);
await t("other team cannot mark read", updateDoc(doc(as("marcus"), "conversations", CH), { "lastReadAt.marcus": serverTimestamp() }), false);
await t("cannot archive from client", updateDoc(doc(as("owner"), "conversations", CH), { archivedAt: serverTimestamp() }), false);

// mentions
await t("post with mentions", setDoc(newMsg(as("sarah"), CH), msg("sarah", { mentions: ["lead"] })), true);
await t("too many mentions", setDoc(newMsg(as("sarah"), CH), msg("sarah", { mentions: Array.from({ length: 21 }, (_, i) => "u" + i) })), false);
await t("mentions not a list", setDoc(newMsg(as("sarah"), CH), msg("sarah", { mentions: "lead" })), false);

// reactions
const m1 = (db, c) => doc(db, "conversations", c, "messages", "m1");
await t("react own key", updateDoc(m1(as("sarah"), CH), { "reactions.sarah": arrayUnion("👍") }), true);
await t("second reaction", updateDoc(m1(as("lead"), CH), { "reactions.lead": arrayUnion("❤️") }), true);
await t("cannot react for someone else", updateDoc(m1(as("sarah"), CH), { "reactions.lead": ["👍"] }), false);
await t("off-palette refused", updateDoc(m1(as("sarah"), CH), { "reactions.sarah": arrayUnion("🍕") }), false);
await t("other team cannot react", updateDoc(m1(as("marcus"), CH), { "reactions.marcus": ["👍"] }), false);
await t("member reacts to town hall", updateDoc(m1(as("nodept"), "th"), { "reactions.nodept": ["🎉"] }), true);
await t("member still cannot post town hall", setDoc(newMsg(as("nodept"), "th"), msg("nodept")), false);
await t("no reacting in archived", updateDoc(m1(as("sarah"), ARCH), { "reactions.sarah": ["👍"] }), false);
await t("reaction + text edit refused", updateDoc(m1(as("sarah"), CH), { "reactions.sarah": ["👍"], text: "changed" }), false);
await t("dm reaction by participant", updateDoc(m1(as("marcus"), "dm1"), { "reactions.marcus": ["😂"] }), true);
await t("dm reaction by outsider", updateDoc(m1(as("owner"), "dm1"), { "reactions.owner": ["😂"] }), false);
await t("clear own reactions", updateDoc(m1(as("sarah"), CH), { "reactions.sarah": [] }), true);

await t("client cannot stamp mentionedAt", updateDoc(doc(as("sarah"), "conversations", CH), { "mentionedAt.lead": serverTimestamp() }), false);
await t("dm send with mentions batch", setDoc(newMsg(as("sarah"), "dm1"), msg("sarah", { mentions: ["marcus"] })), true);

// typing
const ty = (db, c, uid) => doc(db, "conversations", c, "typing", uid);
await t("type in own channel", setDoc(ty(as("sarah"), CH, "sarah"), { at: serverTimestamp() }), true);
await t("cannot type as someone else", setDoc(ty(as("sarah"), CH, "lead"), { at: serverTimestamp() }), false);
await t("other team cannot type", setDoc(ty(as("marcus"), CH, "marcus"), { at: serverTimestamp() }), false);
await t("client clock refused", setDoc(ty(as("sarah"), CH, "sarah"), { at: Timestamp.fromMillis(0) }), false);
await t("extra fields refused", setDoc(ty(as("sarah"), CH, "sarah"), { at: serverTimestamp(), text: "spy" }), false);
await t("member cannot type in town hall", setDoc(ty(as("nodept"), "th", "nodept"), { at: serverTimestamp() }), false);
await t("owner types in town hall", setDoc(ty(as("owner"), "th", "owner"), { at: serverTimestamp() }), true);
await t("no typing in archived", setDoc(ty(as("sarah"), ARCH, "sarah"), { at: serverTimestamp() }), false);
await t("team reads typing", getDocs(query(collection(as("lead"), "conversations", CH, "typing"), where("at", ">", Timestamp.fromMillis(0)))), true);
await t("other team cannot read typing", getDocs(query(collection(as("marcus"), "conversations", CH, "typing"), where("at", ">", Timestamp.fromMillis(0)))), false);
await t("dm outsider cannot read typing", getDocs(collection(as("owner"), "conversations", "dm1", "typing")), false);
await t("stop own typing", deleteDoc(ty(as("sarah"), CH, "sarah")), true);
await t("cannot stop someone else's", deleteDoc(ty(as("sarah"), "th", "owner")), false);

// statuses
const me = (uid) => doc(as(uid), "users", uid);
await t("pick dnd", updateDoc(me("sarah"), { operationalStatus: "dnd", manualOverride: true }), true);
await t("pick busy/away", updateDoc(me("sarah"), { operationalStatus: "away" }), true);
await t("unknown status refused", updateDoc(me("sarah"), { operationalStatus: "vacationing" }), false);
await t("stamp in call", updateDoc(me("sarah"), { inCallAt: serverTimestamp() }), true);
await t("clear in call", updateDoc(me("sarah"), { inCallAt: null }), true);
await t("client-clock in call refused", updateDoc(me("sarah"), { inCallAt: Timestamp.fromMillis(Date.now() + 1e9) }), false);
await t("status message", updateDoc(me("sarah"), { statusMessage: { text: "On site", expiresAt: Timestamp.fromMillis(Date.now() + 3600e3), outOfOffice: false } }), true);
await t("status message no expiry, ooo", updateDoc(me("sarah"), { statusMessage: { text: "", expiresAt: null, outOfOffice: true } }), true);
await t("clear status message", updateDoc(me("sarah"), { statusMessage: null }), true);
await t("too long message", updateDoc(me("sarah"), { statusMessage: { text: "x".repeat(141), expiresAt: null, outOfOffice: false } }), false);
await t("extra key in message", updateDoc(me("sarah"), { statusMessage: { text: "a", expiresAt: null, outOfOffice: false, html: "<b>" } }), false);
/* The desk files leads and commission under names: a new name goes through saveProfileAction. */
await t("cannot change own name from the browser", updateDoc(me("sarah"), { name: "owner" }), false);
await t("still edits own title and bio", updateDoc(me("sarah"), { roleDescriptor: "Designer", bio: "Hi" }), true);
await t("cannot set someone else's status", updateDoc(doc(as("sarah"), "users", "lead"), { operationalStatus: "dnd" }), false);
await t("still cannot change own role", updateDoc(me("sarah"), { role: "OWNER" }), false);
await t("still cannot change own department", updateDoc(me("sarah"), { departmentId: "sales" }), false);
await t("heartbeat still works", updateDoc(me("sarah"), { lastActivity: serverTimestamp() }), true);

// page access, as ticked in Admin Tools
await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  const u = (id, role, pageAccess) => setDoc(doc(db, "users", id), { orgId: ORG, role, name: id, departmentId: "design", pageAccess });
  await u("none", "MEMBER", []); await u("dev", "MEMBER", ["projects"]); await u("planner", "MEMBER", ["calendar"]);
  await u("chatty", "MEMBER", ["messages"]); await u("keeper", "MEMBER", ["vault"]);
  await u("shutexec", "EXECUTIVE", []); await u("shutowner", "OWNER", []); await u("nulled", "MEMBER", null); await u("broken", "MEMBER", "projects");
  await setDoc(doc(db, "projects", "p1"), { orgId: ORG, name: "P" });
  await setDoc(doc(db, "projects", "p1", "files", "f1"), { name: "F" });
  await setDoc(doc(db, "tasks", "t1"), { orgId: ORG, projectId: "p1", title: "T", assignedTo: [] });
  await setDoc(doc(db, "events", "e1"), { orgId: ORG, title: "E", attendees: [] });
  await setDoc(doc(db, "organizations", ORG), { name: "Org", ownerId: "owner" });
  await setDoc(doc(db, "organizations", ORG, "vault", "v1"), { clearance: "INTERNAL", uploadedBy: "owner" });
  for (const id of ["none", "keeper", "sarah"]) {
    await setDoc(doc(db, "organizations", ORG, "vaultUnlocks", id), { unlockedUntil: Timestamp.fromMillis(Date.now() + 3600e3) });
  }
});
const orgQ = (uid, name) => getDocs(query(collection(as(uid), name), where("orgId", "==", ORG)));
const railQ = (uid) => getDocs(query(collection(as(uid), "conversations"), where("orgId", "==", ORG), where("participantIds", "array-contains", uid), orderBy("lastMessageAt", "desc"), limit(50)));
for (const [uid, ok] of [["sarah", true], ["nulled", true], ["dev", true], ["shutowner", true], ["planner", false], ["none", false], ["shutexec", false], ["broken", false]]) {
  await t(`${uid} lists projects`, orgQ(uid, "projects"), ok);
  await t(`${uid} lists tasks`, orgQ(uid, "tasks"), ok);
  await t(`${uid} reads a project file`, getDoc(doc(as(uid), "projects", "p1", "files", "f1")), ok);
  await t(`${uid} edits a task`, updateDoc(doc(as(uid), "tasks", "t1"), { title: uid }), ok);
}
for (const [uid, ok] of [["sarah", true], ["planner", true], ["shutowner", true], ["dev", false], ["none", false]]) {
  await t(`${uid} lists events`, orgQ(uid, "events"), ok);
  await t(`${uid} edits an event`, updateDoc(doc(as(uid), "events", "e1"), { title: uid }), ok);
}
for (const [uid, ok] of [["chatty", true], ["none", false]]) {
  await t(`${uid} runs the rail query`, railQ(uid), ok);
  await t(`${uid} reads town hall`, getDoc(doc(as(uid), "conversations", "th")), ok);
  await t(`${uid} reads channel messages`, getDocs(collection(as(uid), "conversations", CH, "messages")), ok);
  await t(`${uid} posts`, setDoc(newMsg(as(uid), CH), msg(uid)), ok);
  await t(`${uid} reacts`, updateDoc(m1(as(uid), CH), { [`reactions.${uid}`]: ["👍"] }), ok);
  await t(`${uid} marks read`, updateDoc(doc(as(uid), "conversations", CH), { [`lastReadAt.${uid}`]: serverTimestamp() }), ok);
  await t(`${uid} types`, setDoc(ty(as(uid), CH, uid), { at: serverTimestamp() }), ok);
}
for (const [uid, ok] of [["sarah", true], ["keeper", true], ["none", false]]) {
  await t(`${uid} reads the vault while unlocked`, getDoc(doc(as(uid), "organizations", ORG, "vault", "v1")), ok);
}
await t("cannot open pages for yourself", updateDoc(me("none"), { pageAccess: ["projects"] }), false);
await t("cannot close them for someone else", updateDoc(doc(as("owner"), "users", "sarah"), { pageAccess: [] }), false);
await t("narrowed member still edits their profile", updateDoc(me("none"), { bio: "hi" }), true);

/* What a new workspace may start on: Free or the 14-day Growth trial, nothing it did not pay for. */
const DAY = 86400000;
/* Fresh ids each run, so a leftover doc in the emulator never turns a create into an update. */
const RUN = Date.now().toString(36);
const verified = (uid) => env.authenticatedContext(uid, { email: uid + "@example.com", email_verified: true }).firestore();
const genesis = (uid, id, subscription) => setDoc(doc(verified(uid), "organizations", id + RUN), { name: "New", ownerId: uid, createdAt: serverTimestamp(), subscription });
await t("a new workspace starts on Free", genesis("founder1", "new1", { tier: "exploration", status: "active", updatedAt: serverTimestamp() }), true);
await t("a new workspace starts on the 14-day trial", genesis("founder2", "new2", { tier: "studio_core", status: "trialing", trialEndsAt: Date.now() + 14 * DAY, updatedAt: serverTimestamp() }), true);
await t("a new workspace cannot start on Business", genesis("founder3", "new3", { tier: "business", status: "active", updatedAt: serverTimestamp() }), false);
await t("a trial cannot run for a year", genesis("founder4", "new4", { tier: "studio_core", status: "trialing", trialEndsAt: Date.now() + 365 * DAY, updatedAt: serverTimestamp() }), false);
await t("an unconfirmed email cannot open a workspace", setDoc(doc(as("founder7"), "organizations", "new7" + RUN), { name: "New", ownerId: "founder7", createdAt: serverTimestamp() }), false);
await t("a confirmed email opens a workspace on Free", setDoc(doc(verified("founder8"), "organizations", "new8" + RUN), { name: "New", ownerId: "founder8", createdAt: serverTimestamp() }), true);
await t("a new workspace cannot give itself add-ons", genesis("founder5", "new5", { tier: "exploration", status: "active", updatedAt: serverTimestamp(), addOns: { users: 50 } }), false);

/* Usage counters are quotas: an owner cannot zero them from the browser. */
await t("owner may rename the workspace", updateDoc(doc(as("owner"), "organizations", ORG), { name: "Renamed" }), true);
await t("owner cannot reset video minutes", updateDoc(doc(as("owner"), "organizations", ORG), { videoUsage: { periodKey: "2026-12", seconds: 0 } }), false);
await t("owner cannot reset recording minutes", updateDoc(doc(as("owner"), "organizations", ORG), { recordingUsage: { periodKey: "2026-12", minutes: 0 } }), false);
await t("owner cannot reset AI recap count", updateDoc(doc(as("owner"), "organizations", ORG), { recapUsage: { periodKey: "2026-12", recaps: 0 } }), false);
await t("a new workspace cannot start with its own recap count", setDoc(doc(verified("founder9"), "organizations", "new9" + RUN), { name: "New", ownerId: "founder9", createdAt: serverTimestamp(), recapUsage: { periodKey: "2026-12", recaps: -1e9 } }), false);
await t("owner cannot mark trial reminders as sent", updateDoc(doc(as("owner"), "organizations", ORG), { trialNotices: { soon: 1, ended: 1 } }), false);
await t("nobody reads the room map", getDoc(doc(as("owner"), "callRooms", "room1")), false);

/* A record stays in its own workspace: no moving a task, event or project into another company. */
await t("member cannot move a task into another workspace", updateDoc(doc(as("sarah"), "tasks", "t1"), { orgId: "org2" }), false);
await t("member cannot move an event into another workspace", updateDoc(doc(as("sarah"), "events", "e1"), { orgId: "org2" }), false);
await t("owner cannot move a project into another workspace", updateDoc(doc(as("owner"), "projects", "p1"), { orgId: "org2" }), false);
await t("owner still edits a project", updateDoc(doc(as("owner"), "projects", "p1"), { name: "P2" }), true);
await t("a new workspace cannot start with its own usage counters", setDoc(doc(verified("founder6"), "organizations", "new6" + RUN), { name: "New", ownerId: "founder6", createdAt: serverTimestamp(), videoUsage: { periodKey: "2026-12", seconds: -1e9 } }), false);

/* People who have signed up but have no workspace yet are not each other's teammates. */
await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  await setDoc(doc(db, "users", "lone1"), { orgId: "", role: "OWNER", name: "a", email: "a@example.com" });
  await setDoc(doc(db, "users", "lone2"), { orgId: "", role: "OWNER", name: "b", email: "b@example.com" });
});
await t("no-workspace user cannot read another no-workspace user", getDoc(doc(as("lone1"), "users", "lone2")), false);
await t("no-workspace user cannot list no-workspace users", getDocs(query(collection(as("lone1"), "users"), where("orgId", "==", ""))), false);
await t("no-workspace user still reads their own profile", getDoc(doc(as("lone1"), "users", "lone1")), true);

/* Sign-up writes exactly these keys; nothing else rides into the workspace joined later. */
const signup = (uid, extra = {}) => setDoc(doc(as(uid + RUN), "users", uid + RUN), { id: uid + RUN, email: uid + "@example.com", name: "New", orgId: "", role: "MEMBER", createdAt: serverTimestamp(), ...extra });
await t("sign-up creates the profile", signup("signup1"), true);
await t("sign-up cannot bring a department", signup("signup2", { departmentId: "design" }), false);
await t("sign-up cannot bring page access", signup("signup3", { pageAccess: ["desk"] }), false);

console.log(`pass ${pass} fail ${fail}`);
await env.cleanup();
process.exit(fail ? 1 : 0);
