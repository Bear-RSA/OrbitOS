import type { MeetingSession } from "./video-usage";
import {
  assertServerOnly,
  type CallProvider,
  type CreatedRoom,
  type CreateRoomOptions,
  type MintTokenOptions,
  type ProviderRecording,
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
  config?: { exp?: number } & Partial<RoomFeatures>;
}

/**
 * The switches on Daily's built-in call screen that OrbitOS turns on.
 *
 * Daily ships these, tested, for free: a raised hand shows on the
 * person's own tile, reactions float over the call, the People panel
 * carries the organizer's mute and remove controls, and knocking is a
 * lobby with Admit and Deny, and breakout rooms. Building them ourselves meant maintaining
 * a copy of each that could never sit inside Daily's own tiles.
 */
interface RoomFeatures {
  enable_chat: boolean;
  enable_hand_raising: boolean;
  enable_emoji_reactions: boolean;
  enable_people_ui: boolean;
  enable_knocking: boolean;
  enable_breakout_rooms: boolean;
  enable_recording: "cloud";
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
    /* Owners (members) split the room into smaller ones and pull everyone
       back. Daily marks it beta. Free: it is the same room's minutes. */
    enable_breakout_rooms: true,
    /* Lets the server start a cloud recording. Nobody gets Daily's own
       Record button (`enable_recording_ui: false` on every pass): a
       recording is started through `actions/recordings`, which counts
       the minutes against the plan. */
    enable_recording: "cloud",
  };
}

/** The switches a room holds that differ from what this join wants. */
function featureDrift(room: DailyRoom, wanted: RoomFeatures): Partial<RoomFeatures> | null {
  const drift: Record<string, unknown> = {};
  for (const key of Object.keys(wanted) as (keyof RoomFeatures)[]) {
    /* An absent key is treated as different: Daily only reports what
       was set, and one update makes every key explicit from then on. */
    if (room.config?.[key] !== wanted[key]) drift[key] = wanted[key];
  }
  return Object.keys(drift).length ? (drift as Partial<RoomFeatures>) : null;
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

  async startRecording(room: string, options: { maxSeconds: number }): Promise<void> {
    const result = await request<unknown>(`/rooms/${encodeURIComponent(room)}/recordings/start`, {
      method: "POST",
      body: { type: "cloud", maxDuration: Math.max(60, Math.floor(options.maxSeconds)) },
    });
    if (!result.ok) {
      console.error(`[DailyProvider] Recording start failed (${result.status}): ${result.detail}`);
      throw new Error("The recording did not start. Try again in a moment.");
    }
  },

  async stopRecording(room: string): Promise<void> {
    const result = await request<unknown>(`/rooms/${encodeURIComponent(room)}/recordings/stop`, {
      method: "POST",
    });
    if (!result.ok) {
      console.error(`[DailyProvider] Recording stop failed (${result.status}): ${result.detail}`);
      throw new Error("The recording did not stop. It will stop by itself at its time limit.");
    }
  },

  async listRecordings(room: string): Promise<ProviderRecording[]> {
    const result = await request<{
      data?: { id: string; start_ts: number; duration?: number; status?: string }[];
    }>(`/recordings?room_name=${encodeURIComponent(room)}&limit=50`, { method: "GET" });
    if (!result.ok) {
      console.error(`[DailyProvider] Recording list failed (${result.status}): ${result.detail}`);
      throw new Error("Could not reach the recordings.");
    }
    return (result.data.data ?? [])
      .map((r) => ({
        id: r.id,
        startedAt: r.start_ts * 1000,
        durationSeconds: typeof r.duration === "number" ? r.duration : null,
        finished: r.status === "finished",
      }))
      .sort((a, b) => b.startedAt - a.startedAt);
  },

  async listMeetings(sinceUnix: number): Promise<MeetingSession[]> {
    assertServerOnly("daily-provider.listMeetings");
    type Raw = {
      id: string;
      room: string;
      ongoing?: boolean;
      participants?: { join_time?: number; duration?: number | null }[];
    };
    const out: MeetingSession[] = [];
    let after = "";
    /* 100 a page; 30 pages is far more sessions than a few hours hold. */
    for (let page = 0; page < 30; page++) {
      const q = `/meetings?timeframe_start=${Math.floor(sinceUnix)}&limit=100${after ? `&starting_after=${encodeURIComponent(after)}` : ""}`;
      const result = await request<{ data?: Raw[] }>(q, { method: "GET" });
      if (!result.ok) {
        console.error(`[DailyProvider] Meeting list failed (${result.status}): ${result.detail}`);
        throw providerFailure(result.status, "meeting list");
      }
      const rows = result.data.data ?? [];
      for (const m of rows) {
        out.push({
          id: m.id,
          room: m.room,
          ongoing: m.ongoing === true,
          participants: (m.participants ?? []).map((p) => ({
            joinTime: Number(p.join_time) || 0,
            durationSeconds: typeof p.duration === "number" ? p.duration : null,
          })),
        });
      }
      if (rows.length < 100) break;
      after = rows[rows.length - 1].id;
    }
    return out;
  },

  async recordingLink(recordingId: string): Promise<{ url: string; expiresAt: number }> {
    const result = await request<{ download_link: string; expires: number }>(
      `/recordings/${encodeURIComponent(recordingId)}/access-link?valid_for_secs=3600`,
      { method: "GET" }
    );
    if (!result.ok) {
      console.error(`[DailyProvider] Recording link failed (${result.status}): ${result.detail}`);
      throw new Error("Could not get a download link.");
    }
    return { url: result.data.download_link, expiresAt: result.data.expires * 1000 };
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
          enable_recording_ui: false,
          /* Overrides the room's `enable_prejoin_ui` for this pass only. */
          ...(options.skipPrejoin ? { enable_prejoin_ui: false } : {}),
          /* Waits at the door until somebody in the room admits them.
             Needs the room's `enable_knocking`, and the prejoin screen,
             which is where Daily shows the wait. */
          ...(options.mustKnock ? { knocking: true } : {}),
          /* The workspace's video minutes run out during this call: the
             pass ends the session then. Set only when needed, because a
             token's eject rule replaces the room's eject_at_room_exp. */
          ...(options.ejectAfterSeconds && options.ejectAfterSeconds > 0
            ? { eject_after_elapsed: Math.max(60, Math.floor(options.ejectAfterSeconds)), eject_at_token_exp: true }
            : {}),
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
