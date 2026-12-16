import { NextResponse } from "next/server";
import { deskOrgId } from "@/lib/desk/access-client";
import { DESK_ID } from "@/lib/desk/ops";
import { readDeskLead, readLatestProposal } from "@/lib/desk/store";
import { page } from "@/lib/desk/site-page.js";

/* ------------------------------------------------------------------ */
/*  /s/<lead id> — a concept website, public                           */
/*                                                                     */
/*  The link the sales desk sends a prospect. No account is needed to  */
/*  open it, so the path is listed in `lib/auth/public-routes`. Only   */
/*  leads the desk has generated a site for are served, and the page   */
/*  renders only public-safe fields (`site-page.js` says which). Its   */
/*  review tab shows the lead's pain points and the prices on the      */
/*  proposal saved last.                                               */
/* ------------------------------------------------------------------ */

const notFound = () =>
  new NextResponse(
    '<!DOCTYPE html><title>Not found</title><p style="font:18px system-ui;padding:40px">This concept website does not exist.</p>',
    { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const orgId = deskOrgId();
  if (!orgId || !DESK_ID.test(id)) return notFound();

  try {
    const lead = await readDeskLead(orgId, id);
    if (!lead || !lead.gen) return notFound();
    return new NextResponse(page(lead, await readLatestProposal(orgId, id), id, {
      // ?embed=1 is the live phone preview inside the review tab's before/after slider.
      embed: new URL(req.url).searchParams.get("embed") === "1",
    }) as string, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=600",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  } catch (err) {
    console.error("[Desk] Could not render a concept site:", err);
    return new NextResponse("Could not load this page", { status: 500 });
  }
}
