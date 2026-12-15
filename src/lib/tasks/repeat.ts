import type { RepeatEvery, TaskRepeat } from "@/types/task";

/* ------------------------------------------------------------------ */
/*  Repeating tasks                                                    */
/*                                                                     */
/*  A repeating task is one ordinary task at a time. Marking it done   */
/*  creates the next copy with the next due date, so lists, the        */
/*  calendar, reminders and the debrief need no idea of a "series".    */
/*  Everything here works on "YYYY-MM-DD" keys, never on instants, so  */
/*  no timezone can move a due day.                                    */
/* ------------------------------------------------------------------ */

export const REPEAT_OPTIONS: { value: RepeatEvery; label: string }[] = [
  { value: "daily", label: "Every day" },
  { value: "weekdays", label: "Every weekday" },
  { value: "weekly", label: "Every week" },
  { value: "monthly", label: "Every month" },
];

export function isRepeatEvery(value: unknown): value is RepeatEvery {
  return REPEAT_OPTIONS.some((option) => option.value === value);
}

export function repeatLabel(repeat: TaskRepeat | null | undefined): string | null {
  if (!repeat) return null;
  return REPEAT_OPTIONS.find((option) => option.value === repeat.every)?.label ?? null;
}

const KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

function parts(key: string): [number, number, number] {
  const match = KEY.exec(key);
  if (!match) throw new Error(`Not a date key: ${key}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** A key from UTC parts; Date.UTC rolls overflowing days into the next month. */
function keyOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** The due day one step after `key`. */
export function stepDueKey(key: string, repeat: TaskRepeat): string {
  const [y, m, d] = parts(key);
  switch (repeat.every) {
    case "daily":
      return keyOf(new Date(Date.UTC(y, m - 1, d + 1)));
    case "weekly":
      return keyOf(new Date(Date.UTC(y, m - 1, d + 7)));
    case "weekdays": {
      // Friday and the weekend roll to Monday.
      const date = new Date(Date.UTC(y, m - 1, d + 1));
      while (date.getUTCDay() === 0 || date.getUTCDay() === 6) date.setUTCDate(date.getUTCDate() + 1);
      return keyOf(date);
    }
    case "monthly": {
      const anchor = repeat.monthDay && repeat.monthDay >= 1 && repeat.monthDay <= 31 ? repeat.monthDay : d;
      const nextMonth = m === 12 ? 1 : m + 1;
      const nextYear = m === 12 ? y + 1 : y;
      const day = Math.min(anchor, daysInMonth(nextYear, nextMonth));
      return `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
}

/**
 * The next copy's due day: one step after this one's, and on or after
 * `todayKey`. A weekly report finished three weeks late comes back next
 * week, not overdue three times over.
 *
 * A task with no due date counts from today.
 */
export function nextDueKey(dueKey: string | null, repeat: TaskRepeat, todayKey: string): string {
  let next = stepDueKey(dueKey ?? todayKey, repeat);
  // Bounded: a daily task a decade late is ~3,650 steps, still instant.
  for (let i = 0; i < 4000 && next < todayKey; i++) next = stepDueKey(next, repeat);
  return next;
}

/**
 * A repeat rule as sent by a form or the API, cleaned for storage.
 * `null` clears it; anything unrecognised is refused as `undefined`.
 */
export function normalizeRepeat(
  input: unknown,
  dueKey: string | null
): TaskRepeat | null | undefined {
  if (input === null || input === "none" || input === "") return null;
  const every = typeof input === "object" && input ? (input as { every?: unknown }).every : input;
  if (!isRepeatEvery(every)) return undefined;
  if (every !== "monthly") return { every };
  return { every, monthDay: dueKey ? parts(dueKey)[2] : null };
}
