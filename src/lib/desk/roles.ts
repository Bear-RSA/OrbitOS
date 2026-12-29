import { docKey, DeskOpError, type DeskDoc, type DeskOp } from "./ops";
import type { DeskState } from "./store";
import { targetsFor } from "./targets";

/* ------------------------------------------------------------------ */
/*  What each desk role may read and change                            */
/*                                                                     */
/*    admin      everything                                            */
/*    employee   their own and unassigned leads, their proposals and   */
/*               their commission. Never tenders or company money.     */
/*                                                                     */
/*  Ported from the standalone desk (Mirai2027 platform/api/_access).  */
/*  Enforced here, on the server: the page only hides what the server  */
/*  already withholds. Pure, so it can be tested on its own.           */
/* ------------------------------------------------------------------ */

export type DeskRole = "admin" | "employee";

export interface DeskWho {
  role: DeskRole;
  /**
   * The name records are matched on: the desk stores owners by name. Null
   * when someone else in the workspace has the same name, because then the
   * name does not say whose record it is, and an employee gets only the
   * unassigned ones rather than a namesake's.
   */
  user: string | null;
}

const MONEY_COLS = new Set(["money", "goals", "settings", "payouts", "invoices", "salaries", "payslips", "receipts"]);
const EMPLOYEE_WRITES = new Set(["leads", "proposals", "events", "content"]);

export const isDeskAdmin = (who: DeskWho) => who.role === "admin";

const isTender = (l: DeskDoc | null | undefined) => l?.kind === "tender";
const isMine = (l: DeskDoc, who: DeskWho) => !l.owner || (who.user !== null && l.owner === who.user);
const isThem = (name: unknown, who: DeskWho) => who.user !== null && name === who.user;

export function canSeeLead(lead: DeskDoc, who: DeskWho): boolean {
  return isDeskAdmin(who) || (!isTender(lead) && isMine(lead, who));
}

/** `seesLead` says whether a lead id is among the ones this person sees. */
export function canSeeProposal(p: DeskDoc, who: DeskWho, seesLead: (id: string) => boolean): boolean {
  return isDeskAdmin(who) || isThem(p.by, who) || (typeof p.lead === "string" && seesLead(p.lead));
}

const pick = (records: Record<string, DeskDoc> | undefined, keep: (d: DeskDoc) => boolean) =>
  Object.fromEntries(Object.entries(records || {}).filter(([, d]) => keep(d)));

/** The slice of the desk one person is allowed to see. */
export function viewFor(state: DeskState, who: DeskWho): DeskState {
  if (isDeskAdmin(who)) return state;

  const leads = pick(state.leads, (l) => canSeeLead(l, who));
  const proposals = pick(state.proposals, (p) => canSeeProposal(p, who, (id) => Object.hasOwn(leads, id)));
  const pricing = state.settings?.pricing;
  // Everyone works the same pipeline, so its stages go to employees too.
  const pipeline = state.settings?.pipeline;
  // Proposals carry the company's logo and colours, and employees write proposals.
  // Their messages to leads sign off with the outreach address.
  const { brand, logo, emails } = state.settings || {};
  // Sales targets: only their own client count, never the revenue targets or anyone else's.
  const targets = targetsFor(state.settings?.targets, who.user);

  const view = {
    leads,
    proposals,
    payouts: pick(state.payouts, (p) => isThem(p.rep, who)),
    events: state.events || {},
    content: state.content || {},
    services: state.services || {},
    docs: state.docs || {},
    settings: { ...(pricing ? { pricing } : {}), ...(pipeline ? { pipeline } : {}), ...(brand ? { brand } : {}), ...(logo ? { logo } : {}), ...(emails ? { emails } : {}), ...(targets ? { targets } : {}) },
  } as DeskState;
  view.history = (state.history || []).filter(
    (h) =>
      !MONEY_COLS.has(h.col) &&
      (isThem(h.by, who) ||
        (h.col === "leads" && Object.hasOwn(leads, h.id)) ||
        (h.col === "proposals" && Object.hasOwn(proposals, h.id)) ||
        h.col === "events" ||
        h.col === "content")
  );
  return view;
}

const deny = (message: string) => new DeskOpError(message, 403);

const REFUSED: Record<string, string> = {
  payouts: "commission payouts",
  invoices: "invoices",
  salaries: "salaries",
  payslips: "payslips",
  receipts: "receipts",
  settings: "settings",
  services: "the services list",
  docs: "company documents",
};

/** Lead ids named by the proposals in `ops`, which `checkOps` needs to judge them. */
export function leadsBehind(docs: Map<string, DeskDoc | null>, ops: DeskOp[]): string[] {
  const ids = new Set<string>();
  for (const op of ops) {
    if (op.col !== "proposals") continue;
    for (const id of [docs.get(docKey(op.col, op.id))?.lead, op.set?.lead]) {
      if (typeof id === "string" && id) ids.add(id);
    }
  }
  return [...ids];
}

/**
 * Throws when a change reaches past what this person may edit. `docs` holds
 * the records as they stand, `leads` the ones `leadsBehind` asked for.
 */
export function checkOps(
  docs: Map<string, DeskDoc | null>,
  leads: Map<string, DeskDoc | null>,
  ops: DeskOp[],
  who: DeskWho
): void {
  if (isDeskAdmin(who)) return;

  const reaches = (id: unknown) => {
    const lead = typeof id === "string" ? leads.get(id) : null;
    return !!lead && canSeeLead(lead, who);
  };

  for (const op of ops) {
    if (!EMPLOYEE_WRITES.has(op.col)) throw deny(`Only an admin can change ${REFUSED[op.col] || "company money"}`);
    const cur = docs.get(docKey(op.col, op.id)) ?? null;

    if (op.col === "leads") {
      if (op.del) throw deny("Only an admin can delete a lead");
      if (isTender(cur) || op.set?.kind === "tender") throw deny("Tenders are for admins only");
      if (cur && !isMine(cur, who)) throw deny(`That lead belongs to ${cur.owner}`);
      const owner = op.set?.owner;
      if (owner && !isThem(owner, who)) throw deny("Only an admin can give a lead to someone else");
    }

    if (op.col === "proposals") {
      if (cur && !isThem(cur.by, who) && !reaches(cur.lead)) throw deny("That proposal belongs to someone else");
      // A proposal's prices show on its lead's public page, so it cannot be
      // attached to a lead this person does not have.
      const to = op.set?.lead;
      if (to && to !== cur?.lead && !reaches(to)) throw deny("That lead belongs to someone else");
    }
  }
}
