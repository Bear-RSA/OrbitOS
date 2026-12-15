/* ------------------------------------------------------------------ */
/*  Typing                                                             */
/*                                                                     */
/*  "Sarah is typing…" from one small document per person, written at  */
/*  most once every few seconds while they type, under                 */
/*  `conversations/{id}/typing/{uid}`.                                 */
/*                                                                     */
/*  A subcollection rather than a map on the conversation, and that is */
/*  the cost decision. Every rail in the workspace is listening to the */
/*  conversation documents; a keystroke written there would wake all  */
/*  of them. Only an open thread listens here.                         */
/*                                                                     */
/*  Freshness is judged by when an update ARRIVED on this device, not  */
/*  by the server time inside it. Comparing a server timestamp against */
/*  a laptop clock that is a minute out would show somebody typing     */
/*  forever, or never.                                                 */
/* ------------------------------------------------------------------ */

/** How often a typist re-announces themselves while still typing. */
export const TYPING_PULSE_MS = 4_000;

/**
 * How long a pulse is believed. Comfortably over one pulse, so a typist
 * does not flicker between pulses, and short enough that somebody who
 * stopped mid-word stops showing within a few seconds.
 */
export const TYPING_FRESH_MS = 7_000;

/** Whether enough time has passed since the last announcement to send another. */
export function shouldPulse(lastPulseMs: number | null, nowMs: number): boolean {
  return lastPulseMs === null || nowMs - lastPulseMs >= TYPING_PULSE_MS;
}

/**
 * Who is typing right now, from uid → the local time their latest pulse
 * arrived. Never the viewer — your own typing is not news to you.
 */
export function activeTypists(
  seenAt: Readonly<Record<string, number>>,
  viewerUid: string,
  nowMs: number
): string[] {
  return Object.entries(seenAt)
    .filter(([uid, at]) => uid !== viewerUid && nowMs - at < TYPING_FRESH_MS)
    .sort((a, b) => a[1] - b[1])
    .map(([uid]) => uid);
}

/** "Sarah is typing…", "Sarah and Marcus are typing…", "Several people are typing…". */
export function typingLine(names: readonly string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return `${names[0]} is typing…`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`;
  return "Several people are typing…";
}

/**
 * Folds one snapshot into the arrival record: a typist whose pulse
 * changed is stamped with the local time it was seen; one whose pulse
 * is unchanged keeps the time it first arrived, so a re-delivered
 * snapshot cannot make a stale typist look fresh. Typists who have
 * left the snapshot are dropped.
 */
export function foldPulses(
  previous: Readonly<Record<string, { pulse: number; seen: number }>>,
  pulses: Readonly<Record<string, number>>,
  nowMs: number
): Record<string, { pulse: number; seen: number }> {
  const next: Record<string, { pulse: number; seen: number }> = {};
  for (const [uid, pulse] of Object.entries(pulses)) {
    const before = previous[uid];
    next[uid] = before && before.pulse === pulse ? before : { pulse, seen: nowMs };
  }
  return next;
}
