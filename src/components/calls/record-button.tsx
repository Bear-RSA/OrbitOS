"use client";

import { useEffect, useState } from "react";
import type { DailyCall } from "@daily-co/daily-js";
import { Circle, Square } from "lucide-react";
import { startRecordingAction, stopRecordingAction } from "@/app/actions/recordings";
import { cn } from "@/lib/utils/classnames";

/* ------------------------------------------------------------------ */
/*  Record                                                             */
/*                                                                     */
/*  A member's Record button. Starting and stopping go through the     */
/*  server, which counts the minutes against the plan — see            */
/*  `actions/recordings`. Whether a recording is running is read from  */
/*  the room itself, so a recording another member started shows here  */
/*  too, and everyone sees Daily's own badge while it runs.            */
/* ------------------------------------------------------------------ */

export function RecordButton({ frame, roomId }: { frame: DailyCall; roomId: string }) {
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const on = () => {
      setRecording(true);
      setBusy(false);
    };
    const off = () => {
      setRecording(false);
      setBusy(false);
    };
    frame.on("recording-started", on);
    frame.on("recording-stopped", off);
    return () => {
      frame.off("recording-started", on);
      frame.off("recording-stopped", off);
    };
  }, [frame]);

  /* The error clears itself; it is a note, not a state. */
  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(null), 6_000);
    return () => window.clearTimeout(timer);
  }, [error]);

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = recording ? await stopRecordingAction({ roomId }) : await startRecordingAction({ roomId });
    if (!result.success) {
      setError(result.error);
      setBusy(false);
    }
    /* On success the room's own event settles `busy` and `recording`. A
       start can take a few seconds to reach the room. */
  };

  const label = recording ? "Stop recording" : "Record this call";

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy}
        aria-label={label}
        aria-pressed={recording}
        title={label}
        className={cn(
          "flex h-7 w-7 items-center justify-center rounded-lg border border-line/[0.06] transition-colors disabled:opacity-50",
          recording ? "bg-surface-raised text-orbit-red" : "bg-surface-control text-ink hover:bg-surface-raised"
        )}
      >
        {recording ? (
          <Square className="h-3 w-3 fill-current" aria-hidden />
        ) : (
          <Circle className={cn("h-3.5 w-3.5", busy && "animate-pulse")} aria-hidden />
        )}
      </button>
      {error && (
        <p
          role="alert"
          className="absolute right-0 top-9 z-20 w-64 rounded-lg border border-line/[0.08] bg-surface-container px-3 py-2 text-[11px] leading-relaxed text-orbit-red shadow-overlay"
        >
          {error}
        </p>
      )}
    </div>
  );
}
