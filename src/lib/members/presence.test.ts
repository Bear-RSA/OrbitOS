import { describe, expect, it } from "vitest";
import {
  IN_CALL_STALE_AFTER_MS,
  PRESENCE_STALE_AFTER_MS,
  presenceLine,
  presenceTone,
  resolvePresence,
  statusExpiry,
  statusMessageOf,
  wantsQuiet,
} from "@/lib/members/presence";

/* ------------------------------------------------------------------ */
/*  Presence                                                           */
/*                                                                     */
/*  A green dot is a claim that somebody is at their desk. The tests   */
/*  that matter are the ones where that claim would be false: a stale  */
/*  heartbeat, and no heartbeat at all.                                */
/* ------------------------------------------------------------------ */

const NOW = new Date("2026-09-04T12:00:00Z").getTime();
const MINUTE = 60_000;

describe("the heartbeat decides", () => {
  it("shows a recent pulse as available", () => {
    expect(
      resolvePresence({ operationalStatus: "available", lastActivityMs: NOW - MINUTE }, NOW)
    ).toBe("available");
  });

  it("survives one missed pulse", () => {
    /* useHeartbeat fires every 3 minutes, so 4 minutes is one skip. */
    expect(
      resolvePresence({ operationalStatus: "available", lastActivityMs: NOW - 4 * MINUTE }, NOW)
    ).toBe("available");
  });

  it("goes offline once the pulse is stale, whatever the stored status says", () => {
    const stale = NOW - PRESENCE_STALE_AFTER_MS - 1;
    expect(resolvePresence({ operationalStatus: "available", lastActivityMs: stale }, NOW)).toBe(
      "offline"
    );
    expect(resolvePresence({ operationalStatus: "focused", lastActivityMs: stale }, NOW)).toBe(
      "offline"
    );
  });

  it("treats a week-old pulse as offline, not available", () => {
    expect(
      resolvePresence(
        { operationalStatus: "available", lastActivityMs: NOW - 7 * 24 * 60 * MINUTE },
        NOW
      )
    ).toBe("offline");
  });

  it("treats no heartbeat at all as offline", () => {
    /* The case that was showing green: somebody never observed present. */
    expect(resolvePresence({ operationalStatus: "available", lastActivityMs: null }, NOW)).toBe(
      "offline"
    );
    expect(resolvePresence({ lastActivityMs: undefined }, NOW)).toBe("offline");
    expect(resolvePresence({}, NOW)).toBe("offline");
  });
});

describe("the stored status colours a live pulse", () => {
  const live = { lastActivityMs: NOW - MINUTE };

  it("honours a deliberate focused", () => {
    expect(resolvePresence({ ...live, operationalStatus: "focused" }, NOW)).toBe("focused");
  });

  it("honours a deliberate offline even while active", () => {
    expect(
      resolvePresence({ ...live, operationalStatus: "offline", manualOverride: true }, NOW)
    ).toBe("offline");
  });

  it("ignores a leftover offline the status engine wrote, once they are back", () => {
    expect(resolvePresence({ ...live, operationalStatus: "offline" }, NOW)).toBe("available");
    expect(
      resolvePresence({ ...live, operationalStatus: "offline", manualOverride: false }, NOW)
    ).toBe("available");
  });

  it("reads casing the way the rest of the app does", () => {
    expect(resolvePresence({ ...live, operationalStatus: "FOCUSED" }, NOW)).toBe("focused");
  });

  it("defaults a live pulse with no stated status to available", () => {
    expect(resolvePresence(live, NOW)).toBe("available");
  });
});

describe("presenceLine", () => {
  const at = (ms: number) => ({ toMillis: () => ms });

  it("says Online while the pulse is fresh", () => {
    expect(presenceLine({ lastActivity: at(NOW - MINUTE) }, NOW)).toBe("Online");
    expect(
      presenceLine({ lastActivity: at(NOW - MINUTE), operationalStatus: "focused" }, NOW)
    ).toBe("Online, focused");
  });

  it("says when they were last here once it goes stale", () => {
    expect(presenceLine({ lastActivity: at(NOW - 12 * MINUTE) }, NOW)).toBe("Last seen 12 min ago");
    expect(presenceLine({ lastActivity: at(NOW - 3 * 60 * MINUTE) }, NOW)).toBe("Last seen 3 h ago");
    expect(presenceLine({ lastActivity: at(NOW - 24 * 60 * MINUTE) }, NOW)).toBe("Last seen yesterday");
    expect(presenceLine({ lastActivity: at(NOW - 4 * 24 * 60 * MINUTE) }, NOW)).toBe("Last seen 4 days ago");
  });

  it("gives no time for someone never seen or deliberately offline", () => {
    expect(presenceLine({}, NOW)).toBe("Offline");
    expect(
      presenceLine(
        { lastActivity: at(NOW - MINUTE), operationalStatus: "offline", manualOverride: true },
        NOW
      )
    ).toBe("Offline");
  });
});

describe("tone", () => {
  it("gives every surface the same colour for the same state", () => {
    expect(presenceTone("available")).toBe("bg-orbit-green");
    expect(presenceTone("focused")).toBe("bg-orbit-amber");
    expect(presenceTone("offline")).toBe("bg-ink-faint");
  });
});

describe("chosen statuses and calls", () => {
  const here = { lastActivityMs: NOW - MINUTE };

  it("shows Busy, Away and Do not disturb as chosen", () => {
    for (const status of ["busy", "away", "dnd"] as const) {
      expect(
        resolvePresence({ ...here, operationalStatus: status, manualOverride: true }, NOW)
      ).toBe(status);
    }
  });

  it("puts somebody in a call above what they last chose", () => {
    for (const status of ["available", "busy", "away", "focused"]) {
      expect(
        resolvePresence({ ...here, operationalStatus: status, inCallMs: NOW - MINUTE }, NOW)
      ).toBe("in-call");
    }
  });

  it("keeps Do not disturb and a chosen Offline above the call", () => {
    expect(
      resolvePresence(
        { ...here, operationalStatus: "dnd", manualOverride: true, inCallMs: NOW - MINUTE },
        NOW
      )
    ).toBe("dnd");
    expect(
      resolvePresence(
        { ...here, operationalStatus: "offline", manualOverride: true, inCallMs: NOW - MINUTE },
        NOW
      )
    ).toBe("offline");
  });

  it("stops believing a call that has not been re-stamped", () => {
    expect(
      resolvePresence(
        { ...here, operationalStatus: "available", inCallMs: NOW - IN_CALL_STALE_AFTER_MS - 1 },
        NOW
      )
    ).toBe("available");
  });

  it("still goes offline with a stale heartbeat, call or not", () => {
    expect(
      resolvePresence(
        { lastActivityMs: NOW - PRESENCE_STALE_AFTER_MS - 1, inCallMs: NOW - MINUTE },
        NOW
      )
    ).toBe("offline");
  });

  it("colours busy, dnd and in-call red", () => {
    for (const p of ["busy", "dnd", "in-call"] as const) {
      expect(presenceTone(p)).toBe("bg-orbit-red");
    }
  });
});

describe("asking for quiet", () => {
  it("is only a deliberate Do not disturb", () => {
    expect(wantsQuiet({ operationalStatus: "dnd", manualOverride: true })).toBe(true);
    expect(wantsQuiet({ operationalStatus: "dnd", manualOverride: false })).toBe(false);
    expect(wantsQuiet({ operationalStatus: "busy", manualOverride: true })).toBe(false);
  });
});

describe("status messages", () => {
  const at = (ms: number) => ({ toMillis: () => ms });

  it("shows a message until it expires, then nothing", () => {
    const member = { statusMessage: { text: " On site ", expiresAt: at(NOW + MINUTE) } };
    expect(statusMessageOf(member, NOW)).toEqual({ text: "On site", outOfOffice: false });
    expect(statusMessageOf(member, NOW + MINUTE)).toBeNull();
  });

  it("keeps a message with no expiry, and an out-of-office with no words", () => {
    expect(statusMessageOf({ statusMessage: { text: "Hi", expiresAt: null } }, NOW)).not.toBeNull();
    expect(
      statusMessageOf({ statusMessage: { text: "", expiresAt: null, outOfOffice: true } }, NOW)
    ).toEqual({ text: "", outOfOffice: true });
  });

  it("shows nothing for an empty message or none", () => {
    expect(statusMessageOf({ statusMessage: { text: "  ", expiresAt: null } }, NOW)).toBeNull();
    expect(statusMessageOf({}, NOW)).toBeNull();
  });
});

describe("clear-after choices", () => {
  /* A Wednesday afternoon, local time. */
  const wed = new Date(2026, 8, 2, 15, 30);

  it("adds hours, ends today at midnight and the week on Monday morning", () => {
    expect(statusExpiry("1h", wed)).toBe(wed.getTime() + 60 * MINUTE);
    expect(statusExpiry("today", wed)).toBe(new Date(2026, 8, 3, 0, 0).getTime());
    expect(statusExpiry("week", wed)).toBe(new Date(2026, 8, 7, 0, 0).getTime());
    expect(statusExpiry("never", wed)).toBeNull();
  });

  it("ends a Sunday's week the next morning, not a week later", () => {
    expect(statusExpiry("week", new Date(2026, 8, 6, 10, 0))).toBe(
      new Date(2026, 8, 7, 0, 0).getTime()
    );
  });
});
