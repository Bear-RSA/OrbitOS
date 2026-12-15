"use client";

import { useEffect, useState } from "react";
import type { DailyCall, DailyParticipant } from "@daily-co/daily-js";

/* ------------------------------------------------------------------ */
/*  Room participants                                                  */
/*                                                                     */
/*  Who is in the room, as the provider sees them, kept current. The   */
/*  call chat reads it to notice a direct call growing past two, when  */
/*  its chat moves to a group thread — see `actions/call-chat`.        */
/* ------------------------------------------------------------------ */

export interface RoomParticipant {
  sessionId: string;
  /** Our identity: a uid for members, a prefixed id for guests and walk-ins. */
  userId: string;
  name: string;
  local: boolean;
  /** Room-management rights: members have them, guests do not. */
  owner: boolean;
  audio: boolean;
}

function toParticipant(p: DailyParticipant): RoomParticipant {
  return {
    sessionId: p.session_id,
    userId: p.user_id ?? "",
    name: p.user_name || "Someone",
    local: p.local,
    owner: p.owner === true,
    audio: p.audio === true,
  };
}

export function useRoomParticipants(frame: DailyCall | null): RoomParticipant[] {
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);

  useEffect(() => {
    if (!frame) {
      setParticipants([]);
      return;
    }

    const read = () => {
      try {
        setParticipants(Object.values(frame.participants()).map(toParticipant));
      } catch {
        /* Asked after the room closed. */
      }
    };

    read();
    const events = ["joined-meeting", "participant-joined", "participant-updated", "participant-left"] as const;
    for (const event of events) frame.on(event, read);
    return () => {
      for (const event of events) frame.off(event, read);
    };
  }, [frame]);

  return participants;
}
