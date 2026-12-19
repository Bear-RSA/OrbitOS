import type { DeskDoc } from "./ops";
import { DEAD_ROLES, defaultPipeline, pipeTools, WON_ROLES, type Pipeline } from "./pipeline";

/* ------------------------------------------------------------------ */
/*  Sales desk figures for the dashboard                               */
/*                                                                     */
/*  The same numbers the desk shows at the top of Money goals, Events  */
/*  and Pipeline, worked out the same way (desk.html: goalCalc and     */
/*  renderGoals, renderEvents and occurrences, pipeFigs), so the       */
/*  dashboard and the desk never disagree.                             */
/*                                                                     */
/*  Pure: dates are "YYYY-MM-DD" strings and `today` is passed in, so  */
/*  the figures follow the viewer's calendar day, not the server's.    */
/* ------------------------------------------------------------------ */

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const Dt = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (s: string, n: number) => {
  const x = Dt(s);
  x.setDate(x.getDate() + n);
  return iso(x);
};
const DATE = /^\d{4}-\d\d-\d\d$/;
const str = (v: unknown) => (v == null ? "" : String(v));
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export const isDeskDate = (s: unknown): s is string => typeof s === "string" && DATE.test(s);

/* ── Goals ─────────────────────────────────────────────────────────── */

/** How many rows each dashboard card lists before it says "+N more". */
export const LIST_SHOWN = 4;

export type GoalStatus = "done" | "late" | "behind" | "on";

export interface GoalRow {
  title: string;
  saved: number;
  target: number;
  pct: number;
  deadline: string | null;
  status: GoalStatus;
}

export interface GoalFigures {
  active: number;
  onTrack: number;
  saved: number;
  target: number;
  toSave: number;
  /** 0–100, saved against the sum of targets. */
  pct: number;
  next: { title: string; deadline: string } | null;
  /** The soonest deadlines first, at most LIST_SHOWN. */
  items: GoalRow[];
}

function goalStatus(g: DeskDoc, today: string) {
  const target = num(g.target);
  const saved = num(g.saved);
  const left = Math.max(0, target - saved);
  const dl = isDeskDate(g.deadline) ? g.deadline : null;
  const days = dl ? Math.ceil((Dt(dl).getTime() - Dt(today).getTime()) / 864e5) : null;
  const start = (isDeskDate(g.start) ? g.start : str(g.createdAt).slice(0, 10)) || today;
  let expect: number | null = null;
  if (dl && isDeskDate(start) && dl > start) {
    const span = (Dt(dl).getTime() - Dt(start).getTime()) / 864e5;
    const el = Math.min(span, Math.max(0, (Dt(today).getTime() - Dt(start).getTime()) / 864e5));
    expect = (target * el) / span;
  }
  const status: GoalStatus =
    target && left <= 0 ? "done" : days != null && days < 0 ? "late" : expect != null && saved + 1 < expect * 0.95 ? "behind" : "on";
  return { target, saved, status };
}

export function goalFigures(goals: DeskDoc[], today: string): GoalFigures {
  const active = goals
    .filter((g) => !g.archived)
    .sort((a, b) => str(a.deadline || "9").localeCompare(str(b.deadline || "9")));
  const calc = active.map((g) => goalStatus(g, today));
  const saved = calc.reduce((s, c) => s + c.saved, 0);
  const target = calc.reduce((s, c) => s + c.target, 0);
  const next = active.find((g) => isDeskDate(g.deadline) && g.deadline >= today);
  return {
    active: active.length,
    onTrack: calc.filter((c) => c.status === "on" || c.status === "done").length,
    saved,
    target,
    toSave: Math.max(0, target - saved),
    pct: target ? Math.min(100, (saved / target) * 100) : 0,
    next: next ? { title: str(next.title) || "Untitled goal", deadline: str(next.deadline) } : null,
    items: active.slice(0, LIST_SHOWN).map((g, i) => ({
      title: str(g.title) || "Untitled goal",
      saved: calc[i].saved,
      target: calc[i].target,
      pct: calc[i].target ? Math.min(100, (calc[i].saved / calc[i].target) * 100) : 0,
      deadline: isDeskDate(g.deadline) ? g.deadline : null,
      status: calc[i].status,
    })),
  };
}

/* ── Events ────────────────────────────────────────────────────────── */

export interface EventRow {
  title: string;
  date: string;
  time: string;
  brand: string;
  venue: string;
}

export interface EventFigures {
  thisMonth: number;
  miraiNext60: number;
  fitSocialNext60: number;
  peopleMet: number;
  leadsFromEvents: number;
  /** Everything in the next 60 days, whatever its brand. */
  soon: number;
  /** The next ones, soonest first, at most LIST_SHOWN. */
  upcoming: EventRow[];
}

/** Dates an event falls on between `from` and `to`, following its repeat rule. */
export function occurrences(e: DeskDoc, from: string, to: string): string[] {
  const out: string[] = [];
  if (!isDeskDate(e.date)) return out;
  const end = isDeskDate(e.end) && e.end < to ? e.end : to;
  const start = Dt(e.date);
  const repeat = str(e.repeat) || "none";

  if (repeat === "none") {
    if (e.date >= from && e.date <= end) out.push(e.date);
    return out;
  }
  if (repeat === "weekly") {
    const d = new Date(start);
    if (e.date < from) d.setDate(d.getDate() + Math.ceil((Dt(from).getTime() - start.getTime()) / 864e5 / 7) * 7);
    for (; iso(d) <= end; d.setDate(d.getDate() + 7)) out.push(iso(d));
    return out;
  }
  const step = repeat === "quarterly" ? 3 : repeat === "yearly" ? 12 : 1;
  const day = start.getDate();
  for (let k = 0; k < 1200; k++) {
    const m = start.getMonth() + k * step;
    const y = start.getFullYear();
    const s = iso(new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate())));
    if (s > end) break;
    if (s >= from) out.push(s);
  }
  return out;
}

const OFF = new Set(["Skipped", "Cancelled"]);

export function eventFigures(events: DeskDoc[], leads: DeskDoc[], today: string): EventFigures {
  const t = Dt(today);
  const monthFrom = iso(new Date(t.getFullYear(), t.getMonth(), 1));
  const monthTo = iso(new Date(t.getFullYear(), t.getMonth() + 1, 0));
  const soonTo = addDays(today, 60);

  let thisMonth = 0;
  const soon: { e: DeskDoc; d: string }[] = [];
  for (const e of events) {
    thisMonth += occurrences(e, monthFrom, monthTo).length;
    if (OFF.has(str(e.status))) continue;
    for (const d of occurrences(e, today, soonTo)) soon.push({ e, d });
  }
  soon.sort((a, b) => a.d.localeCompare(b.d) || str(a.e.time).localeCompare(str(b.e.time)));

  return {
    thisMonth,
    miraiNext60: soon.filter((o) => o.e.brand === "MiraiStack").length,
    fitSocialNext60: soon.filter((o) => o.e.brand === "FitSocial").length,
    peopleMet: events.reduce((s, e) => s + str(e.met).split("\n").filter((x) => x.trim()).length, 0),
    leadsFromEvents: leads.filter((l) => /^Event: /.test(str(l.source))).length,
    soon: soon.length,
    upcoming: soon.slice(0, LIST_SHOWN).map(({ e, d }) => ({
      title: str(e.title) || "Event",
      date: d,
      time: str(e.time),
      brand: str(e.brand),
      venue: str(e.venue),
    })),
  };
}

/* ── Prospects (Pipeline) ──────────────────────────────────────────── */

export interface FollowUpRow {
  name: string;
  stage: string;
  next: string;
}

export interface ProspectFigures {
  /** Website leads, not tenders. */
  leads: number;
  contacted: number;
  proposalsSent: number;
  responded: number;
  /** Responded as a share of contacted, 0–100. */
  responseRate: number;
  followUpsDue: number;
  tendersApplied: number;
  tendersWaiting: number;
  won: number;
  wonValue: number;
  /** Website leads by where they stand now, in pipeline order. */
  stages: { label: string; count: number }[];
  /** Follow-ups due, longest overdue first, at most LIST_SHOWN. */
  due: FollowUpRow[];
}

const APPLIED = new Set(["Submitted", "Won", "Lost"]);
const GOOD_RESPONSE = new Set(["Responded", "Interested", "Shortlisted", "Awarded", "Clarification asked"]);
const ENGAGED = new Set(["replied", "meeting", "qualified", "accepted"]);

/** Counted against the workspace's pipeline (lib/desk/pipeline): won, parked and engaged are read from each stage's role. */
export function prospectFigures(leads: DeskDoc[], proposals: DeskDoc[], today: string, pipe: Pipeline = defaultPipeline(false)): ProspectFigures {
  const T = pipeTools(pipe);
  const WON = { has: (s: string) => T.isWon(s) };
  const DEAD = { has: (s: string) => T.isDead(s) };
  const web = leads.filter((l) => l.kind !== "tender");
  const tenders = leads.filter((l) => l.kind === "tender");
  const stage = (l: DeskDoc) => str(l.stage);

  const contacted = web.filter((l) => stage(l) && T.roleOf(stage(l)) !== "new");
  const sent = proposals.filter((p) => p.sentAt || ["Sent", "Accepted", "Declined"].includes(str(p.status)));
  const responded = web.filter(
    (l) => GOOD_RESPONSE.has(str(l.resp)) || l.resp === "Not interested" || ENGAGED.has(T.roleOf(stage(l))) || WON.has(stage(l))
  );
  const due = leads.filter(
    (l) =>
      !DEAD.has(stage(l)) &&
      !WON.has(stage(l)) &&
      isDeskDate(l.next) &&
      l.next <= today &&
      (l.kind !== "tender" || APPLIED.has(stage(l)))
  );
  const applied = tenders.filter((l) => APPLIED.has(stage(l)));
  const won = web.filter((l) => WON.has(stage(l)));

  return {
    leads: web.length,
    contacted: contacted.length,
    proposalsSent: sent.length,
    responded: responded.length,
    responseRate: contacted.length ? Math.round((responded.length / contacted.length) * 100) : 0,
    followUpsDue: due.length,
    tendersApplied: applied.length,
    tendersWaiting: applied.filter((l) => stage(l) === "Submitted").length,
    won: won.length,
    wonValue: won.reduce((s, l) => s + num(l.price), 0),
    // The open stages in pipeline order (a lead on an old stage name counts under the one with its meaning), then Won.
    stages: [
      ...pipe.stages
        .filter((st) => !WON_ROLES.has(st.role) && !DEAD_ROLES.has(st.role))
        .map((st) => ({ label: st.name, count: web.filter((l) => T.normalize(stage(l)) === st.name).length })),
      { label: "Won", count: won.length },
    ],
    due: [...due]
      .sort((a, b) => str(a.next).localeCompare(str(b.next)))
      .slice(0, LIST_SHOWN)
      .map((l) => ({ name: str(l.name) || "Unnamed lead", stage: stage(l) || T.first, next: str(l.next) })),
  };
}

export interface DeskDashboardStats {
  /** Null for a desk employee, who does not see company money. */
  goals: GoalFigures | null;
  events: EventFigures;
  prospects: ProspectFigures;
}
