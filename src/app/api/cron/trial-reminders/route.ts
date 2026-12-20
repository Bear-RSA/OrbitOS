import { NextRequest, NextResponse } from "next/server";

import { adminDb } from "@/lib/firebase/admin";
import { freeLimitsLine, trialNoticeDue, trialState } from "@/lib/billing/trial";
import { isDeskOrg } from "@/lib/desk/access-client";
import { sendTrialEmail } from "@/lib/email/sendTrialEmail";
import { getAppUrl } from "@/lib/utils/getAppUrl";

/* ------------------------------------------------------------------ */
/*  Trial reminders, once a day                                        */
/*                                                                     */
/*  Emails each workspace owner 3 days before their trial ends and on  */
/*  the day it ends (lib/billing/trial). What was sent is kept on the  */
/*  org as `trialNotices`, so each goes once. Scheduled in vercel.json; */
/*  guarded by `Authorization: Bearer $CRON_SECRET`, which Vercel's    */
/*  scheduler sends.                                                   */
/* ------------------------------------------------------------------ */

export const maxDuration = 60;

const endDateLabel = (ms: number) =>
  new Date(ms).toLocaleDateString("en-ZA", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Johannesburg" });

export async function POST(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const now = Date.now();
  const base = getAppUrl().replace(/\/+$/, "");
  let sent = 0;
  let failed = 0;
  try {
    const snap = await adminDb.collection("organizations").where("subscription.status", "==", "trialing").get();
    for (const org of snap.docs) {
      if (isDeskOrg(org.id)) continue;
      const data = org.data();
      const notice = trialNoticeDue(data.subscription, data.trialNotices, now);
      if (!notice) continue;
      const owner = data.ownerId ? (await adminDb.collection("users").doc(String(data.ownerId)).get()).data() : null;
      const to = typeof owner?.email === "string" ? owner.email : "";
      if (!to) continue;
      const t = trialState(data.subscription, now);
      const result = await sendTrialEmail({
        to,
        name: String(owner?.name || ""),
        workspaceName: String(data.name || "your workspace"),
        planName: t.planName,
        notice,
        endDate: endDateLabel(t.endsAt),
        freeLimits: freeLimitsLine(),
        billingUrl: `${base}/admin`,
        pricingUrl: `${base}/pricing`,
      });
      if (result.success) {
        sent++;
        await org.ref.set({ trialNotices: { [notice]: new Date() } }, { merge: true });
      } else {
        failed++;
        console.error(`[TrialReminders] Could not email the owner of ${org.id}:`, result.error);
      }
    }
    return NextResponse.json({ ok: true, checked: snap.size, sent, failed });
  } catch (err) {
    console.error("[TrialReminders] Run failed:", err);
    return NextResponse.json({ error: "Could not send trial reminders" }, { status: 500 });
  }
}

// Vercel cron issues a GET.
export async function GET(req: NextRequest) {
  return POST(req);
}
