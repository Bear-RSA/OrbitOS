"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { announceTyping, stopTyping, subscribeToTyping } from "@/lib/queries/messages";
import {
  TYPING_FRESH_MS,
  activeTypists,
  foldPulses,
  shouldPulse,
} from "@/lib/messages/typing";

/* ------------------------------------------------------------------ */
/*  Typing, for one open thread                                        */
/*                                                                     */
/*  Listens for who else is typing here, and announces the viewer when */
/*  they type — throttled to one write a pulse, withdrawn when they    */
/*  send, empty the box, switch threads or leave the page. See         */
/*  `lib/messages/typing` for the shape and the clock decision.        */
/* ------------------------------------------------------------------ */

export function useTyping(
  conversationId: string | null,
  viewerUid: string,
  /** False where the viewer cannot post — nothing to announce. */
  mayType: boolean
) {
  const [arrivals, setArrivals] = useState<Record<string, { pulse: number; seen: number }>>({});
  const [now, setNow] = useState(() => Date.now());
  const lastPulse = useRef<number | null>(null);
  /** The thread the viewer last announced themselves in, so it can be withdrawn. */
  const announcedIn = useRef<string | null>(null);

  useEffect(() => {
    setArrivals({});
    if (!conversationId) return;
    /* A little before now, so somebody already mid-sentence when the
       thread opened shows at once rather than at their next pulse. */
    const since = new Date(Date.now() - TYPING_FRESH_MS);
    return subscribeToTyping(conversationId, since, (pulses) =>
      setArrivals((prev) => foldPulses(prev, pulses, Date.now()))
    );
  }, [conversationId]);

  /* A clock only while somebody might be showing — typing expires on its
     own, and nothing else would re-render this to notice. */
  const someoneElse = Object.keys(arrivals).some((uid) => uid !== viewerUid);
  useEffect(() => {
    if (!someoneElse) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [someoneElse]);

  const typists = useMemo(
    () =>
      activeTypists(
        Object.fromEntries(Object.entries(arrivals).map(([uid, a]) => [uid, a.seen])),
        viewerUid,
        Math.max(now, Date.now())
      ),
    [arrivals, viewerUid, now]
  );

  const stop = useCallback(() => {
    const where = announcedIn.current;
    announcedIn.current = null;
    lastPulse.current = null;
    if (where) void stopTyping(where, viewerUid).catch(() => undefined);
  }, [viewerUid]);

  const pulse = useCallback(() => {
    if (!conversationId || !mayType) return;
    const at = Date.now();
    if (!shouldPulse(lastPulse.current, at)) return;
    lastPulse.current = at;
    announcedIn.current = conversationId;
    /* Best effort: a typing hint that fails to send is not worth an error. */
    void announceTyping(conversationId, viewerUid).catch(() => undefined);
  }, [conversationId, mayType, viewerUid]);

  /* Leaving the thread, or the page, ends the typing. */
  useEffect(() => stop, [conversationId, stop]);
  useEffect(() => {
    window.addEventListener("pagehide", stop);
    return () => window.removeEventListener("pagehide", stop);
  }, [stop]);

  return { typists, pulse, stop };
}
