import { NextRequest, NextResponse } from "next/server";

import { readReminders, sendReminders } from "@/lib/desk/reminders-send";
import { adminDb } from "@/lib/firebase/admin";
import { planAllows, resolveOrgPlan } from "@/lib/auth/permissions";

/* ------------------------------------------------------------------ */
/*  Payment reminders, every morning                                   */
/*                                                                     */
/*  Scheduled in vercel.json at 07:00 UTC, 09:00 SAST. Sends what is   */
/*  due today for every workspace whose plan has reminders, but only   */
/*  where an admin turned automatic sending on: it goes from that      */
/*  admin's mailbox. Otherwise reminders wait in Accounting for        */
/*  someone to send them. One workspace failing never stops the rest.  */
/*                                                                     */
/*  Guarded by `Authorization: Bearer $CRON_SECRET`, which Vercel's    */
/*  scheduler sends. ?dryRun=1 says what would go without sending.     */
/* ------------------------------------------------------------------ */

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";
  let orgIds: string[];
  try {
    // Ids only: one small read per workspace, then each workspace's reminder settings.
    orgIds = (await adminDb.collection("organizations").select().get()).docs.map((d) => d.id);
  } catch (err) {
    console.error("[Reminders] Could not list the workspaces:", err);
    return NextResponse.json({ error: "Could not list the workspaces" }, { status: 500 });
  }

  const results: Record<string, unknown>[] = [];
  for (const orgId of orgIds) {
    try {
      const book = await readReminders(orgId);
      const { policy } = book;
      if (!policy.on || !policy.auto || !policy.from) continue;
      if (!planAllows(await resolveOrgPlan(orgId), "reminders")) {
        results.push({ orgId, skipped: "Not on this workspace's plan" });
        continue;
      }
      if (dryRun) {
        results.push({ orgId, dryRun: true, from: policy.from.email, due: book.due.map((d) => ({ number: d.number, step: d.step, to: d.to })) });
        continue;
      }
      const run = await sendReminders({ orgId, sender: { uid: policy.from.uid, name: policy.from.name }, auto: true });
      console.log(`[Reminders] ${orgId} ${book.today}: ${run.sent.length} sent, ${run.failed.length} failed`);
      results.push({ orgId, today: book.today, ...run });
    } catch (err) {
      console.error("[Reminders] Morning run failed for", orgId, err);
      results.push({ orgId, error: (err as Error)?.message || "Internal error" });
    }
  }
  return NextResponse.json({ workspaces: orgIds.length, runs: results });
}

// Vercel cron issues a GET.
export async function GET(req: NextRequest) {
  return POST(req);
}
