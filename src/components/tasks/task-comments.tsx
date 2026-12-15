"use client";

import { useMemo, useRef, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Pencil, Trash2 } from "lucide-react";
import type { Task, TaskNote } from "@/types/task";
import type { Member } from "@/types/member";
import { addTaskNoteAction, deleteTaskNoteAction, editTaskNoteAction } from "@/app/actions/tasks";
import { recordTelemetryAction } from "@/app/actions/telemetry";
import { mentionQueryAt, splitMentions } from "@/lib/tasks/checklist";
import { UserAvatar } from "@/components/ui/user-avatar";
import { cn } from "@/lib/utils/classnames";

/* ------------------------------------------------------------------ */
/*  Task comments                                                      */
/*                                                                     */
/*  The conversation about one task, kept with the task instead of     */
/*  lost in a chat. Stored in the task's existing `taskNotes`, so      */
/*  every note written before this is a comment now.                   */
/*                                                                     */
/*  Typing "@" suggests people; the server reads mentions from the     */
/*  text itself and notifies them, plus the task's assignees.          */
/* ------------------------------------------------------------------ */

/** Matches the server's MAX_NOTE_LENGTH. */
const MAX_COMMENT = 5000;

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (typeof (value as { toDate?: unknown }).toDate === "function") return (value as { toDate: () => Date }).toDate();
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? null : date;
}

interface TaskCommentsProps {
  task: Task;
  members: Member[];
  currentUserId: string;
  orgId: string;
  projectId: string;
}

export function TaskComments({ task, members, currentUserId, orgId, projectId }: TaskCommentsProps) {
  const isOwner = members.find((m) => m.id === currentUserId)?.role === "OWNER";
  const people = useMemo(() => members.map((m) => ({ id: m.id, name: m.name })), [members]);
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const comments = useMemo(
    () =>
      (task.taskNotes ?? [])
        .slice()
        .sort((a, b) => (toDate(a.createdAt)?.getTime() ?? 0) - (toDate(b.createdAt)?.getTime() ?? 0)),
    [task.taskNotes]
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const remove = async (note: TaskNote) => {
    if (!window.confirm("Delete this comment? This can't be undone.")) return;
    setError(null);
    const result = await deleteTaskNoteAction({ taskId: task.id, noteId: note.id });
    if (!result.success) setError(result.error ?? "Could not delete the comment.");
  };

  return (
    <div className="mb-8" onClick={(e) => e.stopPropagation()}>
      <h4 className="mb-4 text-[12px] text-ink-dim">
        Comments
        {comments.length > 0 && (
          <span className="ml-2 font-mono text-[11px] tabular-nums text-ink-faint">{comments.length}</span>
        )}
      </h4>

      {comments.length > 0 && (
        <ul className="mb-4 space-y-4">
          {comments.map((note) => {
            const author = memberById.get(note.createdBy);
            const created = toDate(note.createdAt);
            const mine = note.createdBy === currentUserId;
            return (
              <li key={note.id} className="group/comment flex gap-3">
                <UserAvatar photoURL={author?.photoURL} name={author?.name ?? "Unknown"} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[12px] font-medium text-ink">{author?.name ?? "Former member"}</span>
                    {created && (
                      <time
                        dateTime={created.toISOString()}
                        title={created.toLocaleString()}
                        className="text-[11px] text-ink-dim"
                      >
                        {formatDistanceToNow(created, { addSuffix: true })}
                      </time>
                    )}
                    {note.editedAt && <span className="text-[11px] text-ink-faint">edited</span>}
                    {(mine || isOwner) && editingId !== note.id && (
                      <span className="ml-auto flex items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover/comment:opacity-100">
                        {mine && (
                          <button
                            type="button"
                            onClick={() => setEditingId(note.id)}
                            aria-label="Edit comment"
                            className="rounded p-1 text-ink-faint transition-colors hover:text-ink"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => remove(note)}
                          aria-label="Delete comment"
                          className="rounded p-1 text-ink-faint transition-colors hover:text-orbit-red"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    )}
                  </div>

                  {editingId === note.id ? (
                    <CommentComposer
                      key={`edit-${note.id}`}
                      people={people}
                      members={members}
                      initial={note.content}
                      submitLabel="Save"
                      onCancel={() => setEditingId(null)}
                      onSubmit={async (text) => {
                        const result = await editTaskNoteAction({ taskId: task.id, noteId: note.id, content: text });
                        if (result.success) setEditingId(null);
                        return result;
                      }}
                    />
                  ) : (
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] font-light leading-relaxed text-ink-muted">
                      {splitMentions(note.content, people).map((piece, i) =>
                        piece.mention ? (
                          <span key={i} className="font-medium text-orbit-amber">
                            {piece.text}
                          </span>
                        ) : (
                          <span key={i}>{piece.text}</span>
                        )
                      )}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <CommentComposer
        people={people}
        members={members}
        initial=""
        placeholder={comments.length === 0 ? "Start the conversation. Type @ to mention someone" : "Reply. Type @ to mention someone"}
        submitLabel="Comment"
        onSubmit={async (text) => {
          const result = await addTaskNoteAction({ taskId: task.id, content: text });
          if (result.success) {
            recordTelemetryAction({
              eventType: "NOTE_ADDED",
              orgId,
              projectId,
              actor: { uid: currentUserId, name: memberById.get(currentUserId)?.name ?? "Unknown" },
              metadata: { taskTitle: task.title, content: text },
            }).catch((err) => console.error("[Telemetry Error]:", err));
          }
          return result;
        }}
      />

      {error && <p className="mt-2 text-[11px] text-orbit-red">{error}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Composer with @ suggestions                                        */
/* ------------------------------------------------------------------ */

function CommentComposer({
  people,
  members,
  initial,
  placeholder,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  people: { id: string; name: string }[];
  members: Member[];
  initial: string;
  placeholder?: string;
  submitLabel: string;
  onSubmit: (text: string) => Promise<{ success: boolean; error?: string }>;
  onCancel?: () => void;
}) {
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mention, setMention] = useState<{ query: string; start: number } | null>(null);
  const [highlight, setHighlight] = useState(0);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  const suggestions = useMemo(() => {
    if (!mention) return [];
    const q = mention.query.trim().toLowerCase();
    return people
      .filter((p) => p.name && (!q || p.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)) || p.name.toLowerCase().startsWith(q)))
      .slice(0, 5);
  }, [mention, people]);

  const readCaret = (value: string) => {
    const caret = boxRef.current?.selectionStart ?? value.length;
    setMention(mentionQueryAt(value, caret));
    setHighlight(0);
  };

  const pick = (person: { id: string; name: string }) => {
    if (!mention) return;
    const caret = boxRef.current?.selectionStart ?? text.length;
    const insert = `@${person.name} `;
    const next = text.slice(0, mention.start) + insert + text.slice(caret);
    setText(next);
    setMention(null);
    const at = mention.start + insert.length;
    requestAnimationFrame(() => {
      boxRef.current?.focus();
      boxRef.current?.setSelectionRange(at, at);
    });
  };

  const submit = async () => {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    setError(null);
    const result = await onSubmit(value);
    setBusy(false);
    if (result.success) {
      if (!onCancel) setText("");
    } else {
      setError(result.error ?? "Could not post the comment.");
    }
  };

  const open = suggestions.length > 0;

  return (
    <div className="relative mt-1">
      <textarea
        ref={boxRef}
        value={text}
        rows={onCancel ? 3 : 2}
        maxLength={MAX_COMMENT}
        placeholder={placeholder}
        aria-label={submitLabel === "Save" ? "Edit comment" : "Write a comment"}
        onChange={(e) => {
          setText(e.target.value);
          readCaret(e.target.value);
        }}
        onClick={(e) => readCaret(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (open) {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHighlight((h) => (h + 1) % suggestions.length);
              return;
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setHighlight((h) => (h - 1 + suggestions.length) % suggestions.length);
              return;
            }
            if (e.key === "Enter" || e.key === "Tab") {
              e.preventDefault();
              pick(suggestions[highlight]);
              return;
            }
            if (e.key === "Escape") {
              e.preventDefault();
              setMention(null);
              return;
            }
          }
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
          if (e.key === "Escape" && onCancel) onCancel();
        }}
        className="w-full resize-none rounded-lg border border-line/[0.06] bg-surface-card px-3 py-2 text-[13px] font-light text-ink placeholder:text-ink-faint focus:border-line/[0.16] focus:outline-none"
      />

      {open && (
        <ul
          role="listbox"
          aria-label="Mention someone"
          className="absolute left-0 top-full z-30 mt-1 w-64 overflow-hidden rounded-lg border border-line/[0.08] bg-surface-sunken p-1 shadow-raised"
        >
          {suggestions.map((person, i) => {
            const member = members.find((m) => m.id === person.id);
            return (
              <li key={person.id} role="option" aria-selected={i === highlight}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pick(person);
                  }}
                  onMouseEnter={() => setHighlight(i)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] transition-colors",
                    i === highlight ? "bg-surface-control text-ink" : "text-ink-muted"
                  )}
                >
                  <UserAvatar photoURL={member?.photoURL} name={person.name} size="sm" />
                  <span className="truncate">{person.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-1.5 flex items-center justify-between gap-3">
        <span className="text-[11px] text-ink-faint">Enter to send · Shift+Enter for a new line</span>
        <div className="flex items-center gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-md px-3 py-1 text-[12px] text-ink-dim transition-colors hover:text-ink"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={!text.trim() || busy}
            className="rounded-md bg-surface-control px-3 py-1 text-[12px] font-medium text-ink transition-colors hover:bg-surface-hover disabled:opacity-40"
          >
            {busy ? "Sending…" : submitLabel}
          </button>
        </div>
      </div>
      {error && <p className="mt-1 text-[11px] text-orbit-red">{error}</p>}
    </div>
  );
}
