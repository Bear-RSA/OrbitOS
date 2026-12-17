/* ------------------------------------------------------------------ */
/*  Runs before `npm run dev`, `npm test` and `npm run test:watch`     */
/*  (the "predev", "pretest" and "pretest:watch" scripts).             */
/*                                                                     */
/*  Windows paths ignore letter case, but webpack does not. Start the  */
/*  dev server from a folder typed in different case                   */
/*  (`cd desktop\projects\orbit-os\orbitos`) and webpack loads Next's  */
/*  own modules twice, once under each spelling. Two copies of the     */
/*  router's React context means every page fails in the browser with  */
/*  "invariant expected layout router to be mounted" and no hint why.  */
/*                                                                     */
/*  This compares the folder as typed with its real spelling on disk   */
/*  Vitest fails the same way: its runner loads twice, and every test  */
/*  file stops at its first `describe` with "Cannot read properties of */
/*  undefined (reading 'config')".                                     */
/*                                                                     */
/*  This compares the folder as typed with its real spelling on disk   */
/*  and stops with the right `cd` instead.                             */
/* ------------------------------------------------------------------ */

const fs = require("fs");

/** The command that ran this check, from its "pre" script name: predev -> npm run dev. */
function rerun() {
  const script = (process.env.npm_lifecycle_event || "predev").replace(/^pre/, "");
  return script === "test" ? "npm test" : `npm run ${script}`;
}

const typed = process.cwd();
let real = typed;
try {
  real = fs.realpathSync.native(typed);
} catch {
  process.exit(0);
}

if (typed !== real && typed.toLowerCase() === real.toLowerCase()) {
  console.error("\nThis folder was opened with different capital letters than it has on disk:");
  console.error(`  opened as: ${typed}`);
  console.error(`  on disk:   ${real}`);
  console.error("\nNext.js and Vitest break when they differ: every page shows 'invariant expected layout");
  console.error("router to be mounted', and every test file fails with \"Cannot read properties of undefined");
  console.error("(reading 'config')\" before a single test runs.");
  console.error("Open the folder with its real spelling and run it again:\n");
  console.error(`  cd "${real}"`);
  console.error(`  ${rerun()}\n`);
  process.exit(1);
}
