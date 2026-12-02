"use client";

import { useEffect, useRef } from "react";
import { useAuth } from "@/contexts/auth-context";
import { useCall } from "@/contexts/call-context";
import { useHeartbeat } from "@/hooks/use-heartbeat";
import { setInCall } from "@/lib/queries/status";

/** How often an open call re-stamps itself. Well inside the ten-minute trust window. */
const IN_CALL_RESTAMP_MS = 2 * 60_000;

/**
 * Renders nothing. Keeps the signed-in person's presence alive on every
 * page, and says "In a call" while a room is open.
 *
 * The call signal is the provider's frame: every kind of room — a ring,
 * a group, a scheduled call, an answered one — publishes one while it is
 * open and withdraws it on the way out. Mounted inside `CallProvider`
 * for that reason.
 */
export function PresenceHeartbeat() {
  const { user } = useAuth();
  const { frame } = useCall();
  const inCall = frame !== null;
  useHeartbeat(user?.id, inCall);

  /* While a room is open, stamp it now and again every couple of
     minutes. "In a call" is believed for ten minutes after the last
     stamp (`IN_CALL_STALE_AFTER_MS`), so a tab that crashed mid-call
     stops saying so on its own instead of for the rest of the day. */
  useEffect(() => {
    if (!user?.id || !inCall) return;
    const uid = user.id;
    const stamp = () =>
      void setInCall(uid, true).catch((err) =>
        console.warn("[Presence] Could not record the call:", err)
      );
    stamp();
    const timer = window.setInterval(stamp, IN_CALL_RESTAMP_MS);
    return () => {
      window.clearInterval(timer);
      void setInCall(uid, false).catch(() => undefined);
    };
  }, [inCall, user?.id]);

  /* A stamp left behind by a tab that died mid-call is cleared as soon
     as a fresh one loads. If another tab really is still in a call, its
     next re-stamp puts it back within a couple of minutes. */
  const swept = useRef(false);
  const leftover = Boolean(user?.inCallAt);
  useEffect(() => {
    if (swept.current || !user?.id || inCall) return;
    swept.current = true;
    if (leftover) void setInCall(user.id, false).catch(() => undefined);
  }, [user?.id, inCall, leftover]);

  return null;
}
