/* ------------------------------------------------------------------ */
/*  Runs before `npm run dev` (the "predev" script).                   */
/*                                                                     */
/*  Windows paths ignore letter case, but webpack does not. Start the  */
/*  dev server from a folder typed in different case                   */
/*  (`cd desktop\projects\orbit-os\orbitos`) and webpack loads Next's  */
/*  own modules twice, once under each spelling. Two copies of the     */
/*  router's React context means every page fails in the browser with  */
/*  "invariant expected layout router to be mounted" and no hint why.  */
/*                                                                     */
/*  This compares the folder as typed with its real spelling on disk   */
/*  and stops with the right `cd` instead.                             */
/* ------------------------------------------------------------------ */

const fs = require("fs");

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
  console.error("\nNext.js breaks when they differ (every page shows 'invariant expected layout router to be mounted').");
  console.error("Open the folder with its real spelling and run it again:\n");
  console.error(`  cd "${real}"`);
  console.error("  npm run dev\n");
  process.exit(1);
}
