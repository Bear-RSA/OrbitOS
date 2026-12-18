import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireDeskCaller } from "@/lib/desk/access";

/* ------------------------------------------------------------------ */
/*  /desk/app — the sales desk page itself                             */
/*                                                                     */
/*  The desk is one self-contained HTML app, brought over from the     */
/*  standalone MiraiStack desk. It is served from here, not from       */
/*  public/, because everything in public/ is reachable signed out.    */
/*  /desk frames it under the OrbitOS header, and so do /accounting   */
/*  and /hr's payroll, each with ?mode= so only its sections show.     */
/*                                                                     */
/*  Its libraries and logo are in public/desk/, which is what its      */
/*  relative paths (vendor/..., logo.png) resolve to from this URL.    */
/*  They are stock open-source files with nothing of the desk's data.  */
/* ------------------------------------------------------------------ */

const FILE = path.join(process.cwd(), "src", "lib", "desk", "desk.html");

export async function GET(req: Request) {
  const caller = await requireDeskCaller();
  if (!caller.ok && caller.status === 401) {
    return NextResponse.redirect(new URL("/login?redirect=%2Fdesk", req.url));
  }
  if (!caller.ok) {
    return new NextResponse("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  // Which tab framed it: the sales desk, Accounting or HR's payroll. Only these three words ever reach the page.
  const asked = new URL(req.url).searchParams.get("mode");
  const mode = asked === "accounting" || asked === "hr" ? asked : "sales";
  const html = (await readFile(FILE, "utf8")).replace("<head>", `<head><script>window.DESK_MODE="${mode}"</script>`);
  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "same-origin",
      // Only OrbitOS's own /desk page may frame it.
      "X-Frame-Options": "SAMEORIGIN",
      "Content-Security-Policy": "frame-ancestors 'self'",
    },
  });
}
