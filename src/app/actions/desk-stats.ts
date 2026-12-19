"use server";

import { isDeskOrg, requireDeskCaller } from "@/lib/desk/access";
import { pipelineFromSettings } from "@/lib/desk/pipeline";
import { readDeskWho } from "@/lib/desk/people";
import { canSeeLead, canSeeProposal, isDeskAdmin } from "@/lib/desk/roles";
import { eventFigures, goalFigures, isDeskDate, prospectFigures, type DeskDashboardStats } from "@/lib/desk/stats";
import { readDeskCollections } from "@/lib/desk/store";

/* ------------------------------------------------------------------ */
/*  Sales desk figures for the dashboard                               */
/*                                                                     */
/*  Goals, events and prospects, as the desk itself counts them. Only  */
/*  members of the desk's workspace get an answer; for everyone else   */
/*  it says there is nothing to show, and the dashboard shows nothing. */
/*                                                                     */
/*  An employee's figures count only the leads and proposals they see  */
/*  on the desk, and leave the money goals out.                        */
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
    const [all, who] = await Promise.all([
      readDeskCollections(caller.orgId, ["leads", "proposals", "goals", "events", "settings"]),
      readDeskWho(caller.orgId, caller.uid),
    ]);
    const leads = all.leads.filter((l) => canSeeLead(l, who));
    const seen = new Set(leads.map((l) => l.id));
    const proposals = all.proposals.filter((p) => canSeeProposal(p, who, (id) => seen.has(id)));
    return {
      success: true,
      stats: {
        goals: isDeskAdmin(who) ? goalFigures(all.goals, day) : null,
        events: eventFigures(all.events, leads, day),
        prospects: prospectFigures(leads, proposals, day, pipelineFromSettings(all.settings, isDeskOrg(caller.orgId))),
      },
    };
  } catch (err) {
    console.error("[Desk] Could not work out the dashboard figures:", err);
    const reason = err instanceof Error ? err.message : String(err);
    return { success: false, error: `the database read failed (${reason.slice(0, 200)})` };
  }
}
