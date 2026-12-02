/* ------------------------------------------------------------------ */
/*  Presence                                                           */
/*                                                                     */
/*  Whether somebody is actually there, from the heartbeat rather than */
/*  from what they last told us.                                       */
/*                                                                     */
/*  `operationalStatus` is a stored, self-set field. It does not decay: */
/*  a person who marked themselves available on Tuesday and shut the   */
/*  laptop still reads "available" on Friday. `lastActivity` is the    */
/*  one that expires on its own, because `useHeartbeat` only writes it */
/*  while a tab is genuinely open.                                     */
/*                                                                     */
/*  So the heartbeat decides whether the stored status is worth        */
/*  believing at all, and the stored status only colours the answer    */
/*  once the heartbeat has vouched for it.                             */
/* ------------------------------------------------------------------ */

export type Presence =
  | "available"
  | "focused"
  | "busy"
  | "dnd"
  | "away"
  | "in-call"
  | "offline";

/** The statuses a person can pick for themselves, besides "auto". */
export type ChosenStatus = "available" | "focused" | "busy" | "dnd" | "away" | "offline";

export const CHOSEN_STATUSES: readonly ChosenStatus[] = [
  "available",
  "busy",
  "dnd",
  "away",
  "focused",
  "offline",
];

/**
 * How long one "in a call" stamp is believed. An open call re-stamps
 * every couple of minutes (`PresenceHeartbeat`), so this only runs out
 * when the call ended without its goodbye — a crashed tab, a dropped
 * laptop — and then it runs out quickly.
 */
export const IN_CALL_STALE_AFTER_MS = 10 * 60_000;

/**
 * How long a heartbeat is trusted after it lands.
 *
 * `useHeartbeat` pulses every 3 minutes, so one missed pulse — a
 * suspended tab, a dropped request, a slow write — does not put someone
 * offline, and two do. Tightening this below the pulse interval would
 * make everybody flicker.
 */
export const PRESENCE_STALE_AFTER_MS = 5 * 60_000;

export interface PresenceFacts {
  /** The self-set field from the user document. */
  operationalStatus?: string | null;
  /** `lastActivity` in millis, or null when the field is absent. */
  lastActivityMs?: number | null;
  /** True when the person picked their status in Settings themselves. */
  manualOverride?: boolean | null;
  /** When they joined the call they are in, in millis, or null when in none. */
  inCallMs?: number | null;
}

/**
 * What to show for this person right now.
 *
 * NO HEARTBEAT MEANS OFFLINE. That is the case worth stating plainly:
 * a member who has never had a pulse written — someone invited but not
 * yet arrived, or an account from before heartbeats existed — has never
 * been observed present, and "we have no evidence of them" must not
 * render as a green dot saying they are here.
 */
export function resolvePresence(
  facts: PresenceFacts,
  now: number = Date.now()
): Presence {
  const beat = facts.lastActivityMs;
  if (!beat) return "offline";
  if (now - beat > PRESENCE_STALE_AFTER_MS) return "offline";

  /* The heartbeat vouches for them being here; the stored status says
     how they want to be treated while they are. A deliberate "offline"
     is honoured — someone heads-down may not want to look reachable.
     Only a deliberate one, though: the status engine used to write
     "offline" itself when a heartbeat went quiet, and that leftover must
     not hide someone who has since come back. */
  const stated = facts.operationalStatus?.toLowerCase();
  if (stated === "offline") return facts.manualOverride ? "offline" : "available";

  /* Do not disturb outranks the call: it is a request about how to be
     treated, and somebody in a call who asked not to be disturbed still
     means it. Every other choice is outranked by the call itself — a
     person who said "available" this morning and is talking to a client
     now is not available. */
  if (stated === "dnd") return "dnd";
  if (facts.inCallMs && now - facts.inCallMs < IN_CALL_STALE_AFTER_MS) return "in-call";
  if (stated === "busy") return "busy";
  if (stated === "away") return "away";
  if (stated === "focused") return "focused";
  return "available";
}

/**
 * Whether this person asked not to be disturbed — read off the stored
 * choice alone, not the heartbeat. Somebody who set Do not disturb and
 * closed the laptop still does not want their phone buzzing.
 */
export function wantsQuiet(member: {
  operationalStatus?: string | null;
  manualOverride?: boolean | null;
}): boolean {
  return member.manualOverride === true && member.operationalStatus?.toLowerCase() === "dnd";
}

/** `resolvePresence` straight from a member document. */
export function presenceOfMember(
  member: {
    operationalStatus?: string | null;
    manualOverride?: boolean | null;
    lastActivity?: { toMillis?: () => number } | null;
    inCallAt?: { toMillis?: () => number } | null;
  },
  now: number = Date.now()
): Presence {
  return resolvePresence(
    {
      operationalStatus: member.operationalStatus,
      manualOverride: member.manualOverride,
      lastActivityMs: member.lastActivity?.toMillis?.() ?? null,
      inCallMs: member.inCallAt?.toMillis?.() ?? null,
    },
    now
  );
}

/** What the dot means, for its tooltip and screen readers. */
export function presenceLabel(presence: Presence): string {
  switch (presence) {
    case "offline":
      return "Offline";
    case "focused":
      return "Online, focused";
    case "busy":
      return "Busy";
    case "dnd":
      return "Do not disturb";
    case "away":
      return "Away";
    case "in-call":
      return "In a call";
    default:
      return "Online";
  }
}

/** The name of a status in a picker, where "Online" would be the wrong word. */
export const CHOSEN_STATUS_LABEL: Record<ChosenStatus, string> = {
  available: "Available",
  busy: "Busy",
  dnd: "Do not disturb",
  away: "Away",
  focused: "Focused",
  offline: "Appear offline",
};

/* ------------------------------------------------------------------ */
/*  Status message                                                     */
/* ------------------------------------------------------------------ */

export const MAX_STATUS_MESSAGE_LENGTH = 140;

/** A line a person wrote about where they are, as stored on their user doc. */
export interface StoredStatusMessage {
  text?: unknown;
  /** Firestore Timestamp, or null for "until I clear it". */
  expiresAt?: { toMillis?: () => number } | null;
  outOfOffice?: unknown;
}

/**
 * The status message to show right now, or null.
 *
 * Expired messages simply stop showing. Nothing has to come back and
 * delete them, which is the same bargain the heartbeat makes: a fact
 * that expires on its own cannot be left stale by a job that did not run.
 */
export function statusMessageOf(
  member: { statusMessage?: StoredStatusMessage | null },
  now: number = Date.now()
): { text: string; outOfOffice: boolean } | null {
  const message = member.statusMessage;
  if (!message || typeof message !== "object") return null;
  const expires = message.expiresAt?.toMillis?.() ?? null;
  if (expires !== null && expires <= now) return null;
  const text = typeof message.text === "string" ? message.text.trim() : "";
  const outOfOffice = message.outOfOffice === true;
  if (!text && !outOfOffice) return null;
  return { text: text.slice(0, MAX_STATUS_MESSAGE_LENGTH), outOfOffice };
}

/**
 * When a "clear after" choice runs out, in millis, or null for never.
 * "Today" and "this week" end at the viewer's local midnight and
 * Sunday midnight, which is what a person means by them.
 */
export function statusExpiry(
  choice: "never" | "1h" | "4h" | "today" | "week",
  now: Date = new Date()
): number | null {
  switch (choice) {
    case "1h":
      return now.getTime() + 60 * 60_000;
    case "4h":
      return now.getTime() + 4 * 60 * 60_000;
    case "today": {
      const end = new Date(now);
      end.setHours(24, 0, 0, 0);
      return end.getTime();
    }
    case "week": {
      const end = new Date(now);
      const daysToMonday = (8 - end.getDay()) % 7 || 7;
      end.setDate(end.getDate() + daysToMonday);
      end.setHours(0, 0, 0, 0);
      return end.getTime();
    }
    default:
      return null;
  }
}

/**
 * The words beside a dot: "Online", or when they were last here.
 *
 * Someone who set themselves Offline gets "Offline" and no time — the
 * point of choosing it is not to be watched.
 */
export function presenceLine(
  member: Parameters<typeof presenceOfMember>[0],
  now: number = Date.now()
): string {
  const presence = presenceOfMember(member, now);
  if (presence !== "offline") return presenceLabel(presence);

  const beat = member.lastActivity?.toMillis?.();
  const chosen = member.manualOverride && member.operationalStatus === "offline";
  if (!beat || chosen) return "Offline";

  const minutes = Math.max(1, Math.round((now - beat) / 60_000));
  if (minutes < 60) return `Last seen ${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Last seen ${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "Last seen yesterday" : `Last seen ${days} days ago`;
}

/** The dot colour, so every surface showing presence shows one colour. */
export function presenceTone(presence: Presence): string {
  switch (presence) {
    case "offline":
      return "bg-ink-faint";
    case "focused":
      return "bg-orbit-amber";
    case "away":
      return "bg-orbit-amber/60";
    case "busy":
    case "dnd":
    case "in-call":
      return "bg-orbit-red";
    default:
      return "bg-orbit-green";
  }
}
