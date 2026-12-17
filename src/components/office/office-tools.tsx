"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Armchair, Briefcase, Coffee, FileText, ListChecks, Map as MapIcon, Phone, Smile, Timer, Users, X } from "lucide-react";

import { getOfficeDeskAction, saveOfficeDeskAction } from "@/app/actions/office";
import { presenceTone, type Presence } from "@/lib/members/presence";
import { HAIR_COLOURS, HAIRSTYLES, SKIN_TONES, type AvatarLook } from "@/lib/office/avatar";
import { OUTFIT_COLLECTIONS, OUTFITS, outfitById, type Outfit } from "@/lib/office/outfits";
import { EMPTY_DESK, MAX_TASK_LENGTH, MAX_TASKS, minutesWhen, timeLeft, type DeskTimer, type OfficeDesk } from "@/lib/office/desk";
import type { MeetingRoom, WorldSeat } from "@/lib/office/world-plan";
import { setPresenceMode } from "@/lib/queries/status";
import { cn } from "@/lib/utils/classnames";
import type { PresenceMode, UserPreferences } from "@/types/preferences";

/* ------------------------------------------------------------------ */
/*  The office's tools                                                 */
/*                                                                     */
/*  The dock along the bottom of the office and the panels it opens:   */
/*  Spaces, Team, Tasks, Focus, Avatar and Seats, plus each meeting    */
/*  room's notes and the lounge's coffee break.                        */
/*                                                                     */
/*  Tasks, notes and the timer are your desk (`lib/office/desk`),      */
/*  loaded once and saved a moment after each change. A focus session  */
/*  sets your status to Focused and a coffee break to Away, so the     */
/*  rest of the team sees it, and both hand your status back when they */
/*  end.                                                               */
/* ------------------------------------------------------------------ */

export type ToolPanel = "spaces" | "team" | "tasks" | "focus" | "minutes" | "avatar" | "seats" | "notes" | "break" | "hr" | "meeting";

export const DOCK: { id: ToolPanel; label: string; icon: typeof Users }[] = [
  { id: "spaces", label: "Spaces", icon: MapIcon },
  { id: "team", label: "Team", icon: Users },
  { id: "tasks", label: "Tasks", icon: ListChecks },
  { id: "focus", label: "Focus", icon: Timer },
  { id: "minutes", label: "Minutes", icon: FileText },
  { id: "hr", label: "HR", icon: Briefcase },
  { id: "avatar", label: "Avatar", icon: Smile },
  { id: "seats", label: "Seats", icon: Armchair },
];

export const panelCard = "rounded-2xl bg-surface-card/95 p-5 shadow-raised ring-1 ring-line/[0.08] backdrop-blur";
const control = "rounded-lg bg-surface-control text-[12px] text-ink transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40";
const primary = "rounded-lg bg-ink-strong text-[12px] font-medium text-ground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40";
const field = "w-full rounded-lg bg-surface-control px-3 py-2 text-[13px] text-ink placeholder:text-ink-dim focus:outline-none focus:ring-2 focus:ring-focus";

export function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <section className={panelCard} aria-label={title}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-medium tracking-tight text-ink-strong">{title}</h2>
        <button type="button" onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-dim transition-colors hover:bg-surface-hover hover:text-ink" aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </div>
      {children}
    </section>
  );
}

/* ---------- your desk: load once, save a moment after each change ---------- */

let taskCounter = 0;
const newTaskId = () => `t${Date.now().toString(36)}${(taskCounter++).toString(36)}`;

export function useOfficeDesk(enabled: boolean) {
  const [desk, setDeskState] = useState<OfficeDesk>(EMPTY_DESK);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<OfficeDesk | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    getOfficeDeskAction()
      .then((result) => {
        if (!live) return;
        if (result.success) setDeskState(result.desk);
        else setError(result.error);
        setLoaded(true);
      })
      .catch(() => live && setError("Could not load your tasks and notes."));
    return () => {
      live = false;
    };
  }, [enabled]);

  const flush = useCallback(async () => {
    const next = pending.current;
    pending.current = null;
    if (!next) return;
    try {
      const result = await saveOfficeDeskAction(next);
      setError(result.success ? null : result.error);
    } catch {
      setError("Could not save your tasks and notes.");
    }
  }, []);

  // Save what's waiting when the page goes away.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      void flush();
    },
    [flush]
  );

  const setDesk = useCallback(
    (change: (d: OfficeDesk) => OfficeDesk, now = false) => {
      setDeskState((d) => {
        const next = change(d);
        pending.current = next;
        return next;
      });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), now ? 0 : 700);
    },
    [flush]
  );

  return { desk, setDesk, loaded, error };
}

/* ---------- the focus timer and coffee break ---------- */

export function useDeskTimer({
  desk,
  setDesk,
  loaded,
  uid,
  preferences,
  onNotice,
}: {
  desk: OfficeDesk;
  setDesk: (change: (d: OfficeDesk) => OfficeDesk, now?: boolean) => void;
  loaded: boolean;
  uid: string;
  preferences: UserPreferences;
  onNotice: (message: string) => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const running = desk.timer;

  const setStatus = useCallback(
    async (mode: PresenceMode) => {
      try {
        await setPresenceMode(uid, preferences, mode);
      } catch (err) {
        console.error("[Office] Could not set status:", err);
      }
    },
    [uid, preferences]
  );

  const stop = useCallback(
    (complete: boolean) => {
      if (!running) return;
      const t: DeskTimer = running;
      setDesk((d) => ({ ...d, timer: null, sessions: d.sessions + (complete && t.kind === "focus" ? 1 : 0) }), true);
      // Hand your status back, unless you changed it yourself meanwhile.
      const during = t.kind === "focus" ? "focused" : "away";
      if (preferences.presence === during) void setStatus(t.before);
      if (complete) onNotice(t.kind === "focus" ? "Focus session complete." : "Break's over. Welcome back!");
    },
    [running, setDesk, preferences.presence, setStatus, onNotice]
  );

  useEffect(() => {
    if (!running || !loaded) return;
    const tick = () => {
      setNow(Date.now());
      if (Date.now() >= running.endsAt) stop(true);
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [running, loaded, stop]);

  const start = useCallback(
    (kind: DeskTimer["kind"], minutes: number) => {
      const before = preferences.presence === "focused" || preferences.presence === "away" ? "auto" : preferences.presence;
      setDesk((d) => ({ ...d, timer: { kind, endsAt: Date.now() + minutes * 60_000, before } }), true);
      void setStatus(kind === "focus" ? "focused" : "away");
    },
    [preferences.presence, setDesk, setStatus]
  );

  return { running, left: running ? timeLeft(running.endsAt, now) : null, start, stop };
}

export function TimerPanel({
  kind,
  timer,
  sessions,
  onClose,
}: {
  kind: "focus" | "break";
  timer: ReturnType<typeof useDeskTimer>;
  sessions: number;
  onClose: () => void;
}) {
  const brk = kind === "break";
  const running = timer.running;
  return (
    <Panel title={brk ? "Coffee lounge" : "Focus timer"} onClose={onClose}>
      <p className="text-[13px] text-ink-muted">
        {running
          ? running.kind === "break"
            ? "On a coffee break. The team sees you as Away."
            : "In a focus session. The team sees you as Focused."
          : brk
            ? "Step away for five minutes. The team will see you as Away."
            : "Pick a length for uninterrupted work. The team will see you as Focused."}
      </p>
      <p className="py-5 text-center text-5xl font-light tabular-nums tracking-tight text-ink-strong">
        {timer.left ?? (brk ? "05:00" : "25:00")}
      </p>
      {running ? (
        <button type="button" onClick={() => timer.stop(false)} className={cn(control, "h-9 w-full")}>
          End {running.kind === "break" ? "break" : "session"}
        </button>
      ) : (
        <div className="flex gap-2">
          {(brk ? [5, 15] : [15, 25, 50]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => timer.start(brk ? "break" : "focus", m)}
              className={cn(m === (brk ? 5 : 25) ? primary : control, "h-9 flex-1")}
            >
              {m} min
            </button>
          ))}
        </div>
      )}
      <p className="mt-3 text-[12px] text-ink-dim">
        {sessions} focus {sessions === 1 ? "session" : "sessions"} finished
      </p>
    </Panel>
  );
}

/* ---------- tasks ---------- */

export function TasksPanel({
  desk,
  setDesk,
  onClose,
  onFocus,
}: {
  desk: OfficeDesk;
  setDesk: (change: (d: OfficeDesk) => OfficeDesk) => void;
  onClose: () => void;
  onFocus: () => void;
}) {
  const [text, setText] = useState("");
  const done = desk.tasks.filter((t) => t.done).length;
  return (
    <Panel title="My tasks" onClose={onClose}>
      <p className="mb-3 text-[12px] text-ink-dim">
        {done} of {desk.tasks.length} done · only you see these
      </p>
      <TaskForm text={text} setText={setText} disabled={desk.tasks.length >= MAX_TASKS} onAdd={(t) => setDesk((d) => ({ ...d, tasks: [...d.tasks, { id: newTaskId(), text: t, done: false }] }))} />
      <ul className="mt-3 flex max-h-72 flex-col gap-1 overflow-y-auto">
        {desk.tasks.map((t) => (
          <li key={t.id} className="group flex items-center gap-2.5 rounded-lg px-1 py-1 hover:bg-surface-hover">
            <input
              type="checkbox"
              checked={t.done}
              onChange={() => setDesk((d) => ({ ...d, tasks: d.tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)) }))}
              aria-label={`Done: ${t.text}`}
              className="h-4 w-4 shrink-0 accent-orbit-teal"
            />
            <span className={cn("min-w-0 flex-1 break-words text-[13px]", t.done ? "text-ink-dim line-through" : "text-ink")}>{t.text}</span>
            <button
              type="button"
              onClick={() => setDesk((d) => ({ ...d, tasks: d.tasks.filter((x) => x.id !== t.id) }))}
              className="rounded px-1.5 text-ink-dim opacity-0 transition-opacity hover:text-ink group-hover:opacity-100 focus:opacity-100"
              aria-label={`Remove: ${t.text}`}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onFocus} className={cn(control, "mt-3 flex h-9 w-full items-center justify-center gap-2")}>
        <Timer className="h-3.5 w-3.5" /> Focus timer
      </button>
    </Panel>
  );
}

function TaskForm({ text, setText, onAdd, disabled, label = "Add" }: { text: string; setText: (t: string) => void; onAdd: (t: string) => void; disabled?: boolean; label?: string }) {
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const t = text.trim();
        if (!t) return;
        onAdd(t);
        setText("");
      }}
    >
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_TASK_LENGTH} placeholder="Add a task…" className={field} aria-label="New task" />
      <button type="submit" disabled={disabled || !text.trim()} className={cn(primary, "h-9 shrink-0 px-4")}>
        {label}
      </button>
    </form>
  );
}

/* ---------- a meeting room's notes ---------- */

export function NotesPanel({
  room,
  desk,
  setDesk,
  onClose,
  onChooseChair,
}: {
  room: MeetingRoom;
  desk: OfficeDesk;
  setDesk: (change: (d: OfficeDesk) => OfficeDesk) => void;
  onClose: () => void;
  onChooseChair: () => void;
}) {
  const [task, setTask] = useState("");
  const notes = desk.roomNotes[room.id] ?? "";
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([notes], { type: "text/plain" }));
    a.download = `${room.name}-notes.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
  return (
    <Panel title={`${room.name} · Notes`} onClose={onClose}>
      <p className="mb-3 text-[12px] text-ink-dim">Your own notes for this room. Only you see them.</p>
      <button type="button" onClick={onChooseChair} className={cn(control, "mb-3 flex h-9 w-full items-center justify-center gap-2")}>
        <Armchair className="h-3.5 w-3.5" /> Take a chair here
      </button>
      <textarea
        value={notes}
        onChange={(e) => {
          const value = e.target.value.slice(0, 5000);
          setDesk((d) => ({ ...d, roomNotes: { ...d.roomNotes, [room.id]: value } }));
        }}
        placeholder="Meeting notes…"
        className={cn(field, "h-40 resize-y")}
        aria-label={`${room.name} notes`}
      />
      <div className="mt-3">
        <TaskForm
          text={task}
          setText={setTask}
          label="+ Task"
          disabled={desk.tasks.length >= MAX_TASKS}
          onAdd={(t) => setDesk((d) => ({ ...d, tasks: [...d.tasks, { id: newTaskId(), text: t, done: false }] }))}
        />
      </div>
      <button type="button" onClick={download} disabled={!notes} className={cn(control, "mt-3 h-9 w-full")}>
        Download notes
      </button>
    </Panel>
  );
}

/* ---------- your avatar ---------- */

export function AvatarPanel({
  look,
  onChange,
  onSave,
  onClose,
  saving,
  dirty,
  error,
}: {
  look: AvatarLook;
  onChange: (look: AvatarLook) => void;
  onSave: () => void;
  onClose: () => void;
  saving: boolean;
  dirty: boolean;
  error: string | null;
}) {
  const swatches = (key: "skin" | "hair", options: readonly string[], label: string) => (
    <div className="mt-3">
      <p className="mb-1.5 text-[12px] text-ink-dim">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onChange({ ...look, [key]: c })}
            aria-label={`${label} ${c}`}
            aria-pressed={look[key] === c}
            className={cn("h-7 w-7 rounded-full ring-1 ring-line/20 transition-transform hover:scale-110", look[key] === c && "ring-2 ring-ink-strong ring-offset-2 ring-offset-surface-card")}
            style={{ background: c }}
          />
        ))}
      </div>
    </div>
  );
  return (
    <Panel title="My avatar" onClose={onClose}>
      <p className="text-[12px] text-ink-dim">Everyone in the office sees you like this.</p>
      <div className="mt-3 flex items-center gap-3">
        <select
          value={look.style}
          onChange={(e) => onChange({ ...look, style: Number(e.target.value) })}
          className={cn(field, "flex-1")}
          aria-label="Hairstyle"
        >
          {HAIRSTYLES.map((s, i) => (
            <option key={s} value={i}>
              {s}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-[13px] text-ink">
          <input type="checkbox" checked={look.glasses} onChange={(e) => onChange({ ...look, glasses: e.target.checked })} className="h-4 w-4 accent-orbit-teal" />
          Glasses
        </label>
      </div>
      {swatches("skin", SKIN_TONES, "Skin tone")}
      {swatches("hair", HAIR_COLOURS, "Hair")}
      <Wardrobe look={look} onPick={(outfit) => onChange({ ...look, outfit })} />
      {error && <p className="mt-3 text-[12px] text-orbit-red">{error}</p>}
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={onClose} className={cn(control, "h-9 flex-1")}>
          {dirty ? "Cancel" : "Close"}
        </button>
        <button type="button" onClick={onSave} disabled={!dirty || saving} className={cn(primary, "h-9 flex-1")}>
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </Panel>
  );
}

/* ---------- seats ---------- */

export function SeatsPanel({
  seats,
  selected,
  seated,
  names,
  viewerId,
  onSelect,
  onSit,
  onStand,
  onClose,
}: {
  seats: { seat: WorldSeat; occupiedBy: string | null }[];
  selected: string | null;
  seated: string | null;
  names: Map<string, string>;
  viewerId: string;
  onSelect: (id: string | null) => void;
  onSit: (id: string) => void;
  onStand: () => void;
  onClose: () => void;
}) {
  const areas = new Map<string, { seat: WorldSeat; occupiedBy: string | null }[]>();
  for (const s of seats) {
    const key = s.seat.kind === "desk" ? "Cubicles" : s.seat.kind === "lounge" ? "Lounge" : s.seat.label.split(" · ")[0];
    areas.set(key, [...(areas.get(key) ?? []), s]);
  }
  const chosen = seats.find((s) => s.seat.id === selected);
  const taken = !!chosen?.occupiedBy && chosen.occupiedBy !== viewerId;
  return (
    <Panel title="Seats" onClose={onClose}>
      <p className="mb-3 text-[12px] text-ink-dim">Click a chair in the office, or pick one here.</p>
      <select value={selected ?? ""} onChange={(e) => onSelect(e.target.value || null)} className={field} aria-label="Chair">
        <option value="" disabled>
          Select a chair
        </option>
        {[...areas.entries()].map(([area, list]) => (
          <optgroup key={area} label={`${area} · ${list.filter((s) => !s.occupiedBy).length} free`}>
            {list.map(({ seat, occupiedBy }) => (
              <option key={seat.id} value={seat.id} disabled={!!occupiedBy && seat.id !== seated}>
                {seat.label}
                {occupiedBy ? ` · ${names.get(occupiedBy) ?? "taken"}` : ""}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {taken && <p className="mt-2 text-[12px] text-ink-dim">{names.get(chosen?.occupiedBy ?? "") ?? "Someone"} is sitting there.</p>}
      <button
        type="button"
        disabled={!seated && (!selected || taken)}
        onClick={() => (seated ? onStand() : selected && onSit(selected))}
        className={cn(primary, "mt-3 h-9 w-full")}
      >
        {seated ? "Stand up" : "Sit down"}
      </button>
    </Panel>
  );
}

/* ---------- spaces ---------- */

export function SpacesPanel({
  rooms,
  onGo,
  onNotes,
  onStart,
  cannotStart,
  onLounge,
  onDesk,
  onHr,
  names,
  onClose,
}: {
  rooms: MeetingRoom[];
  onGo: (room: MeetingRoom) => void;
  onNotes: (room: MeetingRoom) => void;
  /** Start a meeting in this room: pick who, then ring them. */
  onStart: (room: MeetingRoom) => void;
  /** Why no meeting can be started now (you're already in a call), or null. */
  cannotStart: string | null;
  onLounge: () => void;
  onDesk: (() => void) | null;
  onHr: () => void;
  names: Map<string, string>;
  onClose: () => void;
}) {
  return (
    <Panel title="Spaces" onClose={onClose}>
      <ul className="flex flex-col gap-2">
        {rooms.map((room) => (
          <li key={room.id} className="rounded-xl bg-surface-control/60 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-medium text-ink-strong">{room.name} Meeting Room</p>
              <span className="text-[11px] text-ink-dim">10 seats</span>
            </div>
            <p className="mt-0.5 truncate text-[12px] text-ink-muted">
              {room.occupantIds.length
                ? `In a call: ${room.occupantIds.map((id) => names.get(id) ?? "someone").join(", ")}`
                : "Free"}
            </p>
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => onGo(room)} className={cn(control, "h-8 flex-1")}>
                Walk there
              </button>
              <button type="button" onClick={() => onNotes(room)} className={cn(control, "h-8 flex-1")}>
                Notes
              </button>
            </div>
            <button
              type="button"
              onClick={() => onStart(room)}
              disabled={!!cannotStart || room.occupantIds.length > 0}
              title={cannotStart ?? (room.occupantIds.length > 0 ? "A meeting is running here" : undefined)}
              className={cn(primary, "mt-2 flex h-8 w-full items-center justify-center gap-1.5")}
            >
              <Phone className="h-3.5 w-3.5" /> Start meeting here
            </button>
          </li>
        ))}
        <li>
          <button type="button" onClick={onHr} className={cn(control, "flex h-9 w-full items-center justify-center gap-2")}>
            <Briefcase className="h-3.5 w-3.5" /> HR office · Leave
          </button>
        </li>
        <li className="flex gap-2">
          {onDesk && (
            <button type="button" onClick={onDesk} className={cn(control, "flex h-9 flex-1 items-center justify-center gap-2")}>
              <Armchair className="h-3.5 w-3.5" /> My desk
            </button>
          )}
          <button type="button" onClick={onLounge} className={cn(control, "flex h-9 flex-1 items-center justify-center gap-2")}>
            <Coffee className="h-3.5 w-3.5" /> Coffee lounge
          </button>
        </li>
      </ul>
    </Panel>
  );
}

/* ---------- starting a meeting ---------- */

/** How many people a meeting can ring in besides you: the rest of a room's chairs. */
export const MAX_MEETING_INVITES = 9;

export function MeetingPanel({
  room,
  people,
  error,
  onStart,
  onClose,
}: {
  room: MeetingRoom;
  /** Everyone but you, in the order to list them. */
  people: { id: string; name: string; presence: Presence; quiet: boolean }[];
  /** Why the meeting can't start now, if it can't. */
  error: string | null;
  /** Ring the picked people, the first one first. */
  onStart: (ids: string[]) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_MEETING_INVITES ? p : [...p, id]));
  const reachable = people.filter((p) => p.presence !== "offline");
  const away = people.filter((p) => p.presence === "offline");
  const row = (p: (typeof people)[number], disabled: boolean) => (
    <li key={p.id}>
      <label className={cn("flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px]", disabled ? "text-ink-dim" : "cursor-pointer text-ink hover:bg-surface-hover")}>
        <input type="checkbox" checked={picked.includes(p.id)} disabled={disabled} onChange={() => toggle(p.id)} className="h-4 w-4 accent-violet-600" />
        <span className={cn("h-2 w-2 shrink-0 rounded-full", presenceTone(p.presence))} />
        <span className="min-w-0 flex-1 truncate">{p.name}</span>
        {p.presence === "in-call" && <span className="text-[11px] text-ink-dim">in a call</span>}
        {p.quiet && p.presence !== "in-call" && !disabled && <span className="text-[11px] text-ink-dim">do not disturb</span>}
      </label>
    </li>
  );
  return (
    <Panel title={`Meeting in ${room.name}`} onClose={onClose}>
      <p className="mb-3 text-[12px] text-ink-dim">
        Pick who to invite. The first person you tick is rung first; once someone picks up, everyone else is rung in, and you all meet round the {room.name} table.
      </p>
      {reachable.length === 0 ? (
        <p className="text-[13px] text-ink-muted">Nobody else is in right now.</p>
      ) : (
        <ul className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">{reachable.map((p) => row(p, false))}</ul>
      )}
      {away.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer list-none text-[12px] text-ink-dim hover:text-ink">Not in · {away.length}</summary>
          <ul className="mt-1 flex flex-col gap-0.5">{away.map((p) => row(p, true))}</ul>
        </details>
      )}
      {picked.length >= MAX_MEETING_INVITES && <p className="mt-2 text-[12px] text-ink-dim">That fills the room&apos;s chairs.</p>}
      {error && <p className="mt-2 text-[12px] text-orbit-red">{error}</p>}
      <button
        type="button"
        disabled={picked.length === 0 || !!error}
        onClick={() => onStart(picked)}
        className={cn(primary, "mt-3 flex h-9 w-full items-center justify-center gap-1.5")}
      >
        <Phone className="h-3.5 w-3.5" />
        {picked.length === 0 ? "Pick someone to invite" : `Start meeting · ${picked.length + 1} people`}
      </button>
    </Panel>
  );
}

/* ---------- people ---------- */

export function PeopleList({
  ids,
  people,
  selectedId,
  onSelect,
  viewerId,
}: {
  ids: string[];
  people: Map<string, { name: string; presence: Presence }>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  viewerId: string;
}) {
  return (
    <ul className="mt-1.5 flex flex-col gap-0.5">
      {ids.map((id) => {
        const p = people.get(id);
        if (!p) return null;
        return (
          <li key={id}>
            <button
              type="button"
              onClick={() => onSelect(id)}
              aria-pressed={id === selectedId}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] transition-colors hover:bg-surface-hover",
                id === selectedId ? "bg-surface-control text-ink-strong" : "text-ink"
              )}
            >
              <span className={cn("h-2 w-2 shrink-0 rounded-full", presenceTone(p.presence))} />
              <span className="truncate">{p.name}</span>
              {id === viewerId && <span className="text-[11px] text-ink-dim">you</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- the wardrobe ---------- */

function Wardrobe({ look, onPick }: { look: AvatarLook; onPick: (id: number) => void }) {
  const current = outfitById(look.outfit);
  return (
    <div className="mt-4">
      <p className="mb-1.5 text-[12px] text-ink-dim">
        Outfit · <span className="text-ink">{String(current.id).padStart(2, "0")} – {current.name}</span>
      </p>
      <div className="flex max-h-72 flex-col gap-3 overflow-y-auto pr-1">
        {OUTFIT_COLLECTIONS.map((collection) => (
          <div key={collection}>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-dim">{collection}</p>
            <div className="grid grid-cols-5 gap-1.5">
              {OUTFITS.filter((o) => o.collection === collection).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onPick(o.id)}
                  aria-pressed={look.outfit === o.id}
                  aria-label={`${o.id} – ${o.name}`}
                  title={`${o.id} – ${o.name}`}
                  className={cn(
                    "flex flex-col items-center rounded-lg bg-[#cdbfe8] pt-1 transition-transform hover:scale-105",
                    look.outfit === o.id ? "ring-2 ring-ink-strong ring-offset-2 ring-offset-surface-card" : "ring-1 ring-line/10"
                  )}
                >
                  <OutfitFigure outfit={o} skin={look.skin} hair={look.hair} />
                  <span className="pb-0.5 text-[9px] font-semibold tabular-nums text-[#2a1f3d]">{String(o.id).padStart(2, "0")}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A small flat figure in the outfit's colours, for the picker. The office draws the real thing in 3D. */
export function OutfitFigure({ outfit: o, skin, hair }: { outfit: Outfit; skin: string; hair: string }) {
  const torso = o.bare ? skin : o.top;
  const sleeves = o.bare ? skin : o.sleeves ?? o.top;
  const legs = o.cut === "trousers" ? o.bottom : skin;
  const hem = o.cut === "skirt" ? 44 : o.cut === "midi" ? 50 : 57;
  return (
    <svg viewBox="0 0 40 60" className="h-12 w-8" aria-hidden="true">
      {/* legs and shoes */}
      <rect x="14" y="40" width="5" height="15" rx="2" fill={legs} />
      <rect x="21" y="40" width="5" height="15" rx="2" fill={legs} />
      <ellipse cx="16" cy="56" rx="4" ry="2.2" fill={o.shoes} />
      <ellipse cx="24" cy="56" rx="4" ry="2.2" fill={o.shoes} />
      {/* skirt, midi or gown */}
      {o.cut !== "trousers" && <path d={`M12.5 38 L27.5 38 L${o.cut === "gown" ? 32 : 30} ${hem} L${o.cut === "gown" ? 8 : 10} ${hem} Z`} fill={o.bottom} />}
      {/* arms */}
      <rect x="7" y="25" width="5" height="13" rx="2.5" fill={sleeves} />
      <rect x="28" y="25" width="5" height="13" rx="2.5" fill={sleeves} />
      <circle cx="9.5" cy="39" r="2.3" fill={skin} />
      <circle cx="30.5" cy="39" r="2.3" fill={skin} />
      {o.trim && (
        <>
          <rect x="7" y="35" width="5" height="1.6" fill={o.trim} />
          <rect x="28" y="35" width="5" height="1.6" fill={o.trim} />
        </>
      )}
      {o.cuffs && (
        <>
          <rect x="7" y="34.5" width="5" height="2.4" fill={o.cuffs[0]} />
          <rect x="28" y="34.5" width="5" height="2.4" fill={o.cuffs[0]} />
        </>
      )}
      {/* body */}
      <rect x="11.5" y="23.5" width="17" height="17" rx="5" fill={torso} />
      {o.inner && <path d="M17 24 L23 24 L21.5 36 L18.5 36 Z" fill={o.inner} />}
      {o.stripes && [27, 30.5, 34, 37.5].map((y) => <rect key={y} x="11.5" y={y} width="17" height="1.4" fill={o.stripes} />)}
      {o.tie && <rect x="19.2" y="25" width="1.6" height="9" fill={o.tie} />}
      {o.logo && <circle cx="20" cy="29" r="1.8" fill={o.logo} />}
      {o.belt && <rect x="11.5" y="37.5" width="17" height="1.8" fill={o.belt} />}
      {o.beadBelt && <rect x="11.5" y="37" width="17" height="2.6" fill={o.beadBelt[0]} />}
      {o.beads && <path d="M13 24 Q20 32 27 24 L25 23.5 Q20 28 15 23.5 Z" fill={o.beads[0]} stroke={o.beads[1]} strokeWidth="0.8" />}
      {o.scarf && <path d="M15 23.5 Q20 27 25 23.5 L22 30 L20 29 Z" fill={o.scarf} />}
      {o.shoulders && <path d="M11 24.5 Q20 30 29 24.5 L29 27 Q20 32 11 27 Z" fill={o.shoulders} />}
      {/* head and hair */}
      <ellipse cx="20" cy="13" rx="9.5" ry="9.5" fill={skin} />
      <path d="M10.5 12 Q11 3 20 3 Q29 3 29.5 12 Q25 7 20 7.5 Q14 7 10.5 12 Z" fill={hair} />
      <circle cx="16.5" cy="14" r="1.1" fill="#25182a" />
      <circle cx="23.5" cy="14" r="1.1" fill="#25182a" />
      {o.hat?.kind === "isicholo" && (
        <>
          <path d="M8 2 L32 2 L28 8 L12 8 Z" fill={o.hat.colour} />
          {o.hat.band && <rect x="12" y="6.5" width="16" height="1.6" fill={o.hat.band} />}
        </>
      )}
      {o.hat?.kind === "beanie" && <path d="M10.5 10 Q11 2 20 2 Q29 2 29.5 10 Z" fill={o.hat.colour} />}
      {o.hat?.kind === "fur" && <rect x="10" y="6.5" width="20" height="3.2" rx="1.6" fill={o.hat.colour} />}
      {o.hat?.kind === "headband" && <path d="M11 8 Q20 1.5 29 8" stroke={o.hat.colour} strokeWidth="1.6" fill="none" />}
    </svg>
  );
}

/* ---------- minutes ---------- */

export function MinutesPanel({ desk, openId, onOpen, onClose }: { desk: OfficeDesk; openId: string | null; onOpen: (id: string) => void; onClose: () => void }) {
  const current = desk.minutes.find((m) => m.id === openId) ?? desk.minutes[0] ?? null;
  const bullets = (items: string[], empty: string) =>
    items.length ? (
      <ul className="ml-4 list-disc space-y-1 text-[13px] text-ink marker:text-ink-dim">
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    ) : (
      <p className="text-[12px] text-ink-dim">{empty}</p>
    );
  const copy = () => {
    if (!current) return;
    const text = [
      `${current.room} · ${minutesWhen(current)}`,
      `Attendees: ${current.attendees.join(", ")}`,
      "",
      "Notes",
      ...current.points.map((p) => `• ${p}`),
      "",
      "Action items",
      ...current.actions.map((a) => `• ${a}`),
    ].join("\n");
    void navigator.clipboard?.writeText(text);
  };
  return (
    <Panel title="Meeting minutes" onClose={onClose}>
      {!current ? (
        <p className="text-[13px] text-ink-muted">
          After each call you take here, its minutes appear: who was there, what you wrote in the room&apos;s notes, and the tasks you added. Only you see them.
        </p>
      ) : (
        <>
          {desk.minutes.length > 1 && (
            <select value={current.id} onChange={(e) => onOpen(e.target.value)} className={cn(field, "mb-3")} aria-label="Which call">
              {desk.minutes.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.room} · {minutesWhen(m)}
                </option>
              ))}
            </select>
          )}
          <p className="text-[13px] font-medium text-ink-strong">{current.room}</p>
          <p className="mb-3 text-[12px] text-ink-dim">{minutesWhen(current)}</p>
          <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-dim">Attendees</h3>
          {bullets(current.attendees, "Just you.")}
          <h3 className="mb-1 mt-3 text-[11px] font-semibold uppercase tracking-wider text-ink-dim">Notes</h3>
          {bullets(current.points, "Nothing was written in the room's notes during this call.")}
          <h3 className="mb-1 mt-3 text-[11px] font-semibold uppercase tracking-wider text-ink-dim">Action items</h3>
          {bullets(current.actions, "No tasks were added during this call.")}
          <button type="button" onClick={copy} className={cn(control, "mt-4 h-9 w-full")}>
            Copy minutes
          </button>
          <p className="mt-2 text-[11px] text-ink-dim">A call that was transcribed also gets an AI recap from the call window.</p>
        </>
      )}
    </Panel>
  );
}
