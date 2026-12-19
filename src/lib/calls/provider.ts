import type { MeetingSession } from "./video-usage";
import type { CallProviderId } from "@/types/call";

/* ------------------------------------------------------------------ */
/*  Call provider seam                                                 */
/*                                                                     */
/*  Daily today, LiveKit when the participant-minute bill makes         */
/*  self-hosting worth the operational weight. The bet this file makes */
/*  is that the swap should be ONE new file, so nothing outside        */
/*  `lib/calls` may import a provider SDK or know a provider's name.   */
/*                                                                     */
/*  The interface is deliberately two methods wide. Everything that    */
/*  differs between providers — how a room is addressed, what a token  */
/*  is signed with, which properties a room takes — stays behind them; */
/*  everything that decides WHO may join stays in front, in the server */
/*  actions, where it is the same logic whatever is carrying the       */
/*  media.                                                             */
/* ------------------------------------------------------------------ */

export interface CreateRoomOptions {
  /** Our own room id. The provider is told what to call it, not asked. */
  name: string;
  /** The room stops working here. Already clamped by `ceiling.ts`. */
  expiresAt: Date;
  maxParticipants: number;
  /**
   * Whether the provider's own in-room chat is on. Off for rooms only
   * members can enter (direct and group calls): their chat is drawn by
   * OrbitOS and saved to Messages, so it outlives the call. On for
   * scheduled rooms, where guests and walk-ins have no OrbitOS account
   * and the provider's chat is the only one they can use.
   *
   * Defaults to on. Reconciled on every get-or-create, so a room made
   * before this existed is switched over the next time someone joins.
   */
  providerChat?: boolean;
  /**
   * Whether the room has a lobby. On for scheduled rooms, which anyone
   * holding the link can reach; a pass with `mustKnock` then waits there
   * until somebody in the room admits it. Members and invited guests are
   * never asked to knock.
   */
  lobby?: boolean;
}

export interface CreatedRoom {
  roomName: string;
  /**
   * The provider's join target.
   *
   * Required, though the two providers mean different things by it — a
   * room URL for Daily, a signalling endpoint for LiveKit. Callers pass
   * it through to the client inside a `CallGrant` and never parse it,
   * which is what lets one field cover both.
   */
  roomUrl: string;
  /**
   * When the provider will close the room, as it actually holds it.
   *
   * Not the `expiresAt` that was asked for: the room is get-or-create,
   * so everyone after the first joiner finds the deadline the first one
   * set. Null when the provider does not say.
   */
  expiresAt: Date | null;
}

export interface MintTokenOptions {
  room: string;
  /** Stable subject id: a uid, a guest id, or a per-session walk-in id. */
  identity: string;
  displayName: string;
  /**
   * False puts someone in the room without a microphone or camera.
   * Unused today — every join path publishes — but it is the difference
   * between a meeting and a broadcast, and providers express it at token
   * mint time, so the seam has to carry it.
   */
  canPublish: boolean;
  /** Already clamped by `ceiling.ts`. */
  ttlSeconds: number;
  /**
   * Room-management rights: ejecting, muting others, ending the call for
   * everyone. Members get it, guests and walk-ins never do.
   */
  isOwner?: boolean;
  /** Go straight into the room, past the provider's camera-check screen. */
  skipPrejoin?: boolean;
  /** Wait in the room's lobby to be admitted. See `CreateRoomOptions.lobby`. */
  mustKnock?: boolean;
  /**
   * End this person's session this many seconds after they join: set only
   * when the workspace has fewer video minutes left than the call lasts
   * (lib/calls/video-usage). It overrides the room's own end for this pass.
   */
  ejectAfterSeconds?: number;
}

export interface CallProvider {
  readonly id: CallProviderId;

  /**
   * Get-or-create, not create.
   *
   * Rooms are materialized on first join rather than when an engagement
   * is scheduled — fifty calls nobody attends should cost nothing — so
   * every joiner races to create the same room and all of them must
   * succeed. An implementation that throws on "already exists" has the
   * contract wrong.
   */
  createRoom(options: CreateRoomOptions): Promise<CreatedRoom>;

  mintAccessToken(options: MintTokenOptions): Promise<string>;

  /**
   * Cloud recording, started and stopped from the server so the minutes
   * can be counted against the plan — see `actions/recordings`. The
   * provider stops by itself at `maxSeconds` whatever happens to us.
   */
  startRecording(room: string, options: { maxSeconds: number }): Promise<void>;
  stopRecording(room: string): Promise<void>;
  /** Recordings the provider holds for a room, newest first. */
  listRecordings(room: string): Promise<ProviderRecording[]>;
  /** A short-lived download address for one recording. */
  recordingLink(recordingId: string): Promise<{ url: string; expiresAt: number }>;
  /**
   * Call sessions that started at or after `sinceUnix` (seconds), or are
   * still running, with each participant's time: what the provider bills,
   * and what the video meter counts against each workspace's month.
   */
  listMeetings(sinceUnix: number): Promise<MeetingSession[]>;
}

export interface ProviderRecording {
  id: string;
  /** Unix millis. */
  startedAt: number;
  /** Seconds, once finished; null while it is still running. */
  durationSeconds: number | null;
  finished: boolean;
}

/**
 * Guards the module boundary that actually matters.
 *
 * A provider holds the API key. If one is ever constructed in a browser
 * bundle the key is in the bundle, so this fails loudly at the seam
 * rather than leaving the mistake to be found in a network tab.
 */
export function assertServerOnly(who: string): void {
  if (typeof window !== "undefined") {
    throw new Error(
      `${who} is server-only — it holds the provider API key. Reach it through a server action.`
    );
  }
}

/**
 * Resolves the configured provider.
 *
 * Defaults to Daily when `CALL_PROVIDER` is unset: it is the only
 * implementation that exists, and a missing env var should not be the
 * difference between calling working and not. An unrecognised value is a
 * different matter — that is a typo in a deploy, and silently falling
 * back would route calls through a provider nobody chose.
 */
export async function getCallProvider(): Promise<CallProvider> {
  const configured = (process.env.CALL_PROVIDER || "daily").trim().toLowerCase();

  if (configured === "daily") {
    const { dailyProvider } = await import("./daily-provider");
    return dailyProvider;
  }

  throw new Error(
    `Unknown CALL_PROVIDER "${configured}". Supported: daily.`
  );
}
