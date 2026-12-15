/* ------------------------------------------------------------------ */
/*  User Preferences                                                   */
/*                                                                     */
/*  Stored at `users/{uid}.preferences`. Every field is optional in    */
/*  Firestore — accounts created before this existed simply fall back  */
/*  to `DEFAULT_PREFERENCES` via `resolvePreferences`.                 */
/* ------------------------------------------------------------------ */

/**
 * `auto` hands presence back to the status engine in
 * `syncOperationalStatusAction`, which derives it from workload and
 * heartbeat. Anything else is a manual override the engine leaves alone.
 */
export type PresenceMode =
  | "auto"
  | "available"
  | "focused"
  | "busy"
  | "dnd"
  | "away"
  | "offline";

/** `system` follows the OS via `prefers-color-scheme`. */
export type ThemeMode = "system" | "light" | "dark";

/** Mirrored into localStorage so the boot script can apply it before paint. */
export const THEME_STORAGE_KEY = "orbitos.theme";

export interface UserPreferences {
  /** Colour scheme. Applied to `<html data-theme>`. */
  theme: ThemeMode;
  /** Suppresses animation and scroll-reveal motion app-wide. */
  reducedMotion: boolean;
  /**
   * Lets the planet show through the sales desk's panels. Off by default:
   * the desk is a working screen, so it starts solid and still.
   */
  deskGlass: boolean;
  /** 24-hour clock in the dashboard chrome; otherwise 12-hour. */
  clock24h: boolean;
  /** Presence shown to teammates in the personnel hub. */
  presence: PresenceMode;
  /** Email reminder the day before a task assigned to you falls due. */
  taskReminders: boolean;
  /** Email when someone RSVPs to an engagement you organize. */
  rsvpNotifications: boolean;
  /**
   * The health report emailed to owners on the 1st of each month. Read
   * only for owners; a member's value is ignored because they are never
   * sent one.
   */
  monthlyReport: boolean;
  /**
   * A short chime when a message arrives from a colleague.
   *
   * On by default, because a message you are not told about is a message
   * that did not arrive — the unread dot only exists on screens you have
   * to already be looking at. Off is one toggle away for anyone who
   * works with the sound up.
   */
  messageSounds: boolean;
  /**
   * A repeating ring while a colleague is calling you, and a ringback
   * tone while you wait for them to pick up.
   *
   * Its own switch rather than a second use of `messageSounds`: a ring
   * is louder and lasts forty-five seconds, so somebody may well want it
   * when they have turned chimes off — and somebody working next to a
   * sleeping baby wants the opposite. On by default, because a silent
   * phone is not a phone.
   */
  callSounds: boolean;
  /**
   * A desktop notification when a colleague calls and OrbitOS is not
   * the window you are looking at — and, while you are in a call,
   * when somebody joins or leaves the room or writes in its chat.
   *
   * Separate from `callSounds` because they fail in different
   * directions. A ring is useless in a muted tab and a notification is
   * useless when you are already staring at the screen, so somebody
   * who works with the sound off wants exactly this one and somebody in
   * an open-plan studio wants exactly the other.
   *
   * On by default, but it grants nothing on its own: the browser's own
   * permission still has to be given, and it can only be asked for
   * from a real click. See `lib/notifications/desktop`.
   */
  desktopNotifications: boolean;
  /**
   * Page tours this person has finished or skipped, by tour id. A tour
   * starts by itself only on a page whose id is missing here; the help
   * button in the header replays it at any time.
   */
  toursSeen: string[];
  /** Guides on the Learn page this person has marked as read, by slug. */
  guidesRead: string[];
}

/* ------------------------------------------------------------------ */
/*  Not stored here: ringing a closed browser                          */
/*                                                                     */
/*  Web push is deliberately NOT a preference, and the reason is that  */
/*  a preference would be a lie. Every field above is one answer per   */
/*  account; push is one answer per DEVICE — a laptop can be           */
/*  registered while a phone is not, and no single boolean on the user */
/*  document can say that truthfully.                                  */
/*                                                                     */
/*  So the registration itself is the setting. A row in `pushTokens`   */
/*  means this device rings; no row means it does not, and the toggle  */
/*  in Settings reads the browser rather than the profile. See         */
/*  `lib/notifications/push`.                                          */
/* ------------------------------------------------------------------ */

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: "dark",
  reducedMotion: false,
  deskGlass: false,
  clock24h: true,
  presence: "auto",
  taskReminders: true,
  rsvpNotifications: true,
  monthlyReport: true,
  messageSounds: true,
  callSounds: true,
  desktopNotifications: true,
  toursSeen: [],
  guidesRead: [],
};

/** Fills in every missing key so callers never branch on `undefined`. */
export function resolvePreferences(
  stored: Partial<UserPreferences> | null | undefined
): UserPreferences {
  return { ...DEFAULT_PREFERENCES, ...(stored ?? {}) };
}

/** Narrows an untrusted string (localStorage, a URL) to a ThemeMode. */
export function isThemeMode(value: unknown): value is ThemeMode {
  return value === "system" || value === "light" || value === "dark";
}
