import { NextRequest, NextResponse } from "next/server";

import { runVideoMeter } from "@/lib/calls/video-meter";

/* ------------------------------------------------------------------ */
/*  The video meter, once a day                                        */
/*                                                                     */
/*  Each call join already brings the count up to date (lib/calls/     */
/*  grant, at most every 5 minutes); this daily run catches calls that */
/*  ended with nobody joining another one after. Scheduled in          */
/*  vercel.json. Guarded by `Authorization: Bearer $CRON_SECRET`,      */
/*  which Vercel's scheduler sends.                                    */
/* ------------------------------------------------------------------ */

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json({ ok: true, ...(await runVideoMeter()) });
  } catch (err) {
    console.error("[VideoMeter] Daily run failed:", err);
    return NextResponse.json({ error: "Could not count video minutes" }, { status: 500 });
  }
}

// Vercel cron issues a GET.
export async function GET(req: NextRequest) {
  return POST(req);
}
