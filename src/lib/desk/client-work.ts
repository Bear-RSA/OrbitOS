/* ------------------------------------------------------------------ */
/*  A won client's work                                                */
/*                                                                     */
/*  When the sales desk wins a deal it can set up the client's project */
/*  in Projects, with a task list, and link the two: the lead keeps    */
/*  `project` (the project's id) and the project keeps `client`        */
/*  (the lead's id and name). The client page then shows the project's */
/*  progress, and the project page links back to the client.           */
/*                                                                     */
/*  Pure: what the browser may ask for, and how a project's tasks are  */
/*  summed up for the client page. The writes are in                   */
/*  app/api/desk/work.                                                 */
/* ------------------------------------------------------------------ */

export const MAX_SETUP_TASKS = 30;
export const MAX_TASK_TITLE = 200;
export const MAX_PROJECT_NAME = 120;
/** Project ids the client list may ask about at once. */
export const MAX_WORK_IDS = 120;
/** Open tasks shown on the client page. */
export const NEXT_SHOWN = 5;

const ID = /^[\w-]{1,80}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface SetupTask {
  title: string;
  /** "YYYY-MM-DD", or null for no due date. */
  due: string | null;
}

export interface ClientSetup {
  lead: string;
  name: string;
  tasks: SetupTask[];
}

/** The setup the browser asked for, cleaned, or why it cannot be done. */
export function parseClientSetup(body: unknown): ClientSetup | { error: string } {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const lead = typeof b.lead === "string" ? b.lead : "";
  if (!ID.test(lead)) return { error: "Pick the client first." };

  const name = typeof b.name === "string" ? b.name.trim().replace(/\s+/g, " ") : "";
  if (!name) return { error: "Give the project a name." };
  if (name.length > MAX_PROJECT_NAME) return { error: `Keep the project name under ${MAX_PROJECT_NAME} characters.` };

  const raw = Array.isArray(b.tasks) ? b.tasks : [];
  const tasks: SetupTask[] = [];
  for (const t of raw) {
    const o: Record<string, unknown> = t && typeof t === "object" ? (t as Record<string, unknown>) : { title: t };
    const title = typeof o.title === "string" ? o.title.trim().replace(/\s+/g, " ") : "";
    if (!title) continue;
    if (title.length > MAX_TASK_TITLE) return { error: `Keep each task under ${MAX_TASK_TITLE} characters.` };
    const due = typeof o.due === "string" && DAY.test(o.due) && !Number.isNaN(Date.parse(o.due)) ? o.due : null;
    tasks.push({ title, due });
  }
  if (tasks.length > MAX_SETUP_TASKS) return { error: `A new project can start with up to ${MAX_SETUP_TASKS} tasks.` };
  return { lead, name, tasks };
}

/** The project ids in a `?ids=` list that are worth looking up. */
export function parseWorkIds(list: string | null): string[] {
  const ids = String(list || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => ID.test(s));
  return [...new Set(ids)].slice(0, MAX_WORK_IDS);
}

export interface WorkTask {
  title: string;
  status: string;
  dueDateKey?: string | null;
  /** When it was made, in ms: tasks with the same due day keep the order they were written in. */
  at?: number;
}

export interface WorkSummary {
  id: string;
  name: string;
  archived: boolean;
  total: number;
  done: number;
  doing: number;
  /** Tasks not done yet: those due soonest first, then those with no date, each in the order made. */
  next: { title: string; due: string | null; doing: boolean }[];
  /** Open tasks whose due day is before `today`. */
  late: number;
}

/** How far along a project is, for the client page. */
export function summariseWork(
  project: { id: string; name?: unknown; archived?: unknown },
  tasks: WorkTask[],
  today: string
): WorkSummary {
  const open = tasks.filter((t) => t.status !== "done");
  const byDue = (a: WorkTask, b: WorkTask) => {
    const x = a.dueDateKey || "9999";
    const y = b.dueDateKey || "9999";
    return x === y ? (a.at ?? 0) - (b.at ?? 0) : x.localeCompare(y);
  };
  const next = [...open]
    .sort(byDue)
    .map((t) => ({ title: String(t.title || "Untitled task"), due: t.dueDateKey || null, doing: t.status === "doing" }));
  return {
    id: project.id,
    name: typeof project.name === "string" ? project.name : "Project",
    archived: project.archived === true,
    total: tasks.length,
    done: tasks.length - open.length,
    doing: open.filter((t) => t.status === "doing").length,
    next: next.slice(0, NEXT_SHOWN),
    late: open.filter((t) => t.dueDateKey && t.dueDateKey < today).length,
  };
}
