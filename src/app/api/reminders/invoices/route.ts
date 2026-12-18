import { NextRequest, NextResponse } from "next/server";

import { readReminders, sendReminders } from "@/lib/desk/reminders-send";

/* ------------------------------------------------------------------ */
/*  Payment reminders, every morning                                   */
/*                                                                     */
/*  Scheduled in vercel.json at 07:00 UTC, 09:00 SAST. Sends what is   */
/*  due today for the desk's workspace, but only when an admin has     */
/*  turned automatic sending on: it goes from that admin's mailbox.    */
/*  Otherwise reminders wait in Accounting for someone to send them.   */
/*                                                                     */
/*  Guarded by `Authorization: Bearer $CRON_SECRET`, which Vercel's    */
/*  scheduler sends. ?dryRun=1 says what would go without sending.     */
/* ------------------------------------------------------------------ */

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const orgId = process.env.NEXT_PUBLIC_SALES_DESK_ORG_ID;
  if (!orgId) return NextResponse.json({ skipped: "No sales desk workspace is set" });

  try {
    const book = await readReminders(orgId);
    const { policy } = book;
    if (!policy.on || !policy.auto || !policy.from) {
      return NextResponse.json({ skipped: "Automatic reminders are off", due: book.due.length });
    }
    if (req.nextUrl.searchParams.get("dryRun") === "1") {
      return NextResponse.json({ dryRun: true, from: policy.from.email, due: book.due.map((d) => ({ number: d.number, step: d.step, to: d.to })) });
    }
    const run = await sendReminders({ orgId, sender: { uid: policy.from.uid, name: policy.from.name }, auto: true });
    console.log(`[Reminders] ${book.today}: ${run.sent.length} sent, ${run.failed.length} failed`);
    return NextResponse.json({ today: book.today, ...run });
  } catch (err) {
    console.error("[Reminders] Morning run failed:", err);
    return NextResponse.json({ error: (err as Error)?.message || "Internal error" }, { status: 500 });
  }
}

// Vercel cron issues a GET.
export async function GET(req: NextRequest) {
  return POST(req);
}
