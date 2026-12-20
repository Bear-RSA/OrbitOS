import { TIER_DEFINITIONS, type OrgSubscription } from "@/types/subscription";

/* ------------------------------------------------------------------ */
/*  Where a workspace's free trial stands                               */
/*                                                                     */
/*  A trial ends quietly by design (tierInForce counts it as Free from */
/*  the moment it runs out), so the owner is told before and after:    */
/*  a dashboard banner from 5 days before the end until 30 days after, */
/*  and an email 3 days before and on the day it ends. Pure, so the    */
/*  banner, the cron and the tests agree.                              */
/* ------------------------------------------------------------------ */

const DAY = 86_400_000;
/** The banner shows from this many days before the end. */
export const TRIAL_WARN_DAYS = 5;
/** And for this many days after, while they are on Free. */
export const TRIAL_ENDED_DAYS = 30;

export type TrialPhase = "none" | "active" | "ending" | "ended";

export interface TrialState {
  phase: TrialPhase;
  /** The trial's plan name, e.g. "Growth". */
  planName: string;
  /** When it ends or ended, ms. 0 when there is no trial. */
  endsAt: number;
  /** Whole days left, rounded up; 0 once it has ended. */
  daysLeft: number;
}

export function trialState(sub: Partial<OrgSubscription> | null | undefined, now = Date.now()): TrialState {
  const endsAt = Number(sub?.trialEndsAt);
  if (sub?.status !== "trialing" || !Number.isFinite(endsAt) || endsAt <= 0) return { phase: "none", planName: "", endsAt: 0, daysLeft: 0 };
  const planName = (sub.tier && TIER_DEFINITIONS[sub.tier]?.name) || "Growth";
  if (endsAt <= now) {
    return { phase: now - endsAt <= TRIAL_ENDED_DAYS * DAY ? "ended" : "none", planName, endsAt, daysLeft: 0 };
  }
  const daysLeft = Math.ceil((endsAt - now) / DAY);
  return { phase: daysLeft <= TRIAL_WARN_DAYS ? "ending" : "active", planName, endsAt, daysLeft };
}

export type TrialNotice = "soon" | "ended";

/**
 * The reminder email due today, if any, given the ones already sent.
 * "soon" goes once in the last 3 days; "ended" once in the 3 days after.
 * A daily run that misses a day still sends each one exactly once.
 */
export function trialNoticeDue(
  sub: Partial<OrgSubscription> | null | undefined,
  sent: Partial<Record<TrialNotice, unknown>> | null | undefined,
  now = Date.now()
): TrialNotice | null {
  const t = trialState(sub, now);
  if (t.phase === "ended" && now - t.endsAt <= 3 * DAY && !sent?.ended) return "ended";
  if (t.phase === "ending" && t.daysLeft <= 3 && !sent?.soon && !sent?.ended) return "soon";
  return null;
}

/** What Free allows, in words, for the banner and the email. */
export function freeLimitsLine(): string {
  const l = TIER_DEFINITIONS.exploration.limits;
  return `${l.maxMembers} members, ${l.maxProjects} projects, and no accounting, payroll or WhatsApp`;
}
