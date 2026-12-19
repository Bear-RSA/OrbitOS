"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, X } from "lucide-react";

import { cancelLeaveAction, decideLeaveAction, getLeaveOverviewAction, requestLeaveAction, type LeaveOverview } from "@/app/actions/leave";
import {
  canCancelLeave,
  daysLabel,
  daysTaken,
  LEAVE_LABEL,
  LEAVE_STATUS_LABEL,
  LEAVE_TYPES,
  MAX_DECISION_NOTE,
  MAX_LEAVE_REASON,
  rangeLabel,
  workingDays,
  type LeaveRequest,
  type LeaveStatus,
  type LeaveType,
} from "@/lib/hr/leave";
import { cn } from "@/lib/utils/classnames";

import { Panel } from "./office-tools";

/* ------------------------------------------------------------------ */
/*  The HR office                                                      */
/*                                                                     */
/*  Leave: ask for it, see where your requests stand, and see who else */
/*  is off. Managers, Executives and the Owner also get Requests, to   */
/*  approve or decline. Everything goes through `app/actions/leave`,   */
/*  which decides what each person may see and do; this only shows it. */
/*                                                                     */
/*  Opened from the HR office's computer, the dock, or a leave         */
/*  notification (`/office?panel=hr`).                                 */
/* ------------------------------------------------------------------ */

const control = "rounded-lg bg-surface-control text-[12px] text-ink transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40";
const primary = "rounded-lg bg-ink-strong text-[12px] font-medium text-on-ink transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40";
const field = "w-full rounded-lg bg-surface-control px-3 py-2 text-[13px] text-ink placeholder:text-ink-dim focus:outline-none focus:ring-2 focus:ring-focus";
const heading = "mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-dim";

const STATUS_TONE: Record<LeaveStatus, string> = {
  pending: "bg-amber-500/15 text-amber-600 dark:text-amber-300",
  approved: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  declined: "bg-red-500/15 text-red-700 dark:text-red-300",
  cancelled: "bg-surface-control text-ink-dim",
};

type Tab = "mine" | "requests" | "off";

export function HrPanel({ viewerId, onClose }: { viewerId: string; onClose: () => void }) {
  return (
    <Panel title="HR · Leave" onClose={onClose}>
      <HrDesk viewerId={viewerId} />
    </Panel>
  );
}

/** The HR desk itself, for the panel and the office computer's window alike. */
export function HrDesk({ viewerId }: { viewerId: string }) {
  const [overview, setOverview] = useState<LeaveOverview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("mine");

  const load = useCallback(async () => {
    try {
      const result = await getLeaveOverviewAction();
      if (result.success) {
        setOverview(result.overview);
        setLoadError(null);
      } else setLoadError(result.error);
    } catch {
      setLoadError("Could not load leave. Try again.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const pending = useMemo(
    () => (overview?.all ?? []).filter((r) => r.status === "pending" && (r.requesterId !== viewerId || overview?.decidesOwn)),
    [overview, viewerId]
  );

  if (!overview) {
    return loadError ? (
      <div>
        <p className="text-[13px] text-orbit-red">{loadError}</p>
        <button type="button" onClick={() => void load()} className={cn(control, "mt-3 h-8 w-full")}>
          Try again
        </button>
      </div>
    ) : (
      <p className="text-[13px] text-ink-dim">Loading…</p>
    );
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: "mine", label: "My leave" },
    ...(overview.isApprover ? [{ id: "requests" as const, label: pending.length ? `Requests · ${pending.length}` : "Requests" }] : []),
    { id: "off", label: "Who's off" },
  ];

  return (
    <div className="text-ink">
      <div role="tablist" className="mb-4 flex gap-1 rounded-xl bg-surface-control/60 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "h-8 flex-1 rounded-lg text-[12px] transition-colors",
              tab === t.id ? "bg-surface-card font-medium text-ink-strong shadow-sm" : "text-ink-muted hover:text-ink"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "mine" && <MyLeave overview={overview} viewerId={viewerId} onChanged={load} />}
      {tab === "requests" && overview.isApprover && <Requests overview={overview} viewerId={viewerId} onChanged={load} />}
      {tab === "off" && <WhosOff overview={overview} />}
    </div>
  );
}

/* ---------- my leave ---------- */

function MyLeave({ overview, viewerId, onChanged }: { overview: LeaveOverview; viewerId: string; onChanged: () => Promise<void> }) {
  const [type, setType] = useState<LeaveType>("annual");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [halfDay, setHalfDay] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const last = end || start;
  const oneDay = !!start && start === last;
  const days = start && last >= start ? workingDays(start, last, halfDay && oneDay) : 0;
  const year = Number(overview.today.slice(0, 4));
  const taken = daysTaken(overview.mine, year);

  const submit = async () => {
    setSaving(true);
    setError(null);
    setSent(false);
    try {
      const result = await requestLeaveAction({ type, start, end: last, halfDay: halfDay && oneDay, reason });
      if (result.success) {
        setStart("");
        setEnd("");
        setHalfDay(false);
        setReason("");
        setSent(true);
        await onChanged();
      } else setError(result.error);
    } catch {
      setError("Could not send your request. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const cancel = async (id: string) => {
    setCancelling(id);
    setError(null);
    try {
      const result = await cancelLeaveAction({ id });
      if (!result.success) setError(result.error);
      await onChanged();
    } finally {
      setCancelling(null);
    }
  };

  return (
    <div>
      <p className="mb-3 text-[12px] text-ink-muted">
        Annual leave taken in {year}: <span className="font-medium text-ink-strong">{daysLabel(taken)}</span>
      </p>

      <form
        className="flex flex-col gap-2 rounded-xl bg-surface-control/40 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <h3 className={heading}>Ask for leave</h3>
        <select value={type} onChange={(e) => setType(e.target.value as LeaveType)} className={field} aria-label="Kind of leave">
          {LEAVE_TYPES.map((t) => (
            <option key={t} value={t}>
              {LEAVE_LABEL[t]}
            </option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[11px] text-ink-dim">
            First day
            <input
              type="date"
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                if (end && e.target.value > end) setEnd(e.target.value);
              }}
              className={cn(field, "mt-0.5")}
              required
            />
          </label>
          <label className="text-[11px] text-ink-dim">
            Last day
            <input type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} className={cn(field, "mt-0.5")} />
          </label>
        </div>
        {oneDay && (
          <label className="flex items-center gap-2 text-[12px] text-ink">
            <input type="checkbox" checked={halfDay} onChange={(e) => setHalfDay(e.target.checked)} className="h-4 w-4 accent-violet-600" />
            Half a day
          </label>
        )}
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={MAX_LEAVE_REASON}
          rows={2}
          placeholder="A note for your manager (optional)"
          className={cn(field, "resize-none")}
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] text-ink-muted">{start ? (days ? daysLabel(days) : "No working days") : "Pick your days"}</span>
          <button type="submit" disabled={saving || !start || days === 0} className={cn(primary, "h-9 px-4")}>
            {saving ? "Sending…" : "Send request"}
          </button>
        </div>
        {error && <p className="text-[12px] text-orbit-red">{error}</p>}
        {sent && !error && <p className="text-[12px] text-emerald-600 dark:text-emerald-300">Sent. Your manager has been told.</p>}
      </form>

      <h3 className={cn(heading, "mt-4")}>Your requests</h3>
      {overview.mine.length === 0 ? (
        <p className="text-[12px] text-ink-dim">Nothing yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {overview.mine.map((r) => (
            <li key={r.id} className="rounded-xl bg-surface-control/40 p-3">
              <RequestSummary request={r} />
              {r.decisionNote && (
                <p className="mt-1.5 text-[12px] text-ink-muted">
                  &ldquo;{r.decisionNote}&rdquo;{r.decidedByName ? ` · ${r.decidedByName}` : ""}
                </p>
              )}
              {!r.decisionNote && r.decidedByName && r.status !== "cancelled" && <p className="mt-1 text-[11px] text-ink-dim">By {r.decidedByName}</p>}
              {canCancelLeave(viewerId, r, overview.today) && (
                <button type="button" disabled={cancelling === r.id} onClick={() => void cancel(r.id)} className={cn(control, "mt-2 h-7 px-3")}>
                  {cancelling === r.id ? "Cancelling…" : r.status === "pending" ? "Withdraw" : "Cancel leave"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RequestSummary({ request: r, showName = false }: { request: LeaveRequest; showName?: boolean }) {
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {showName && <p className="truncate text-[13px] font-medium text-ink-strong">{r.requesterName}</p>}
          <p className={cn("text-[13px]", showName ? "text-ink" : "font-medium text-ink-strong")}>{LEAVE_LABEL[r.type]}</p>
        </div>
        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium", STATUS_TONE[r.status])}>{LEAVE_STATUS_LABEL[r.status]}</span>
      </div>
      <p className="mt-0.5 text-[12px] text-ink-muted">
        {rangeLabel(r.start, r.end)} · {daysLabel(r.days)}
      </p>
      {r.reason && <p className="mt-1 text-[12px] text-ink-muted">{r.reason}</p>}
    </>
  );
}

/* ---------- requests, for approvers ---------- */

function Requests({ overview, viewerId, onChanged }: { overview: LeaveOverview; viewerId: string; onChanged: () => Promise<void> }) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const waiting = overview.all.filter((r) => r.status === "pending");
  const decided = overview.all.filter((r) => r.status !== "pending").slice(0, 20);

  const decide = async (id: string, decision: "approved" | "declined") => {
    setBusy(id);
    setError(null);
    try {
      const result = await decideLeaveAction({ id, decision, note: notes[id] ?? "" });
      if (!result.success) setError(result.error);
      await onChanged();
    } catch {
      setError("Could not save that. Try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      {error && <p className="mb-2 text-[12px] text-orbit-red">{error}</p>}
      <h3 className={heading}>Waiting · {waiting.length}</h3>
      {waiting.length === 0 ? (
        <p className="text-[12px] text-ink-dim">Nothing to decide.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {waiting.map((r) => {
            const own = r.requesterId === viewerId && !overview.decidesOwn;
            return (
              <li key={r.id} className="rounded-xl bg-surface-control/40 p-3">
                <RequestSummary request={r} showName />
                {own ? (
                  <p className="mt-2 text-[11px] text-ink-dim">Your own request: someone else decides it.</p>
                ) : (
                  <>
                    <input
                      value={notes[r.id] ?? ""}
                      onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
                      maxLength={MAX_DECISION_NOTE}
                      placeholder="Note back (optional)"
                      className={cn(field, "mt-2 py-1.5 text-[12px]")}
                    />
                    <div className="mt-2 flex gap-2">
                      <button type="button" disabled={busy === r.id} onClick={() => void decide(r.id, "approved")} className={cn(primary, "flex h-8 flex-1 items-center justify-center gap-1")}>
                        <Check className="h-3.5 w-3.5" /> Approve
                      </button>
                      <button type="button" disabled={busy === r.id} onClick={() => void decide(r.id, "declined")} className={cn(control, "flex h-8 flex-1 items-center justify-center gap-1")}>
                        <X className="h-3.5 w-3.5" /> Decline
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {decided.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer list-none text-[12px] text-ink-dim hover:text-ink">Recently decided · {decided.length}</summary>
          <ul className="mt-2 flex flex-col gap-2">
            {decided.map((r) => (
              <li key={r.id} className="rounded-xl bg-surface-control/30 p-3">
                <RequestSummary request={r} showName />
                {r.decidedByName && r.status !== "cancelled" && <p className="mt-1 text-[11px] text-ink-dim">By {r.decidedByName}</p>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/* ---------- who's off ---------- */

function WhosOff({ overview }: { overview: LeaveOverview }) {
  const now = overview.away.filter((a) => a.start <= overview.today);
  const soon = overview.away.filter((a) => a.start > overview.today);
  const list = (items: LeaveOverview["away"]) => (
    <ul className="flex flex-col gap-1">
      {items.map((a) => (
        <li key={a.id} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-surface-hover">
          <span className="truncate text-ink">{a.name}</span>
          <span className="shrink-0 text-[12px] text-ink-muted">{rangeLabel(a.start, a.end)}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <div>
      <h3 className={heading}>Off now</h3>
      {now.length ? list(now) : <p className="text-[12px] text-ink-dim">Everyone&apos;s in.</p>}
      <h3 className={cn(heading, "mt-4")}>Coming up</h3>
      {soon.length ? list(soon) : <p className="text-[12px] text-ink-dim">No approved leave coming up.</p>}
    </div>
  );
}
