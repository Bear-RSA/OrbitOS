import { Timestamp } from "firebase/firestore";

export type TaskStatus = "todo" | "doing" | "done";

/** A comment on a task. Stored as `taskNotes` for older documents' sake. */
export interface TaskNote {
  id: string;
  content: string;
  createdAt: Timestamp;
  createdBy: string;
  /** Set when the author changed the text after posting. */
  editedAt?: Timestamp | null;
  /** Members named with @ in the text, who were notified. */
  mentions?: string[];
}

/** One line of a task's checklist. */
export interface Subtask {
  id: string;
  title: string;
  done: boolean;
  doneBy?: string | null;
  doneAt?: Timestamp | null;
}

export type RepeatEvery = "daily" | "weekdays" | "weekly" | "monthly";

/** How a task comes back once it is done. */
export interface TaskRepeat {
  every: RepeatEvery;
  /**
   * Monthly only: the day of the month it is due. Kept so a task due on
   * the 31st comes back on the 31st after a short month, not the 28th.
   */
  monthDay?: number | null;
}

export interface Task {
  id: string;
  orgId: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  assignedTo: string[];
  milestone?: string | null;
  createdBy: string;
  /**
   * Sort/range key only. The calendar day this represents is `dueDateKey`
   * — deriving a day from this Timestamp shifts it by timezone.
   */
  dueDate: Timestamp | null;
  /** "YYYY-MM-DD". The authority on which day the task is due. */
  dueDateKey?: string | null;
  /**
   * The `dueDateKey` a due-soon reminder has already gone out for. Written
   * by the reminder cron and by nothing else, so moving a due date to a new
   * day makes the value stale and earns a fresh reminder.
   */
  dueReminderSentFor?: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  lastUpdatedAt: Timestamp;
  completedAt: Timestamp | null;
  isBlocked: boolean;
  blockedReason?: string;
  taskNotes?: TaskNote[];
  subtasks?: Subtask[];
  /** Null or missing: the task does not repeat. */
  repeat?: TaskRepeat | null;
  /** The next copy of a repeating task, once this one was marked done. */
  nextOccurrenceId?: string | null;
}

export interface CreateTaskInput {
  title: string;
  description: string;
  assignedTo: string[];
  milestone?: string | null;
  dueDate: string | null;
}

export interface UpdateTaskInput {
  status?: TaskStatus;
  assignedTo?: string[];
  milestone?: string | null;
  dueDate?: string | null;
}
