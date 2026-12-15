"use server";

import { requireDeskCaller } from "@/lib/desk/access";
import { eventFigures, goalFigures, isDeskDate, prospectFigures, type DeskDashboardStats } from "@/lib/desk/stats";
import { readDeskCollections } from "@/lib/desk/store";

/* ------------------------------------------------------------------ */
/*  Sales desk figures for the dashboard                               */
/*                                                                     */
/*  Goals, events and prospects, as the desk itself counts them. Only  */
/*  members of the desk's workspace get an answer; for everyone else   */
/*  it says there is nothing to show, and the dashboard shows nothing. */
/*                                                                     */
/*  `today` is the viewer's own calendar day (YYYY-MM-DD), because     */
/*  "due today" and "this month" mean the viewer's day, not the        */
/*  server's, which runs on UTC.                                       */
/* ------------------------------------------------------------------ */

type Result = { success: true; stats: DeskDashboardStats } | { success: false; error: string };

export async function getDeskDashboardStatsAction(today: string): Promise<Result> {
  const caller = await requireDeskCaller();
  if (!caller.ok) return { success: false, error: caller.error };

  const day = isDeskDate(today) ? today : new Date().toISOString().slice(0, 10);
  try {
    const { leads, proposals, goals, events } = await readDeskCollections(caller.orgId, [
      "leads",
      "proposals",
      "goals",
      "events",
    ]);
    return {
      success: true,
      stats: {
        goals: goalFigures(goals, day),
        events: eventFigures(events, leads, day),
        prospects: prospectFigures(leads, proposals, day),
      },
    };
  } catch (err) {
    console.error("[Desk] Could not work out the dashboard figures:", err);
    const reason = err instanceof Error ? err.message : String(err);
    return { success: false, error: `the database read failed (${reason.slice(0, 200)})` };
  }
}
