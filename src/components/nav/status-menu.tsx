"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Gauge, Plane, UserRound } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { usePreferences } from "@/hooks/use-preferences";
import { useNow } from "@/hooks/use-now";
import { UserAvatar } from "@/components/ui/user-avatar";
import { GlassSurface } from "@/components/ui/glass-surface";
import {
  CHOSEN_STATUSES,
  CHOSEN_STATUS_LABEL,
  MAX_STATUS_MESSAGE_LENGTH,
  presenceLabel,
  presenceOfMember,
  presenceTone,
  statusExpiry,
  statusMessageOf,
  type ChosenStatus,
} from "@/lib/members/presence";
import { setPresenceMode, setStatusMessage } from "@/lib/queries/status";
import { cn } from "@/lib/utils/classnames";
import type { PresenceMode } from "@/types/preferences";

/* ------------------------------------------------------------------ */
/*  Status menu                                                        */
/*                                                                     */
/*  The avatar in the top-right corner, now wearing your presence dot  */
/*  and opening onto how you want to be seen: a status, a line about   */
/*  where you are, and the way to your profile. The same place Teams   */
/*  puts it, because it is the place people look for it.               */
/*                                                                     */
/*  The dot is the resolved presence — what colleagues see — not the   */
/*  choice. Somebody who picked Available and is in a call sees red,   */
/*  which is the truth about how they look right now.                  */
/* ------------------------------------------------------------------ */

type ClearAfter = "never" | "1h" | "4h" | "today" | "week";

const CLEAR_AFTER: { value: ClearAfter; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "1h", label: "1 hour" },
  { value: "4h", label: "4 hours" },
  { value: "week", label: "This week" },
  { value: "never", label: "Never" },
];

/** What each chosen status adds, in a few words. */
const STATUS_HINT: Partial<Record<ChosenStatus, string>> = {
  dnd: "No pushes, chimes or ringing",
  offline: "Look offline while you work",
  focused: "Heads down, still reachable",
};

export function StatusMenu({ className }: { className?: string }) {
  const { user } = useAuth();
  const { preferences } = usePreferences();
  const now = useNow();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const current = statusMessageOf(user ?? {}, now);
  const [text, setText] = useState("");
  const [clearAfter, setClearAfter] = useState<ClearAfter>("today");
  const [outOfOffice, setOutOfOffice] = useState(false);

  /* Opening starts from what is set now, not from an abandoned edit. */
  useEffect(() => {
    if (!open) return;
    setText(current?.text ?? "");
    setOutOfOffice(current?.outOfOffice ?? false);
    setClearAfter(user?.statusMessage?.expiresAt ? "today" : current ? "never" : "today");
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on opening
  }, [open]);

  /* Click-away and Escape, bound only while open — the Messages menu's
     arrangement, so the two menus beside each other behave alike. */
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!user) return null;

  const presence = presenceOfMember(user, now);
  const mode = preferences.presence;

  const choose = async (next: PresenceMode) => {
    if (next === mode) return;
    setError(null);
    try {
      await setPresenceMode(user.id, preferences, next);
    } catch (err) {
      console.error("[StatusMenu] Could not set status:", err);
      setError("Could not change your status. Try again.");
    }
  };

  const saveMessage = async (clear = false) => {
    setSaving(true);
    setError(null);
    try {
      await setStatusMessage(
        user.id,
        clear || (!text.trim() && !outOfOffice)
          ? null
          : { text, expiresAtMs: statusExpiry(clearAfter), outOfOffice }
      );
      if (clear) {
        setText("");
        setOutOfOffice(false);
      }
    } catch (err) {
      console.error("[StatusMenu] Could not save status message:", err);
      setError("Could not save your status message. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const options: { value: PresenceMode; label: string; hint?: string; tone?: string }[] = [
    { value: "auto", label: "Automatic", hint: "Follows your activity and calls" },
    ...CHOSEN_STATUSES.map((status) => ({
      value: status as PresenceMode,
      label: CHOSEN_STATUS_LABEL[status],
      hint: STATUS_HINT[status],
      tone: presenceTone(status === "available" ? "available" : status),
    })),
  ];

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <button
        type="button"
        data-tour="profile"
        onClick={() => setOpen((was) => !was)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Your status: ${presenceLabel(presence)}. Change status or open your profile`}
        title={presenceLabel(presence)}
        className="relative block rounded-full transition-transform duration-300 hover:-translate-y-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-base"
      >
        {/* Round, not the avatar's usual rounded square: it sits at the end
            of the pill-shaped header and has to follow its curve. */}
        <UserAvatar
          photoURL={user.photoURL}
          name={user.name ?? ""}
          size="md"
          className="rounded-full [&>div]:rounded-full"
        />
        <span
          aria-hidden
          className={cn(
            "absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-surface-card",
            presenceTone(presence)
          )}
        />
      </button>

      {open && (
        <GlassSurface
          fallback="bg-surface-card backdrop-blur-xl"
          weight="overlay"
          role="dialog"
          aria-label="Your status"
          className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-line/[0.06] shadow-raised ring-1 ring-line/5"
        >
          <div className="flex items-center gap-3 border-b border-line/[0.04] px-4 py-3">
            <UserAvatar photoURL={user.photoURL} name={user.name ?? ""} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-ink">{user.name}</p>
              <p className="flex items-center gap-1.5 text-[12px] text-ink-dim">
                <span className={cn("h-2 w-2 rounded-full", presenceTone(presence))} aria-hidden />
                {presenceLabel(presence)}
                {current?.outOfOffice && (
                  <span className="text-orbit-violet">· Out of office</span>
                )}
              </p>
            </div>
          </div>

          <ul role="radiogroup" aria-label="Status" className="p-1.5">
            {options.map((option) => {
              const selected = mode === option.value;
              return (
                <li key={option.value}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => void choose(option.value)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left transition-colors",
                      selected ? "bg-surface-control" : "hover:bg-surface-hover"
                    )}
                  >
                    {option.tone ? (
                      <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", option.tone)} aria-hidden />
                    ) : (
                      <Gauge className="h-3 w-3 shrink-0 text-ink-dim" aria-hidden />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] text-ink">{option.label}</span>
                      {option.hint && (
                        <span className="block truncate text-[11px] text-ink-dim">{option.hint}</span>
                      )}
                    </span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveMessage();
            }}
            className="space-y-2 border-t border-line/[0.04] px-4 py-3"
          >
            <label htmlFor="status-message" className="block text-[12px] text-ink-dim">
              Status message
            </label>
            <input
              id="status-message"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={MAX_STATUS_MESSAGE_LENGTH}
              placeholder="On site with a client until 3"
              className="w-full rounded-lg bg-surface-control px-2.5 py-2 text-[13px] text-ink ring-1 ring-inset ring-line/[0.06] placeholder:text-ink-dim focus-visible:outline-none focus-visible:ring-line/[0.16]"
            />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <label className="flex items-center gap-1.5 text-[12px] text-ink-dim">
                Clear after
                <select
                  value={clearAfter}
                  onChange={(e) => setClearAfter(e.target.value as ClearAfter)}
                  className="rounded-md bg-surface-control px-1.5 py-1 text-[12px] text-ink ring-1 ring-inset ring-line/[0.06] focus-visible:outline-none"
                >
                  {CLEAR_AFTER.map((choice) => (
                    <option key={choice.value} value={choice.value}>
                      {choice.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1.5 text-[12px] text-ink-dim">
                <input
                  type="checkbox"
                  checked={outOfOffice}
                  onChange={(e) => setOutOfOffice(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[rgb(var(--orbit-violet))]"
                />
                <Plane className="h-3 w-3" aria-hidden />
                Out of office
              </label>
            </div>
            {error && <p className="text-[12px] text-orbit-red">{error}</p>}
            <div className="flex justify-end gap-1.5 pt-1">
              {current && (
                <button
                  type="button"
                  onClick={() => void saveMessage(true)}
                  disabled={saving}
                  className="rounded-md px-2.5 py-1 text-[12px] text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-40"
                >
                  Clear
                </button>
              )}
              <button
                type="submit"
                disabled={saving || (!text.trim() && !outOfOffice && !current)}
                className="rounded-md bg-ink px-2.5 py-1 text-[12px] font-medium text-on-ink transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </form>

          <Link
            href="/profile"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 border-t border-line/[0.04] px-4 py-2.5 text-[12px] text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <UserRound className="h-3.5 w-3.5" aria-hidden />
            View your profile
          </Link>
        </GlassSurface>
      )}
    </div>
  );
}
