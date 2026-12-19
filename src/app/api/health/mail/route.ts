import { NextResponse } from "next/server";

import { getServerSession } from "@/lib/auth/session";
import { validateOwner } from "@/lib/auth/permissions";
import { readRecentRunFailures } from "@/lib/tasks/run-log";
import { readRecentDeliveryFailures, type DeliveryFailure } from "@/lib/tasks/mail-deliveries";
import { adminDb } from "@/lib/firebase/admin";
import { isDeskOrg } from "@/lib/desk/access-client";

/* ------------------------------------------------------------------ */
/*  Mail health                                                        */
/*                                                                     */
/*  GET /api/health/mail                                               */
/*                                                                     */
/*  The read side of `scheduled_runs` and `mail_deliveries`. Both are   */
/*  deny-all in firestore.rules, as workspace-wide operational state    */
/*  should be, so this route is the only way into either — which makes  */
/*  the two checks below the security boundary rather than a formality. */
/*  Middleware skips /api/* on the understanding that each route        */
/*  authenticates itself.                                              */
/*                                                                     */
/*  OWNER only, and not merely on principle: a failure line quotes the */
/*  sender's error verbatim, and those name the recipient the mail was */
/*  refused for. That is a colleague's address, not the caller's.      */
/*                                                                     */
/*  Returns only runs and deliveries that went badly. Empty arrays mean */
/*  every scheduled mail AND every engagement invite in the window went */
/*  out and arrived, which is what lets the banner render nothing at    */
/*  all on a normal day.                                                */
/* ------------------------------------------------------------------ */

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { isOwner, orgId } = await validateOwner(session.uid);
  if (!isOwner || !orgId) {
    // Not an error the member can act on, and not their business either.
    return NextResponse.json({ failures: [], deliveryFailures: [] });
  }

  /* Neither store records a workspace. Scheduled runs are the platform's
     own jobs, so only the owner of the home workspace (who runs OrbitOS)
     sees them. A delivery failure belongs to the workspace whose event
     sent the invite; anything that cannot be traced to one is left out. */
  const [failures, allDeliveryFailures] = await Promise.all([
    isDeskOrg(orgId) ? readRecentRunFailures() : Promise.resolve([]),
    readRecentDeliveryFailures(),
  ]);
  const deliveryFailures = await ownFailures(allDeliveryFailures, orgId);

  return NextResponse.json({ failures, deliveryFailures });
}

async function ownFailures(list: DeliveryFailure[], orgId: string): Promise<DeliveryFailure[]> {
  const ids = [...new Set(list.map((f) => f.engagementId).filter((id): id is string => !!id))];
  if (!ids.length) return [];
  const snaps = await adminDb.getAll(...ids.map((id) => adminDb.collection("events").doc(id)));
  const mine = new Set(snaps.filter((s) => s.exists && s.data()?.orgId === orgId).map((s) => s.id));
  return list.filter((f) => f.engagementId && mine.has(f.engagementId));
}
