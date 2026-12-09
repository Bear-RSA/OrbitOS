import { periodKeyFor } from "@/types/transcript";

/* ------------------------------------------------------------------ */
/*  Recording ceilings                                                 */
/*                                                                     */
/*  Cloud recording is billed by Daily per recorded minute, so the     */
/*  minutes are counted here and refused past the plan — and past a    */
/*  hard ceiling that ships live whatever `BILLING_GUARDRAILS_ENABLED` */
/*  says, because a bill nobody capped is the failure to prevent.      */
/*                                                                     */
/*  Minutes are RESERVED when a recording starts, for the longest it   */
/*  may run, and the unused part handed back when it stops. A tab      */
/*  that dies mid-recording never says stop; the reservation is what   */
/*  keeps that from being free minutes. Daily stops the recording at   */
/*  the same limit by itself, so the two agree.                        */
/* ------------------------------------------------------------------ */

/** Recorded minutes one workspace may use in a month, whatever its plan says (~$27). */
export const HARD_MAX_RECORDING_MINUTES_PER_MONTH = 2_000;

/** The longest one recording may run before Daily stops it. */
export const MAX_RECORDING_MINUTES = 120;

/** Below this, a recording is not worth starting. */
export const MIN_RECORDING_MINUTES = 5;

export interface RecordingUsage {
  periodKey: string;
  minutes: number;
}

export function recordingAllowance(tierMax: number): number {
  if (!Number.isFinite(tierMax) || tierMax < 0) return HARD_MAX_RECORDING_MINUTES_PER_MONTH;
  return Math.min(Math.floor(tierMax), HARD_MAX_RECORDING_MINUTES_PER_MONTH);
}

export function readRecordingUsage(orgData: unknown, at: Date = new Date()): RecordingUsage {
  const period = periodKeyFor(at);
  const usage = (orgData as { recordingUsage?: Partial<RecordingUsage> } | undefined)?.recordingUsage;
  if (!usage || usage.periodKey !== period) return { periodKey: period, minutes: 0 };
  const minutes = Number(usage.minutes);
  return { periodKey: period, minutes: Number.isFinite(minutes) && minutes > 0 ? Math.floor(minutes) : 0 };
}

/** How long a new recording may run, or why it may not start. */
export function planRecording(params: {
  used: number;
  max: number;
}): { allowed: true; minutes: number } | { allowed: false; error: string } {
  const { used, max } = params;
  if (max <= 0) return { allowed: false, error: "Recording calls needs a paid plan." };
  const left = max - used;
  if (left < MIN_RECORDING_MINUTES) {
    return {
      allowed: false,
      error: `This workspace has used its ${max} recording minutes this month. The allowance resets next month, or move up a plan.`,
    };
  }
  return { allowed: true, minutes: Math.min(left, MAX_RECORDING_MINUTES) };
}

/** Minutes a stopped recording actually used, rounded up, never past what was reserved. */
export function settleRecording(params: { startedAtMs: number; stoppedAtMs: number; reserved: number }): number {
  const ran = Math.ceil(Math.max(0, params.stoppedAtMs - params.startedAtMs) / 60_000);
  return Math.min(Math.max(ran, 1), params.reserved);
}
