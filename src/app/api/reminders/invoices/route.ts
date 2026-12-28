import { NextRequest, NextResponse } from "next/server";

import { readReminders, sendReminders } from "@/lib/desk/reminders-send";
import { cleanReminderPolicy } from "@/lib/desk/reminders";
import { readDeskItem } from "@/lib/desk/store";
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

/** Workspaces handled at once, and when to stop starting new ones so the run ends inside maxDuration. */
const AT_ONCE = 6;
const STOP_STARTING_MS = 48_000;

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
  const started = Date.now();
  const notReached: string[] = [];
  const runOne = async (orgId: string) => {
    try {
      // The setting first (one read): most workspaces have no automatic sending, and need no invoices read.
      const quick = cleanReminderPolicy(await readDeskItem(orgId, "settings", "reminders"));
      if (!quick.on || !quick.auto || !quick.from) return;
      const book = await readReminders(orgId);
      const { policy } = book;
      if (!policy.on || !policy.auto || !policy.from) return;
      if (!planAllows(await resolveOrgPlan(orgId), "reminders")) {
        results.push({ orgId, skipped: "Not on this workspace's plan" });
        return;
      }
      if (dryRun) {
        results.push({ orgId, dryRun: true, from: policy.from.email, due: book.due.map((d) => ({ number: d.number, step: d.step, to: d.to })) });
        return;
      }
      const run = await sendReminders({ orgId, sender: { uid: policy.from.uid, name: policy.from.name }, auto: true });
      console.log(`[Reminders] ${orgId} ${book.today}: ${run.sent.length} sent, ${run.failed.length} failed`);
      results.push({ orgId, today: book.today, ...run });
    } catch (err) {
      console.error("[Reminders] Morning run failed for", orgId, err);
      results.push({ orgId, error: (err as Error)?.message || "Internal error" });
    }
  };
  // A few workspaces at a time, so one slow mailbox doesn't hold up the rest; none is started too late to finish.
  let next = 0;
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      while (next < orgIds.length) {
        const orgId = orgIds[next++];
        if (Date.now() - started > STOP_STARTING_MS) {
          notReached.push(orgId);
          continue;
        }
        await runOne(orgId);
      }
    })
  );
  if (notReached.length) console.error(`[Reminders] Ran out of time: ${notReached.length} workspaces not reached today`, notReached);
  return NextResponse.json({ workspaces: orgIds.length, runs: results, notReached });
}

// Vercel cron issues a GET.
export async function GET(req: NextRequest) {
  return POST(req);
}
