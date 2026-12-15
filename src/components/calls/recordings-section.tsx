"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { OrbitLoader } from "@/components/brand/orbit-loader";
import { getRecordingLinkAction, listRecordingsAction, type RecordingSummary } from "@/app/actions/recordings";

/* ------------------------------------------------------------------ */
/*  Recordings                                                         */
/*                                                                     */
/*  Cloud recordings of calls this person was part of, with a          */
/*  download each. The files stay with the call provider; a download   */
/*  asks for a link good for an hour. Drawn only when there is         */
/*  something to show, so a workspace that never records never sees    */
/*  an empty section.                                                  */
/* ------------------------------------------------------------------ */

function when(ms: number): string {
  return new Date(ms).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function RecordingsSection({ className }: { className: string }) {
  const [recordings, setRecordings] = useState<RecordingSummary[]>([]);
  const [fetching, setFetching] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listRecordingsAction().then((result) => {
      if (result.success) setRecordings(result.recordings);
    });
  }, []);

  if (recordings.length === 0) return null;

  const download = async (id: string) => {
    setFetching(id);
    setError(null);
    const result = await getRecordingLinkAction({ id });
    setFetching(null);
    if (result.success) window.open(result.url, "_blank", "noopener,noreferrer");
    else setError(result.error);
  };

  return (
    <section className={className}>
      <h2 className="mb-3 flex items-center gap-2 text-[15px] font-light tracking-tight text-ink">
        Recordings
        <span className="font-mono text-[11px] tabular-nums text-ink-muted">{recordings.length}</span>
      </h2>
      {error && <p className="mb-3 text-[12px] text-orbit-red">{error}</p>}
      <ul className="-mx-3 flex flex-col">
        {recordings.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-[14px] text-ink">{r.title}</p>
              <p className="text-[12px] text-ink-dim">
                {when(r.startedAt)} · {r.status === "recording" ? "Recording now" : `${r.minutes ?? 0} min`} · by{" "}
                {r.startedByName}
              </p>
            </div>
            {r.status === "stopped" && (
              <button
                type="button"
                onClick={() => void download(r.id)}
                disabled={fetching !== null}
                aria-label={`Download the recording of ${r.title}`}
                title="Download"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-dim transition-colors hover:bg-surface-control hover:text-ink disabled:opacity-50"
              >
                {fetching === r.id ? <OrbitLoader size={14} /> : <Download className="h-4 w-4" aria-hidden />}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
