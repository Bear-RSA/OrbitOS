/* ------------------------------------------------------------------ */
/*  npm run emulators: local Firebase for working on a copy of the     */
/*  data, without touching production.                                 */
/*                                                                     */
/*  Starts the Auth and Firestore emulators (Firebase CLI, which needs */
/*  Java 11+) under the project id `demo-orbitos`. Firebase treats a   */
/*  `demo-` project as offline-only: nothing started here can reach a  */
/*  real Firebase project, even by mistake.                            */
/*                                                                     */
/*  Data lives in .local-firebase/data. It is loaded when the          */
/*  emulators start and saved when they stop with Ctrl+C. Fill it the  */
/*  first time with scripts/clone-firestore.js (see its header).       */
/*                                                                     */
/*  The app talks to these emulators when .env.local sets              */
/*  NEXT_PUBLIC_FIREBASE_EMULATORS=true (see the end of .env.example). */
/*                                                                     */
/*  Emulator dashboard: http://127.0.0.1:4000                          */
/* ------------------------------------------------------------------ */

const { spawn, spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const DATA = path.join(ROOT, ".local-firebase", "data");
const PROJECT = "demo-orbitos";

/** A folder holding java(.exe), or null when Java is already on PATH. */
function javaBin() {
  const exe = process.platform === "win32" ? "java.exe" : "java";
  if (process.env.JAVA_HOME && fs.existsSync(path.join(process.env.JAVA_HOME, "bin", exe))) {
    return path.join(process.env.JAVA_HOME, "bin");
  }
  if (spawnSync(exe, ["-version"], { stdio: "ignore" }).status === 0) return null;
  // A JDK unpacked under ~/.local (e.g. ~/.local/jdk21/jdk-21.x), no install needed.
  const local = path.join(os.homedir(), ".local");
  for (const dir of fs.existsSync(local) ? fs.readdirSync(local) : []) {
    if (!/^jdk/i.test(dir)) continue;
    const base = path.join(local, dir);
    for (const cand of [base, ...fs.readdirSync(base).map((d) => path.join(base, d))]) {
      if (fs.existsSync(path.join(cand, "bin", exe))) return path.join(cand, "bin");
    }
  }
  console.error("\nThe Firebase emulators need Java 11 or newer, and none was found.");
  console.error("Install it (winget install Microsoft.OpenJDK.21), or set JAVA_HOME, then run this again.\n");
  process.exit(1);
}

const bin = javaBin();
const env = { ...process.env };
if (bin) env.PATH = bin + path.delimiter + (env.PATH || env.Path || "");
delete env.Path; // Windows: one PATH, or the child may read the stale one
// Java takes a quarter of the machine's memory by default. A workspace's
// worth of documents needs far less, and on an 8 GB machine the rest is what
// keeps `next dev` out of swap. Override with JAVA_TOOL_OPTIONS.
if (!env.JAVA_TOOL_OPTIONS) env.JAVA_TOOL_OPTIONS = "-Xmx768m";

fs.mkdirSync(DATA, { recursive: true });
const hasData = fs.existsSync(path.join(DATA, "firebase-export-metadata.json"));
const args = [
  "emulators:start",
  "--only", "auth,firestore",
  "--project", PROJECT,
  ...(hasData ? ["--import", DATA] : []),
  "--export-on-exit", DATA,
];

if (!hasData) console.log("No saved local data yet: starting empty. Fill it with scripts/clone-firestore.js.\n");

// Windows runs the CLI's .cmd shim through a shell, which takes one command
// line; every argument here is ours, quoted, so nothing is left to the shell.
const child =
  process.platform === "win32"
    ? spawn(["firebase", ...args.map((a) => `"${a}"`)].join(" "), { cwd: ROOT, env, stdio: "inherit", shell: true })
    : spawn("firebase", args, { cwd: ROOT, env, stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 0));
child.on("error", () => {
  console.error("\nCould not start the Firebase CLI. Install it with: npm install -g firebase-tools\n");
  process.exit(1);
});
