import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { portalGone, portalPage } from "@/lib/desk/portal-page";
import { openPortal, readPortal } from "@/lib/desk/portal-store";

/* ------------------------------------------------------------------ */
/*  /portal/<token>: a client's private portal, public                 */
/*                                                                     */
/*  The link an Owner shares from the client's page on the desk. The   */
/*  client has no account, so the path is listed in                    */
/*  `lib/auth/public-routes`; the long random token is the key, and    */
/*  lib/desk/portal says what the page shows.                          */
/*                                                                     */
/*  no-referrer keeps the token out of the Referer header when the     */
/*  client follows the payment link to another site.                   */
/* ------------------------------------------------------------------ */

const headers = (nonce?: string) => ({
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": [
    "default-src 'none'",
    "style-src 'unsafe-inline'",
    nonce ? `script-src 'nonce-${nonce}'` : "script-src 'none'",
    "connect-src 'self'",
    "img-src 'self' data:",
    "form-action 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; "),
});

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  try {
    const open = await openPortal(token);
    if (!open) return new NextResponse(portalGone(), { status: 404, headers: headers() });
    const { view } = await readPortal(open.orgId, open.lead);
    const nonce = randomBytes(16).toString("base64");
    return new NextResponse(portalPage(view, token, nonce), { headers: headers(nonce) });
  } catch (err) {
    console.error("[Portal] Could not show a client portal:", err);
    return new NextResponse("Could not load this page. Please try again in a moment.", { status: 500, headers: { "Content-Type": "text/plain" } });
  }
}
