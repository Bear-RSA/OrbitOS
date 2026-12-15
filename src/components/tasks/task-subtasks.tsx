"use client";

import { useEffect, useState } from "react";
import { Check, Plus, X } from "lucide-react";
import type { Task } from "@/types/task";
import {
  addSubtaskAction,
  removeSubtaskAction,
  renameSubtaskAction,
  setSubtaskDoneAction,
} from "@/app/actions/tasks";
import { MAX_SUBTASKS, MAX_SUBTASK_TITLE, subtaskProgress } from "@/lib/tasks/checklist";
import { cn } from "@/lib/utils/classnames";

/* ------------------------------------------------------------------ */
/*  Subtasks                                                           */
/*                                                                     */
/*  A checklist inside one task. Ticks show at once and are written    */
/*  behind; the task's live subscription brings the saved state back,  */
/*  which replaces the optimistic one.                                 */
/* ------------------------------------------------------------------ */

export function TaskSubtasks({ task }: { task: Task }) {
  const subtasks = task.subtasks ?? [];
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [error, setError] = useState<string | null>(null);

  // A fresh snapshot is the truth; drop optimistic ticks it has caught up with.
  useEffect(() => {
    setPending((prev) => {
      const ids = Object.keys(prev);
      if (ids.length === 0) return prev;
      const saved = task.subtasks ?? [];
      const next: Record<string, boolean> = {};
      for (const id of ids) {
        const row = saved.find((s) => s.id === id);
        if (row && row.done !== prev[id]) next[id] = prev[id];
      }
      return Object.keys(next).length === ids.length ? prev : next;
    });
  }, [task.subtasks]);

  const shown = subtasks.map((s) => (s.id in pending ? { ...s, done: pending[s.id] } : s));
  const progress = subtaskProgress(shown);
  const full = subtasks.length >= MAX_SUBTASKS;

  const run = async (work: Promise<{ success: boolean; error?: string }>) => {
    setError(null);
    const result = await work;
    if (!result.success) setError(result.error ?? "Something went wrong. Try again.");
    return result.success;
  };

  const toggle = async (id: string, done: boolean) => {
    setPending((prev) => ({ ...prev, [id]: done }));
    const ok = await run(setSubtaskDoneAction({ taskId: task.id, subtaskId: id, done }));
    if (!ok) setPending(({ [id]: _dropped, ...rest }) => rest);
  };

  const add = async () => {
    const title = draft.trim();
    if (!title || adding) return;
    setAdding(true);
    const ok = await run(addSubtaskAction({ taskId: task.id, title }));
    setAdding(false);
    if (ok) setDraft("");
  };

  const saveRename = async (id: string) => {
    const title = editText.trim();
    const before = subtasks.find((s) => s.id === id)?.title;
    setEditingId(null);
    if (!title || title === before) return;
    await run(renameSubtaskAction({ taskId: task.id, subtaskId: id, title }));
  };

  return (
    <div className="mb-8" onClick={(e) => e.stopPropagation()}>
      <div className="mb-3 flex items-center gap-3">
        <h4 className="text-[12px] text-ink-dim">Subtasks</h4>
        {progress && (
          <>
            <span className="font-mono text-[11px] tabular-nums text-ink-dim">
              {progress.done}/{progress.total}
            </span>
            <div className="h-1 w-24 overflow-hidden rounded-full bg-surface-control" aria-hidden>
              <div
                className="h-full rounded-full bg-orbit-green transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                style={{ width: `${(progress.done / progress.total) * 100}%` }}
              />
            </div>
          </>
        )}
      </div>

      {shown.length > 0 && (
        <ul className="mb-2 space-y-0.5">
          {shown.map((sub) => (
            <li
              key={sub.id}
              className="group/sub flex items-center gap-2.5 rounded-md px-1.5 py-1 transition-colors hover:bg-surface-card"
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={sub.done}
                aria-label={sub.done ? `Mark "${sub.title}" not done` : `Mark "${sub.title}" done`}
                onClick={() => toggle(sub.id, !sub.done)}
                className={cn(
                  "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors duration-200",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                  sub.done
                    ? "border-orbit-green bg-orbit-green"
                    : "border-line/[0.14] bg-surface-card hover:border-line/[0.3]"
                )}
              >
                {sub.done && <Check className="h-3 w-3 stroke-[3] text-background" />}
              </button>

              {editingId === sub.id ? (
                <input
                  autoFocus
                  value={editText}
                  maxLength={MAX_SUBTASK_TITLE}
                  onChange={(e) => setEditText(e.target.value)}
                  onBlur={() => saveRename(sub.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") saveRename(sub.id);
                    if (e.key === "Escape") setEditingId(null);
                  }}
                  aria-label="Subtask title"
                  className="min-w-0 flex-1 rounded border border-line/[0.12] bg-surface-card px-1.5 py-0.5 text-[12px] text-ink focus:border-line/[0.2] focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(sub.id);
                    setEditText(sub.title);
                  }}
                  title="Click to rename"
                  className={cn(
                    "min-w-0 flex-1 break-words text-left text-[12px] transition-colors",
                    sub.done ? "text-ink-dim line-through decoration-line/20" : "text-ink-muted hover:text-ink"
                  )}
                >
                  {sub.title}
                </button>
              )}

              <button
                type="button"
                onClick={() => run(removeSubtaskAction({ taskId: task.id, subtaskId: sub.id }))}
                aria-label={`Remove "${sub.title}"`}
                className="shrink-0 rounded p-0.5 text-ink-faint opacity-0 transition-opacity hover:text-orbit-red focus-visible:opacity-100 group-hover/sub:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {!full && (
        <div className="flex items-center gap-2.5 px-1.5">
          <Plus className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden />
          <input
            value={draft}
            maxLength={MAX_SUBTASK_TITLE}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            disabled={adding}
            placeholder={shown.length === 0 ? "Break this task into steps" : "Add a subtask"}
            aria-label="Add a subtask"
            className="min-w-0 flex-1 bg-transparent py-1 text-[12px] text-ink placeholder:text-ink-faint focus:outline-none disabled:opacity-50"
          />
        </div>
      )}

      {error && <p className="mt-2 px-1.5 text-[11px] text-orbit-red">{error}</p>}
    </div>
  );
}
