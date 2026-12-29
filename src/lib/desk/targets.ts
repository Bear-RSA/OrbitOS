/* ------------------------------------------------------------------ */
/*  Sales targets: settings/targets                                    */
/*                                                                     */
/*  Admins set a weekly and monthly revenue target, how many clients   */
/*  the team should close, and a client count for each person.         */
/*  Employees see only their own client count, never the money.        */
/*  Pure, so it can be tested on its own.                              */
/* ------------------------------------------------------------------ */

export interface RepTarget {
  week: number;
  month: number;
}

export interface Targets {
  monthRev: number;
  weekRev: number;
  monthClients: number;
  weekClients: number;
  reps: Record<string, RepTarget>;
}

const MAX_REV = 100_000_000;
const MAX_CLIENTS = 10_000;
const MAX_REPS = 200;

/** A whole number from 0 to `max`; anything else is 0. */
function count(v: unknown, max: number): number {
  const n = typeof v === "string" ? Number(v.replace(/[\s,]/g, "")) : Number(v);
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.round(n)) : 0;
}

/** The targets as saved: whole, non-negative numbers, and people with at least one target. */
export function cleanTargets(raw: unknown): Targets {
  const t = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const reps: Record<string, RepTarget> = {};
  const given = t.reps && typeof t.reps === "object" ? Object.entries(t.reps as Record<string, unknown>) : [];
  for (const [name, r] of given.slice(0, MAX_REPS)) {
    const who = String(name).trim().slice(0, 80);
    const o = r && typeof r === "object" ? (r as Record<string, unknown>) : {};
    const rep = { week: count(o.week, MAX_CLIENTS), month: count(o.month, MAX_CLIENTS) };
    if (who && (rep.week || rep.month)) reps[who] = rep;
  }
  return {
    monthRev: count(t.monthRev, MAX_REV),
    weekRev: count(t.weekRev, MAX_REV),
    monthClients: count(t.monthClients, MAX_CLIENTS),
    weekClients: count(t.weekClients, MAX_CLIENTS),
    reps,
  };
}

/**
 * What an employee may see of the targets: their own client count, and
 * nothing when they have none. `user` is null when their name is shared.
 */
export function targetsFor(raw: unknown, user: string | null): { reps: Record<string, RepTarget> } | null {
  if (user === null || !raw || typeof raw !== "object") return null;
  const reps = (raw as Record<string, unknown>).reps;
  if (!reps || typeof reps !== "object" || !Object.hasOwn(reps, user)) return null;
  const r = (reps as Record<string, unknown>)[user];
  const o = r && typeof r === "object" ? (r as Record<string, unknown>) : {};
  const mine = { week: count(o.week, MAX_CLIENTS), month: count(o.month, MAX_CLIENTS) };
  return mine.week || mine.month ? { reps: { [user]: mine } } : null;
}
