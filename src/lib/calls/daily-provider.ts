import {
  assertServerOnly,
  type CallProvider,
  type CreatedRoom,
  type CreateRoomOptions,
  type MintTokenOptions,
} from "./provider";

/* ------------------------------------------------------------------ */
/*  Daily provider                                                     */
/*                                                                     */
/*  The only file in the codebase that knows Daily exists. Everything  */
/*  here is REST — no SDK on the server — because the two calls we     */
/*  make are a room upsert and a token mint, and a dependency that     */
/*  wraps two POSTs is a dependency to keep current for no gain.       */
/*                                                                     */
/*  DAILY_API_KEY is read inside the functions rather than at module   */
/*  scope. Reading it at import time means a deploy missing the key    */
/*  fails when the module is first pulled in — which, in a Next build, */
/*  can be during collection of an unrelated page.                     */
/* ------------------------------------------------------------------ */

const API = "https://api.daily.co/v1";

/** Daily is normally well under a second; this is a hang, not a wait. */
const REQUEST_TIMEOUT_MS = 10_000;

function apiKey(): string {
  assertServerOnly("daily-provider");

  const key = process.env.DAILY_API_KEY;
  if (!key) {
    throw new Error(
      "DAILY_API_KEY is not set — calling is unavailable on this deployment."
    );
  }
  return key;
}

interface DailyRoom {
  name: string;
  url: string;
  /** Unix seconds. Absent on a room created without an expiry. */
  config?: { exp?: number } & Partial<Record<keyof RoomFeatures, boolean>>;
}

/**
 * The switches on Daily's built-in call screen that OrbitOS turns on.
 *
 * Daily ships these, tested, for free: a raised hand shows on the
 * person's own tile, reactions float over the call, the People panel
 * carries the organizer's mute and remove controls, and knocking is a
 * lobby with Admit and Deny. Building them ourselves meant maintaining
 * a copy of each that could never sit inside Daily's own tiles.
 */
interface RoomFeatures {
  enable_chat: boolean;
  enable_hand_raising: boolean;
  enable_emoji_reactions: boolean;
  enable_people_ui: boolean;
  enable_knocking: boolean;
}

function roomFeatures(options: CreateRoomOptions): RoomFeatures {
  return {
    /* See `CreateRoomOptions.providerChat`. */
    enable_chat: options.providerChat !== false,
    enable_hand_raising: true,
    enable_emoji_reactions: true,
    enable_people_ui: true,
    /* See `CreateRoomOptions.lobby`. */
    enable_knocking: options.lobby === true,
  };
}

/** The switches a room holds that differ from what this join wants. */
function featureDrift(room: DailyRoom, wanted: RoomFeatures): Partial<RoomFeatures> | null {
  const drift: Partial<RoomFeatures> = {};
  for (const key of Object.keys(wanted) as (keyof RoomFeatures)[]) {
    /* An absent key is treated as different: Daily only reports what
       was set, and one update makes every key explicit from then on. */
    if (room.config?.[key] !== wanted[key]) drift[key] = wanted[key];
  }
  return Object.keys(drift).length ? drift : null;
}

function createdRoom(room: DailyRoom): CreatedRoom {
  const exp = room.config?.exp;
  return {
    roomName: room.name,
    roomUrl: room.url,
    expiresAt: typeof exp === "number" ? new Date(exp * 1000) : null,
  };
}

/**
 * One request, with the failure surface flattened.
 *
 * Daily's error bodies carry useful detail and no secrets, so they are
 * logged; what goes back to the caller is deliberately vague, because a
 * join screen saying "room not found" tells someone probing room ids
 * that the rest of their guess was right.
 */
async function request<T>(
  path: string,
  init: { method: "GET" | "POST"; body?: unknown }
): Promise<{ ok: true; data: T } | { ok: false; status: number; detail: string }> {
  let response: Response;

  try {
    response = await fetch(`${API}${path}`, {
      method: init.method,
      headers: {
        Authorization: `Bearer ${apiKey()}`,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err: any) {
    // A timeout or a DNS failure is not a 4xx; give it a status of its own.
    return { ok: false, status: 0, detail: err?.message ?? "network failure" };
  }

  const text = await response.text();

  if (!response.ok) {
    return { ok: false, status: response.status, detail: text.slice(0, 400) };
  }

  try {
    return { ok: true, data: JSON.parse(text) as T };
  } catch {
    return { ok: false, status: response.status, detail: "unparseable response" };
  }
}

/** Daily takes expiry as whole unix seconds. */
const unix = (date: Date) => Math.floor(date.getTime() / 1000);

/**
 * Turns a provider failure into something the person reading it can act
 * on.
 *
 * A rejected credential and a provider outage both used to surface as
 * "unavailable", which is true and useless — one is a deploy to fix in a
 * minute, the other is waiting. The most common cause of the first is an
 * API key pasted WITH its surrounding quotes: dotenv strips those, most
 * dashboards do not, so the same value works locally and 401s in
 * production.
 */
function providerFailure(status: number, action: string): Error {
  if (status === 401 || status === 403) {
    return new Error(
      "Calling is misconfigured on this deployment: the call service rejected our credentials. Check DAILY_API_KEY is set without surrounding quotes."
    );
  }
  if (status === 0) {
    return new Error("Could not reach the call service. Try again.");
  }
  return new Error(`The call service is unavailable (${action} failed).`);
}

export const dailyProvider: CallProvider = {
  id: "daily",

  async createRoom(options: CreateRoomOptions): Promise<CreatedRoom> {
    assertServerOnly("daily-provider.createRoom");

    /* Read before write. Every joiner after the first finds the room
       already there, and asking costs one GET against a create that
       would fail anyway. */
    const features = roomFeatures(options);

    const existing = await request<DailyRoom>(`/rooms/${options.name}`, { method: "GET" });
    if (existing.ok) {
      /* A room made before a switch existed is brought up to date here,
         once, by whoever joins next. Best effort: a room with an old
         setting still works, it just lacks the newer control. */
      const drift = featureDrift(existing.data, features);
      if (drift) {
        const updated = await request<DailyRoom>(`/rooms/${options.name}`, {
          method: "POST",
          body: { properties: drift },
        });
        if (!updated.ok) {
          console.warn(`[DailyProvider] Room switch update failed (${updated.status}): ${updated.detail}`);
        }
      }
      return createdRoom(existing.data);
    }
    if (existing.status !== 404) {
      console.error(
        `[DailyProvider] Room lookup failed (${existing.status}): ${existing.detail}`
      );
      throw providerFailure(existing.status, "room lookup");
    }

    const created = await request<DailyRoom>("/rooms", {
      method: "POST",
      body: {
        name: options.name,
        /* Private: entry requires a meeting token, and every token this
           app mints has already passed an org or invitation check. A
           public room would make the room id alone sufficient to join,
           which is exactly what the id is designed not to be. */
        privacy: "private",
        properties: {
          exp: unix(options.expiresAt),
          /* The cost control that actually bites. Without it an expired
             room keeps billing for whoever is still sitting in it. */
          eject_at_room_exp: true,
          max_participants: options.maxParticipants,
          /* Device pick and mic check before anyone is live. It also
             gives the walk-in path a second look at the name they typed
             before it lands on other people's screens. */
          enable_prejoin_ui: true,
          enable_screenshare: true,
          /* Chat, hand raising, reactions, the People panel and knocking —
             see `roomFeatures`. */
          ...features,
          /* Prebuilt's picture-in-picture button: the call keeps floating
             over other apps when someone leaves the tab. A toggle in the
             room's own controls, so it is never forced on anyone. Not a
             paid-plan property. Only rooms created from here on carry it. */
          enable_pip_ui: true,
        },
      },
    });

    if (created.ok) {
      return createdRoom(created.data);
    }

    /* Two people joining an empty room at once both see a 404 and both
       create. One loses. Losing means the room exists, which is what the
       caller wanted, so re-read rather than fail. */
    if (created.status === 400) {
      const retry = await request<DailyRoom>(`/rooms/${options.name}`, { method: "GET" });
      if (retry.ok) {
        return createdRoom(retry.data);
      }
    }

    console.error(
      `[DailyProvider] Room create failed (${created.status}): ${created.detail}`
    );
    throw providerFailure(created.status, "room create");
  },

  async mintAccessToken(options: MintTokenOptions): Promise<string> {
    assertServerOnly("daily-provider.mintAccessToken");

    const result = await request<{ token: string }>("/meeting-tokens", {
      method: "POST",
      body: {
        properties: {
          room_name: options.room,
          user_name: options.displayName,
          /* Daily caps this at 36 characters. Firebase uids are 28 and
             guest ids 26, so nothing real is truncated — but a provider
             rejecting the whole token mint over a long id would surface
             as "cannot join" with no clue why. */
          user_id: options.identity.slice(0, 36),
          is_owner: options.isOwner === true,
          /* Everyone arrives heard but not seen. The camera is the thing
             people get caught out by — in a kitchen, mid-commute — and
             turning it on is one tap away; turning it off after the room
             has already seen you is too late. Set on the pass so it holds
             on every path into a room, prejoin screen or not. */
          start_video_off: true,
          start_audio_off: false,
          /* Overrides the room's `enable_prejoin_ui` for this pass only. */
          ...(options.skipPrejoin ? { enable_prejoin_ui: false } : {}),
          /* Waits at the door until somebody in the room admits them.
             Needs the room's `enable_knocking`, and the prejoin screen,
             which is where Daily shows the wait. */
          ...(options.mustKnock ? { knocking: true } : {}),
          exp: unix(new Date(Date.now() + options.ttlSeconds * 1000)),
          ...(options.canPublish ? {} : { permissions: { canSend: [] } }),
        },
      },
    });

    if (!result.ok) {
      console.error(
        `[DailyProvider] Token mint failed (${result.status}): ${result.detail}`
      );
      throw providerFailure(result.status, "token mint");
    }

    return result.data.token;
  },
};
