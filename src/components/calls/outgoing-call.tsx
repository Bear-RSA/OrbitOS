"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PhoneOff } from "lucide-react";
import { usePreferences } from "@/hooks/use-preferences";
import { RING_TIMEOUT_SECONDS } from "@/lib/calls/ceiling";
import { startRingback } from "@/lib/calls/ringtone";
import { subscribeToCall } from "@/lib/queries/calls";
import {
  addToCallAction,
  endCallAction,
  getDirectCallGrantAction,
  markCallMissedAction,
  startCallAction,
} from "@/app/actions/calls";
import { AddToCall } from "@/components/calls/add-to-call";
import { CallRoom } from "@/components/calls/call-room";
import { CallShell } from "@/components/calls/call-shell";
import { UserAvatar } from "@/components/ui/user-avatar";
import { useAuth } from "@/contexts/auth-context";
import { listNames, othersInCall } from "@/lib/calls/party";
import type { CallGrant, CallStatus, OrbitCall } from "@/types/call";
import { GlassSurface } from "@/components/ui/glass-surface";
import { preloadCallClient } from "@/lib/calls/preload";

/* ------------------------------------------------------------------ */
/*  Outgoing call                                                      */
/*                                                                     */
/*  The caller's half of a ring. Mounted by `CallHost` when somebody  */
/*  clicks Call and unmounted when the call is over, so placing a call */
/*  is one piece of session state rather than a flow spread across the */
/*  four screens that can start one — and so the room outlasts every   */
/*  one of them. See `contexts/call-context`.                          */
/*                                                                     */
/*  It watches the single call document rather than a query of ringing */
/*  calls, because the transition it exists to catch — the callee      */
/*  answering — is exactly the one that removes the row from any       */
/*  `status == ringing` query.                                         */
/*                                                                     */
/*  A MEETING is a ring with more people waiting (`target.invite`):    */
/*  they are rung one at a time until somebody picks up — a call needs */
/*  someone on the other end before anyone can be added to it — and    */
/*  then everyone still waiting is rung into that call at once.        */
/* ------------------------------------------------------------------ */

type Person = { uid: string; name: string; photoURL?: string | null };

interface OutgoingCallProps {
  target: Person & { invite?: Person[]; officeRoom?: string | null };
  onClose: () => void;
}

const ENDED: Record<string, string> = {
  declined: "declined the call",
  missed: "did not answer",
  ended: "left the call",
};

export function OutgoingCall({ target: requested, onClose }: OutgoingCallProps) {
  const { preferences } = usePreferences();
  const { user } = useAuth();
  /* Who is being rung now. For a meeting, the next person on the list
     once someone doesn't pick up; otherwise always the one asked for. */
  const [target, setTarget] = useState<Person>(requested);
  /* A meeting's people not rung yet. */
  const [waiting, setWaiting] = useState<Person[]>(requested.invite ?? []);
  /* What happened to a meeting's people who were first in line and didn't get through. */
  const [skipped, setSkipped] = useState<string[]>([]);
  const meeting = (requested.invite?.length ?? 0) > 0;
  const officeRoom = requested.officeRoom ?? null;
  const [callId, setCallId] = useState<string | null>(null);
  const [status, setStatus] = useState<CallStatus | "placing">("placing");
  /* Who is in the room, live — the bar names them, and a direct call
     can grow past the person who was rung. */
  const [party, setParty] = useState<string[]>([requested.name]);
  const [grant, setGrant] = useState<CallGrant | null>(null);
  const [error, setError] = useState<string | null>(null);

  /* The call outlives individual renders and has to be hung up on
     unmount, so its id is mirrored where cleanup can reach it. */
  const callIdRef = useRef<string | null>(null);
  callIdRef.current = callId;
  const invitedRef = useRef(false);

  /* Placing the call is deliberately not in a callback: it happens when
     this component mounts, and mounting IS the click — and again for
     each next person in a meeting's line. */
  useEffect(() => {
    let cancelled = false;

    /* Download the call client while it rings, not after it is answered. */
    preloadCallClient();

    startCallAction({ targetUid: target.uid, officeRoom }).then((result) => {
      if (cancelled) return;

      if (result.success) {
        setCallId(result.callId);
        setStatus("ringing");
      } else {
        setError(result.error);
        setStatus("ended");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [target.uid, officeRoom]);

  /* A meeting's first in line didn't pick up: ring the next instead.
     Status is reset here, in the same update, so this can't fire twice
     for one missed ring. */
  useEffect(() => {
    if (grant || waiting.length === 0) return;
    if (status !== "declined" && status !== "missed" && !(status === "ended" && error)) return;
    const [next, ...rest] = waiting;
    const first = target.name.split(" ")[0];
    setSkipped((s) => [...s, status === "ended" ? `${first} couldn't be rung` : `${first} didn't pick up`]);
    setWaiting(rest);
    setCallId(null);
    setError(null);
    setStatus("placing");
    setParty([next.name]);
    setTarget(next);
  }, [status, error, grant, waiting, target.name]);

  /* Somebody picked up: ring everyone else in the meeting into this call. */
  useEffect(() => {
    if (status !== "active" || !callId || waiting.length === 0 || invitedRef.current) return;
    invitedRef.current = true;
    const list = waiting;
    setWaiting([]);
    void Promise.all(list.map((p) => addToCallAction({ callId, targetUid: p.uid }).then((r) => (r.success ? null : `${p.name}: ${r.error}`)))).then(
      (problems) => {
        const failed = problems.filter(Boolean);
        if (failed.length) console.warn("[Call] Could not ring some of the meeting in:", failed);
      }
    );
  }, [status, callId, waiting]);

  /* Follow the call to whatever it becomes. */
  useEffect(() => {
    if (!callId) return;

    return subscribeToCall(callId, (call: OrbitCall | null) => {
      if (!call) return;
      setStatus(call.status);
      if (call.status === "active" && user?.id) {
        const others = othersInCall(call, user.id);
        setParty(others.length > 0 ? others : [target.name]);
      }
    });
  }, [callId, user?.id, target.name]);

  /* Picked up — get into the room. Runs off the status transition rather
     than off the answer itself, because the caller learns about it from
     the document, not from the callee. */
  useEffect(() => {
    if (status !== "active" || !callId || grant) return;

    let cancelled = false;

    getDirectCallGrantAction(callId).then((result) => {
      if (cancelled) return;
      if (result.success) setGrant(result.grant);
      else setError(result.error);
    });

    return () => {
      cancelled = true;
    };
  }, [status, callId, grant]);

  /* Ringback, for as long as the far end is ringing.
    
     Quieter than the ring the callee hears: this side already knows a
     call is happening, because this side started it. Autoplay is never
     in the way here — placing the call was itself the gesture. */
  useEffect(() => {
    if (status !== "ringing" || grant || !preferences.callSounds) return;
    return startRingback();
  }, [status, grant, preferences.callSounds]);

  /* Nobody picked up. Marking it missed is a tidy-up — the server
     already refuses a late answer — so a failure here is ignored.

     Off the same constant the server answers by, so the ringback cannot
     outlive the window in which anyone could pick up. */
  useEffect(() => {
    if (status !== "ringing" || !callId) return;

    const timer = setTimeout(() => {
      void markCallMissedAction(callId);
    }, RING_TIMEOUT_SECONDS * 1_000);

    return () => clearTimeout(timer);
  }, [status, callId]);

  const hangUp = useCallback(async () => {
    const id = callIdRef.current;
    onClose();
    if (id) await endCallAction(id);
  }, [onClose]);

  if (grant) {
    const withNames = listNames(party);
    return (
      <CallShell
        title={withNames}
        headline={`In a call with ${withNames}`}
        call={
          callId
            ? {
                roomId: grant.roomId,
                callKind: "direct",
                callId,
                title: `Call with ${withNames}`,
              }
            : null
        }
        actions={callId ? <AddToCall target={{ callId }} /> : null}
        onHangUp={hangUp}
      >
        <CallRoom grant={grant} onLeave={hangUp} className="h-full w-full" />
      </CallShell>
    );
  }

  const over = status === "declined" || status === "missed" || status === "ended";
  const roomName = officeRoom ? `${officeRoom[0].toUpperCase()}${officeRoom.slice(1)}` : null;

  return (
    <GlassSurface
      fallback="bg-surface-container/95 backdrop-blur-2xl"
      tint="surface-control"
      weight="overlay"
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] right-6 z-[60] max-w-[calc(100vw-3rem)] w-[300px] animate-fade-in rounded-2xl border border-line/[0.08] p-5 shadow-overlay"
    >
      <p className="mb-4 text-[12px] text-ink-dim">
        {meeting && `Meeting${roomName ? ` in ${roomName}` : ""} · `}
        {status === "placing" && "Connecting"}
        {status === "ringing" && "Ringing"}
        {status === "active" && "Joining"}
        {over && (meeting ? "Nobody picked up" : "Call ended")}
      </p>

      <div className="mb-5 flex items-center gap-3">
        <UserAvatar name={target.name} photoURL={target.photoURL} size="sm" />
        <div className="flex flex-col">
          <span className="text-[14px] font-medium tracking-tight text-ink">
            {target.name}
          </span>
          {over && (
            <span className="text-[11px] font-light text-ink-dim">
              {error ?? `${target.name} ${ENDED[status] ?? "is unavailable"}`}
            </span>
          )}
        </div>
      </div>

      {meeting && !over && waiting.length > 0 && (
        <p className="-mt-2 mb-4 text-[11px] font-light text-ink-dim">
          Once {target.name.split(" ")[0]} picks up, {listNames(waiting.map((p) => p.name.split(" ")[0]))} will be rung in.
        </p>
      )}
      {meeting && skipped.length > 0 && (
        <p className="-mt-2 mb-4 text-[11px] font-light text-ink-dim">{skipped.join(" · ")}.</p>
      )}

      {error && !over && (
        <p className="mb-4 text-[11px] font-light text-orbit-red">{error}</p>
      )}

      <button
        type="button"
        onClick={over ? onClose : hangUp}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-line/[0.06] bg-surface-control px-3 py-2.5 text-[12px] font-light tracking-wide text-ink transition-colors hover:bg-surface-raised"
      >
        {!over && <PhoneOff className="h-3.5 w-3.5" aria-hidden />}
        {over ? "Close" : "Cancel"}
      </button>
    </GlassSurface>
  );
}
