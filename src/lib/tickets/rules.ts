import { normaliseRole, rankLevel, type StoredRole } from "@/lib/members/rank";
import { departmentNodeId, peopleAbove, personNodeId } from "@/lib/members/org-chart";

import { topicById } from "./topics";

/* ------------------------------------------------------------------ */
/*  Tickets                                                            */
/*                                                                     */
/*  Two kinds of request, one queue:                                   */
/*                                                                     */
/*    ISSUE        anyone. A department request: the topic picks       */
/*                 Finance, Research & Innovation or Engineering (see  */
/*                 `topics`). Starts with that department's lead and   */
/*                 climbs its ranks when escalated, with Internal      */
/*                 Management as the last desk. Issues from before     */
/*                 topics climb the raiser's own ranks instead.        */
/*    ACCESS       anyone. A rank, the Vault, a tool. Straight to      */
/*                 Internal Management.                                */
/*    ONBOARDING   Owners and Executives. A new hire's particulars,    */
/*    INTERNAL_MOVE  a promotion or transfer, or someone leaving.      */
/*    OFFBOARDING  Straight to Internal Management, who apply them.    */
/*                                                                     */
/*  Internal Management sees every ticket at every step and can step   */
/*  in on any of them. Everyone else sees the tickets they raised and  */
/*  the ones that have passed through their hands.                     */
/*                                                                     */
/*  Pure functions, so the actions and the tests read the same rules.  */
/* ------------------------------------------------------------------ */

export type TicketType = "ISSUE" | "ACCESS" | "ONBOARDING" | "INTERNAL_MOVE" | "OFFBOARDING";

export type TicketStatus = "OPEN" | "RESOLVED" | "DECLINED" | "WITHDRAWN";

export const TICKET_TYPES: readonly TicketType[] = ["ISSUE", "ACCESS", "ONBOARDING", "INTERNAL_MOVE", "OFFBOARDING"];

export const TICKET_TYPE_LABEL: Record<TicketType, string> = {
  ISSUE: "Department request",
  ACCESS: "Access request",
  ONBOARDING: "Onboarding",
  INTERNAL_MOVE: "Internal move",
  OFFBOARDING: "Offboarding",
};

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  OPEN: "Open",
  RESOLVED: "Resolved",
  DECLINED: "Declined",
  WITHDRAWN: "Withdrawn",
};

/** What someone needs access to, on an ACCESS ticket. */
export type AccessKind = "RANK" | "VAULT" | "ADMIN_TOOLS" | "OTHER";

export const ACCESS_KIND_LABEL: Record<AccessKind, string> = {
  RANK: "A different rank",
  VAULT: "The Vault",
  ADMIN_TOOLS: "Admin Tools",
  OTHER: "Something else",
};

/** Ranks a ticket can ask for. Owner is changed in Admin Tools on purpose, never by a form. */
export type TicketRank = Exclude<StoredRole, "OWNER">;
export const TICKET_RANKS: readonly TicketRank[] = ["EXECUTIVE", "MANAGER", "TEAM_LEAD", "MEMBER"];

/** The particulars each type carries, as saved. */
export type TicketFields =
  /** `subject` is the topic's label as it read then. Older issues have their own words and no topic. */
  | { type: "ISSUE"; subject: string; topic?: string }
  | { type: "ACCESS"; access: AccessKind }
  | {
      type: "ONBOARDING";
      fullName: string;
      email: string;
      jobTitle: string;
      rank: TicketRank;
      departmentId: string | null;
      /** YYYY-MM-DD. */
      startDate: string;
    }
  | {
      type: "INTERNAL_MOVE";
      subjectUid: string;
      /** null = keeps their rank. */
      rank: TicketRank | null;
      /** null = out of every department, "KEEP" = stays where they are. */
      departmentId: string | null | "KEEP";
      effectiveDate: string;
    }
  | { type: "OFFBOARDING"; subjectUid: string; lastDay: string };

/** Types the Owner and Executives raise, which go straight to Internal Management. */
const PEOPLE_TYPES: readonly TicketType[] = ["ONBOARDING", "INTERNAL_MOVE", "OFFBOARDING"];

export function typesRaisableBy(role: unknown): TicketType[] {
  const r = normaliseRole(role);
  return r === "OWNER" || r === "EXECUTIVE" ? [...TICKET_TYPES] : TICKET_TYPES.filter((t) => !PEOPLE_TYPES.includes(t));
}

/* ------------------------------------------------------------------ */
/*  Field checks                                                       */
/* ------------------------------------------------------------------ */

export const MAX_TEXT = 4000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function text(raw: unknown, max: number): string {
  return typeof raw === "string" ? raw.trim().slice(0, max) : "";
}

function date(raw: unknown): string | null {
  const s = text(raw, 10);
  if (!DATE.test(s)) return null;
  return Number.isNaN(new Date(`${s}T00:00:00Z`).getTime()) ? null : s;
}

function rank(raw: unknown): TicketRank | null {
  return (TICKET_RANKS as readonly unknown[]).includes(raw) ? (raw as TicketRank) : null;
}

export type Parsed = { ok: true; fields: TicketFields; details: string } | { ok: false; error: string };

/**
 * A raw form, checked and trimmed. People and departments are only shaped
 * here; the action checks they are in the caller's workspace.
 */
export function parseTicketInput(raw: unknown): Parsed {
  const input = (raw ?? {}) as Record<string, unknown>;
  const details = text(input.details, MAX_TEXT);

  switch (input.type) {
    case "ISSUE": {
      const topic = topicById(input.topic);
      if (!topic) return { ok: false, error: "Choose a subject, so it goes to the right department." };
      if (!details) return { ok: false, error: "Explain what you need in the details, so whoever picks it up can help." };
      return { ok: true, fields: { type: "ISSUE", subject: topic.label, topic: topic.id }, details };
    }
    case "ACCESS": {
      const access = input.access as AccessKind;
      if (!(access in ACCESS_KIND_LABEL)) return { ok: false, error: "Choose what you need access to." };
      if (!details) return { ok: false, error: "Say what you need and why." };
      return { ok: true, fields: { type: "ACCESS", access }, details };
    }
    case "ONBOARDING": {
      const fullName = text(input.fullName, 120);
      const email = text(input.email, 254).toLowerCase();
      const r = rank(input.rank);
      const startDate = date(input.startDate);
      if (!fullName) return { ok: false, error: "Add the new hire's full name." };
      if (!EMAIL.test(email)) return { ok: false, error: "Add the email address their invite should go to." };
      if (!r) return { ok: false, error: "Choose the rank they start at." };
      if (!startDate) return { ok: false, error: "Choose their start date." };
      return {
        ok: true,
        fields: {
          type: "ONBOARDING",
          fullName,
          email,
          jobTitle: text(input.jobTitle, 120),
          rank: r,
          departmentId: text(input.departmentId, 200) || null,
          startDate,
        },
        details,
      };
    }
    case "INTERNAL_MOVE": {
      const subjectUid = text(input.subjectUid, 200);
      const r = input.rank === null || input.rank === "KEEP" ? null : rank(input.rank);
      const dept = input.departmentId === "KEEP" ? "KEEP" : text(input.departmentId, 200) || null;
      const effectiveDate = date(input.effectiveDate);
      if (!subjectUid) return { ok: false, error: "Choose who is moving." };
      if (input.rank !== null && input.rank !== "KEEP" && !r) return { ok: false, error: "Choose their new rank." };
      if (r === null && dept === "KEEP") return { ok: false, error: "Change their rank, their department, or both." };
      if (!effectiveDate) return { ok: false, error: "Choose the date it takes effect." };
      return { ok: true, fields: { type: "INTERNAL_MOVE", subjectUid, rank: r, departmentId: dept, effectiveDate }, details };
    }
    case "OFFBOARDING": {
      const subjectUid = text(input.subjectUid, 200);
      const lastDay = date(input.lastDay);
      if (!subjectUid) return { ok: false, error: "Choose who is leaving." };
      if (!lastDay) return { ok: false, error: "Choose their last day." };
      return { ok: true, fields: { type: "OFFBOARDING", subjectUid, lastDay }, details };
    }
    default:
      return { ok: false, error: "Choose what kind of ticket this is." };
  }
}

/* ------------------------------------------------------------------ */
/*  Routing up the ranks                                               */
/* ------------------------------------------------------------------ */

export interface TicketStructure {
  people: ReadonlyMap<string, { role: StoredRole; departmentId: string | null }>;
  /** Org chart child → boss, Members included, already cleared of dead wires. */
  parents: Readonly<Record<string, string>>;
  /** Department → the person it names as its lead, where it names one. */
  departmentLeads?: ReadonlyMap<string, string>;
}

function levelOf(uid: string, s: TicketStructure): number {
  return rankLevel(normaliseRole(s.people.get(uid)?.role));
}

/** The first Owner, the same one every time, for when the chart doesn't reach one. */
function fallbackOwner(s: TicketStructure): string | null {
  const owners = [...s.people.entries()].filter(([, p]) => p.role === "OWNER").map(([id]) => id).sort();
  return owners[0] ?? null;
}

/**
 * Who an issue climbs through, bottom up: the people above the raiser on
 * the org chart's wires (Team Lead, Manager, Executive, Owner; the
 * department card is passed through), keeping only those who outrank the
 * raiser. If the wires never reach an Owner, the first Owner closes the
 * chain. After the last name comes Internal Management.
 */
export function escalationChain(raiserUid: string, s: TicketStructure): string[] {
  if (s.people.get(raiserUid)?.role === "OWNER") return [];

  const floor = levelOf(raiserUid, s);
  const chain: string[] = [];
  for (const uid of peopleAbove(personNodeId(raiserUid), s.parents)) {
    if (!s.people.has(uid) || chain.includes(uid) || levelOf(uid, s) <= floor) continue;
    chain.push(uid);
  }
  if (!chain.some((uid) => s.people.get(uid)?.role === "OWNER")) {
    const owner = fallbackOwner(s);
    if (owner && owner !== raiserUid && !chain.includes(owner)) chain.push(owner);
  }
  return chain;
}

/**
 * Who a request to a department climbs through, bottom up: its named lead,
 * the Team Leads and up filed in it, then whoever heads it on the org
 * chart and the people above them. The raiser is never on it, so nobody
 * is handed their own ticket. Closes with the first Owner, like
 * `escalationChain`.
 */
export function departmentChain(departmentId: string, raiserUid: string, s: TicketStructure): string[] {
  const lead = s.departmentLeads?.get(departmentId) ?? null;
  const inside = [...s.people.entries()]
    .filter(([uid, p]) => p.departmentId === departmentId && uid !== lead && levelOf(uid, s) > 0)
    .map(([uid]) => uid)
    .sort((a, b) => levelOf(a, s) - levelOf(b, s) || (a < b ? -1 : 1));
  const all = [...(lead ? [lead] : []), ...inside, ...peopleAbove(departmentNodeId(departmentId), s.parents)];

  const chain = [...new Set(all)].filter((uid) => uid !== raiserUid && s.people.has(uid));
  if (!chain.some((uid) => s.people.get(uid)?.role === "OWNER")) {
    const owner = fallbackOwner(s);
    if (owner && owner !== raiserUid) chain.push(owner);
  }
  return chain;
}

/**
 * Where an escalation goes from the person holding it: the next one up the
 * chain who outranks them and hasn't held it yet, or null for Internal
 * Management. The chain is the department's when the ticket went to one,
 * and the raiser's own otherwise.
 */
export function escalationTarget(params: {
  raiserUid: string;
  holderUid: string;
  heldBy: readonly string[];
  toDepartmentId?: string | null;
  s: TicketStructure;
}): string | null {
  const { raiserUid, holderUid, heldBy, toDepartmentId, s } = params;
  const above = levelOf(holderUid, s);
  const chain = toDepartmentId ? departmentChain(toDepartmentId, raiserUid, s) : escalationChain(raiserUid, s);
  return chain.find((uid) => !heldBy.includes(uid) && levelOf(uid, s) > above) ?? null;
}

/* ------------------------------------------------------------------ */
/*  What the viewer may do                                             */
/* ------------------------------------------------------------------ */

export interface TicketPermissions {
  note: boolean;
  resolve: boolean;
  escalate: boolean;
  withdraw: boolean;
}

/** For the Tickets page. Internal Management's own buttons live in Admin Tools. */
export function permissionsFor(params: {
  viewerId: string;
  status: TicketStatus;
  raisedBy: string;
  holderId: string | null;
}): TicketPermissions {
  const { viewerId, status, raisedBy, holderId } = params;
  const open = status === "OPEN";
  const holds = open && holderId === viewerId;
  const raised = viewerId === raisedBy;
  return {
    note: open && (holds || raised),
    resolve: holds,
    escalate: holds,
    withdraw: open && raised && !holds,
  };
}
