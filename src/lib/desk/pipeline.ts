/* ------------------------------------------------------------------ */
/*  Sales pipelines                                                    */
/*                                                                     */
/*  Each workspace picks the stages its leads move through: a          */
/*  template for its industry, or its own. A stage is a name the team  */
/*  sees plus a role Orbit understands. The role is what the desk's    */
/*  automations use: a first message moves a lead to the "contacted"   */
/*  stage, a client accepting a quote to the "accepted" one, a paid    */
/*  deposit to "won", whatever those stages are called. Reports count  */
/*  won and lost by role too, so renaming a stage changes nothing.     */
/*                                                                     */
/*  Stored as deskItems settings/pipeline. Leads keep the stage name.  */
/*  A workspace that never chose keeps the default: MiraiStack's web   */
/*  agency stages in its own workspace, "General sales" elsewhere.     */
/*  Pure, so it is tested on its own and served to the desk page.      */
/* ------------------------------------------------------------------ */

export const STAGE_ROLES = [
  { id: "new", label: "New", hint: "Where new leads start" },
  { id: "contacted", label: "Contacted", hint: "Orbit moves leads here when the first message, call or proposal goes out" },
  { id: "replied", label: "Replied", hint: "Orbit moves leads here when they reply" },
  { id: "meeting", label: "Meeting booked", hint: "Orbit moves leads here when they book a call or meeting" },
  { id: "qualified", label: "Scope agreed", hint: "Needs agreed, the quote or proposal is being made" },
  { id: "accepted", label: "Quote accepted", hint: "Orbit moves leads here when they accept a proposal" },
  { id: "won", label: "Won", hint: "A paying client. Orbit moves leads here when the deposit invoice is paid" },
  { id: "delivering", label: "Delivering", hint: "Won, and the work is under way" },
  { id: "done", label: "Delivered", hint: "Won, and the work is done" },
  { id: "open", label: "Other step", hint: "A step of your own. Orbit never moves leads here by itself" },
  { id: "paused", label: "Not now", hint: "Parked, to revisit later" },
  { id: "lost", label: "Lost", hint: "Lost, declined or opted out" },
] as const;

export type StageRole = (typeof STAGE_ROLES)[number]["id"];
const ROLE_IDS = new Set<string>(STAGE_ROLES.map((r) => r.id));

export interface PipelineStage {
  name: string;
  role: StageRole;
}

/** free: drag a lead to any stage. steps: one step forward at a time (back, Not now and Lost always allowed). */
export type StageMoves = "free" | "steps";

export interface Pipeline {
  template: string;
  stages: PipelineStage[];
  moves: StageMoves;
}

type Row = [string, StageRole];
const rows = (r: Row[]): PipelineStage[] => r.map(([name, role]) => ({ name, role }));

export interface PipelineTemplate {
  id: string;
  name: string;
  /** Who it suits, shown under the name. */
  for: string;
  stages: PipelineStage[];
}

export const PIPELINE_TEMPLATES: PipelineTemplate[] = [
  {
    id: "general",
    name: "General sales",
    for: "Any business that quotes and closes deals",
    stages: rows([
      ["New lead", "new"],
      ["Contacted", "contacted"],
      ["Replied", "replied"],
      ["Meeting booked", "meeting"],
      ["Quote sent", "qualified"],
      ["Quote accepted", "accepted"],
      ["Won", "won"],
      ["Not now", "paused"],
      ["Lost", "lost"],
    ]),
  },
  {
    id: "web-agency",
    name: "Web and digital agency",
    for: "Website builds, apps and hosting, paid with a deposit",
    stages: rows([
      ["Not contacted", "new"],
      ["Contacted", "contacted"],
      ["Replied", "replied"],
      ["Call booked", "meeting"],
      ["Scope confirmed", "qualified"],
      ["Quote accepted", "accepted"],
      ["Deposit paid (won)", "won"],
      ["Building", "delivering"],
      ["Live", "done"],
      ["Not now (revisit)", "paused"],
      ["Lost / opted out", "lost"],
    ]),
  },
  {
    id: "marketing-agency",
    name: "Marketing agency",
    for: "Social, ads, content and SEO on monthly retainers",
    stages: rows([
      ["New lead", "new"],
      ["Contacted", "contacted"],
      ["Replied", "replied"],
      ["Discovery call", "meeting"],
      ["Audit and strategy", "open"],
      ["Proposal sent", "qualified"],
      ["Proposal accepted", "accepted"],
      ["Retainer signed", "won"],
      ["Onboarding", "delivering"],
      ["Active retainer", "done"],
      ["Not now", "paused"],
      ["Lost", "lost"],
    ]),
  },
  {
    id: "professional",
    name: "Professional services",
    for: "Law firms, accountants, consultants",
    stages: rows([
      ["New enquiry", "new"],
      ["Contacted", "contacted"],
      ["Replied", "replied"],
      ["Consultation booked", "meeting"],
      ["Engagement letter sent", "qualified"],
      ["Engagement signed", "accepted"],
      ["Retainer paid", "won"],
      ["Matter in progress", "delivering"],
      ["Matter closed", "done"],
      ["On hold", "paused"],
      ["Not engaged", "lost"],
    ]),
  },
  {
    id: "trades",
    name: "Trades and home services",
    for: "Plumbers, electricians, builders, installers",
    stages: rows([
      ["New enquiry", "new"],
      ["Contacted", "contacted"],
      ["Replied", "replied"],
      ["Site visit booked", "meeting"],
      ["Quote sent", "qualified"],
      ["Quote accepted", "accepted"],
      ["Deposit paid", "won"],
      ["Job in progress", "delivering"],
      ["Job done", "done"],
      ["Not now", "paused"],
      ["Lost", "lost"],
    ]),
  },
  {
    id: "real-estate",
    name: "Real estate",
    for: "Agents selling and letting property",
    stages: rows([
      ["New lead", "new"],
      ["Contacted", "contacted"],
      ["Replied", "replied"],
      ["Viewing booked", "meeting"],
      ["Offer to purchase", "qualified"],
      ["Offer accepted", "accepted"],
      ["Bond approved", "won"],
      ["Transfer in progress", "delivering"],
      ["Registered", "done"],
      ["Not now", "paused"],
      ["Lost", "lost"],
    ]),
  },
  {
    id: "software",
    name: "Software and SaaS",
    for: "Demos, trials and subscriptions",
    stages: rows([
      ["New lead", "new"],
      ["Contacted", "contacted"],
      ["Replied", "replied"],
      ["Demo booked", "meeting"],
      ["Trial or pilot", "open"],
      ["Proposal sent", "qualified"],
      ["Contract signed", "accepted"],
      ["First payment", "won"],
      ["Onboarding", "delivering"],
      ["Live customer", "done"],
      ["Not now", "paused"],
      ["Lost", "lost"],
    ]),
  },
  {
    id: "recruitment",
    name: "Recruitment",
    for: "Agencies winning roles to fill from employers",
    stages: rows([
      ["New client lead", "new"],
      ["Contacted", "contacted"],
      ["Replied", "replied"],
      ["Briefing call", "meeting"],
      ["Job spec agreed", "qualified"],
      ["Terms signed", "accepted"],
      ["Candidate placed", "won"],
      ["Guarantee period", "delivering"],
      ["Placement complete", "done"],
      ["Not now", "paused"],
      ["Lost", "lost"],
    ]),
  },
  {
    id: "events",
    name: "Events and hospitality",
    for: "Venues, caterers, planners, photographers",
    stages: rows([
      ["New enquiry", "new"],
      ["Contacted", "contacted"],
      ["Replied", "replied"],
      ["Tasting or site visit", "meeting"],
      ["Quote sent", "qualified"],
      ["Quote accepted", "accepted"],
      ["Deposit paid", "won"],
      ["Planning", "delivering"],
      ["Event done", "done"],
      ["Not now", "paused"],
      ["Lost", "lost"],
    ]),
  },
  {
    id: "fitness",
    name: "Fitness and wellness",
    for: "Gyms, studios, coaches, clinics",
    stages: rows([
      ["New enquiry", "new"],
      ["Contacted", "contacted"],
      ["Replied", "replied"],
      ["Trial session booked", "meeting"],
      ["Plan offered", "qualified"],
      ["Signed up", "accepted"],
      ["First payment", "won"],
      ["Active member", "done"],
      ["Not now", "paused"],
      ["Lost", "lost"],
    ]),
  },
];

const TEMPLATE = new Map(PIPELINE_TEMPLATES.map((t) => [t.id, t]));

const fromTemplate = (id: string): Pipeline => ({
  template: id,
  stages: TEMPLATE.get(id)!.stages.map((s) => ({ ...s })),
  moves: "free",
});

/** What a workspace uses until it chooses: MiraiStack's own stages at home, General sales elsewhere. */
export const defaultPipeline = (home: boolean): Pipeline => fromTemplate(home ? "web-agency" : "general");

export const MAX_STAGES = 20;

/** Checks a pipeline the desk wants to save. Returns it tidied, or why it can't be saved. */
export function cleanPipeline(input: unknown): Pipeline | { error: string } {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const list = Array.isArray(o.stages) ? o.stages : [];
  if (list.length < 3) return { error: "A pipeline needs at least 3 stages." };
  if (list.length > MAX_STAGES) return { error: `A pipeline can have up to ${MAX_STAGES} stages.` };
  const seen = new Set<string>();
  const stages: PipelineStage[] = [];
  for (const s of list) {
    const r = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
    const name = String(r.name ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
    const role = String(r.role ?? "");
    if (!name) return { error: "Every stage needs a name." };
    if (!ROLE_IDS.has(role)) return { error: `Choose what "${name}" means.` };
    const key = name.toLowerCase();
    if (seen.has(key)) return { error: `Two stages are called "${name}". Give each its own name.` };
    seen.add(key);
    stages.push({ name, role: role as StageRole });
  }
  if (stages[0].role !== "new") return { error: "The first stage is where new leads start: set it to New." };
  if (stages.filter((s) => s.role === "new").length > 1) return { error: "Only one stage can be New." };
  if (!stages.some((s) => WON_ROLES.has(s.role))) return { error: "Add a stage for won deals, so Orbit knows who your clients are." };
  if (!stages.some((s) => s.role === "lost")) return { error: "Add a stage for lost deals." };
  const template = typeof o.template === "string" && (TEMPLATE.has(o.template) || o.template === "custom") ? o.template : "custom";
  return { template, stages, moves: o.moves === "steps" ? "steps" : "free" };
}

/** The pipeline saved in settings, or the default when none is (or it no longer checks out). */
export function pipelineOf(saved: unknown, home: boolean): Pipeline {
  if (!saved || typeof saved !== "object" || !Array.isArray((saved as Record<string, unknown>).stages)) return defaultPipeline(home);
  const p = cleanPipeline(saved);
  return "error" in p ? defaultPipeline(home) : p;
}

export const WON_ROLES = new Set<StageRole>(["won", "delivering", "done"]);
export const DEAD_ROLES = new Set<StageRole>(["paused", "lost"]);

/** How far along each role is, for "has it got past …" checks. Custom steps sit where they are placed. */
const ROLE_RANK: Record<StageRole, number> = {
  new: 0,
  contacted: 1,
  replied: 2,
  meeting: 3,
  qualified: 4,
  open: 4,
  accepted: 5,
  won: 6,
  delivering: 7,
  done: 8,
  paused: -1,
  lost: -1,
};

/** How often a deal at this role is won, for the weighted pipeline. */
export const ROLE_ODDS: Partial<Record<StageRole, number>> = {
  new: 0.02,
  contacted: 0.05,
  replied: 0.15,
  meeting: 0.25,
  open: 0.3,
  qualified: 0.4,
  accepted: 0.8,
};

/** Stage names from before pipelines (and tender stages), so old leads still read right after a change. */
const LEGACY: Record<string, StageRole> = Object.fromEntries([
  ...TEMPLATE.get("web-agency")!.stages.map((s) => [s.name, s.role]),
  ["Won", "won"],
  ["Lost", "lost"],
  ["Not bidding", "paused"],
]);

export interface PipeTools {
  pipe: Pipeline;
  /** The role of a lead's stage. No stage is New. */
  roleOf(stage: unknown): StageRole;
  /** The stage that plays this role, or null when the pipeline has none. */
  stageFor(role: StageRole): string | null;
  isWon(stage: unknown): boolean;
  isDead(stage: unknown): boolean;
  /** Whether a lead at this stage has not yet reached the role (parked and lost leads have left the line). */
  before(stage: unknown, role: StageRole): boolean;
  /** Whether a lead at this stage has reached the role and is still in the line. */
  reached(stage: unknown, role: StageRole): boolean;
  /** The pipeline stage a lead counts under: its own, or the one with the same meaning. */
  normalize(stage: unknown): string;
  /** The first stage's name. */
  first: string;
}

export function pipeTools(pipe: Pipeline): PipeTools {
  const byName = new Map(pipe.stages.map((s) => [s.name, s.role]));
  const roleOf = (stage: unknown): StageRole => {
    const s = String(stage ?? "");
    if (!s) return "new";
    return byName.get(s) ?? LEGACY[s] ?? "open";
  };
  const stageFor = (role: StageRole) => pipe.stages.find((s) => s.role === role)?.name ?? null;
  return {
    pipe,
    roleOf,
    stageFor,
    isWon: (stage) => WON_ROLES.has(roleOf(stage)),
    isDead: (stage) => DEAD_ROLES.has(roleOf(stage)),
    before: (stage, role) => {
      const r = roleOf(stage);
      return !DEAD_ROLES.has(r) && ROLE_RANK[r] < ROLE_RANK[role];
    },
    reached: (stage, role) => {
      const r = roleOf(stage);
      return !DEAD_ROLES.has(r) && ROLE_RANK[r] >= ROLE_RANK[role];
    },
    normalize: (stage) => {
      const s = String(stage ?? "");
      return byName.has(s) ? s : (stageFor(roleOf(s)) ?? pipe.stages[0].name);
    },
    first: pipe.stages[0].name,
  };
}

/** The stage a lead moves to when its pipeline changes: the same name, else the renamed stage, else the same role, else the start. */
export function migrateStage(stage: string, from: Pipeline, to: Pipeline, renamed: Record<string, string> = {}): string {
  if (to.stages.some((s) => s.name === stage)) return stage;
  const next = renamed[stage];
  if (next && to.stages.some((s) => s.name === next)) return next;
  const role = pipeTools(from).roleOf(stage);
  return pipeTools(to).stageFor(role) ?? to.stages[0].name;
}

/** The pipeline among a workspace's desk settings documents (deskItems settings/*). */
export function pipelineFromSettings(settings: Array<Record<string, unknown>> | undefined, home: boolean): Pipeline {
  return pipelineOf((settings ?? []).find((d) => d.id === "pipeline"), home);
}

/** What the desk page needs, injected as window.DESK_PIPES. */
export const pipelineCatalogue = (home: boolean) => ({
  roles: STAGE_ROLES,
  templates: PIPELINE_TEMPLATES,
  default: defaultPipeline(home),
  max: MAX_STAGES,
});
