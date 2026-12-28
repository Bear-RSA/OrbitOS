import { isDeskOrg } from "./access-client";
import type { DeskDoc, DeskOp } from "./ops";
import { pipelineFromSettings, pipeTools, type StageRole } from "./pipeline";
import { readDeskCollections } from "./store";
import { toDateKeyInZone } from "@/lib/utils/dates";
import { WORKSPACE_TIMEZONE } from "@/lib/utils/sast";

/* ------------------------------------------------------------------ */
/*  Moving a lead along the pipeline from the server                   */
/*                                                                     */
/*  What the desk page's stagePatch does when someone logs an outcome, */
/*  for events that happen off the page (a WhatsApp template sent, a   */
/*  reply arriving): the lead moves to the stage that plays the role   */
/*  in the workspace's own pipeline, only forward, never out of        */
/*  parked or lost, and its history says why.                          */
/* ------------------------------------------------------------------ */

/** The fields a move to `role` sets on `lead`, or null when it has already got there (or the pipeline has no such stage). */
export function moveFields(lead: DeskDoc, role: StageRole, stageFor: (r: StageRole) => string | null, before: (s: unknown, r: StageRole) => boolean, today: string): Record<string, unknown> | null {
  const stage = stageFor(role);
  if (!stage || !before(lead.stage, role)) return null;
  const set: Record<string, unknown> = { stage, lastTouch: today };
  if (!lead.contactedAt) set.contactedAt = today;
  if (role === "replied" && (!lead.resp || lead.resp === "No response yet")) {
    set.resp = "Responded";
    set.respAt = today;
  }
  return set;
}

/**
 * The operation that moves `lead` to `role` with a history line, or the history line alone when
 * `alwaysLog` and the lead has already got there. Empty when there is nothing to do.
 */
export async function leadMoveOps(orgId: string, lead: DeskDoc & { id: string }, role: StageRole, text: string, alwaysLog = false): Promise<DeskOp[]> {
  const { settings } = await readDeskCollections(orgId, ["settings"]);
  const T = pipeTools(pipelineFromSettings(settings, isDeskOrg(orgId)));
  const today = toDateKeyInZone(new Date(), WORKSPACE_TIMEZONE);
  const set = lead.kind === "tender" ? null : moveFields(lead, role, T.stageFor, T.before, today);
  if (!set && !alwaysLog) return [];
  return [{ col: "leads", id: lead.id, ...(set ? { set } : {}), push: { field: "log", item: { text: set ? `${text}: moved to ${set.stage}` : text } } }];
}
