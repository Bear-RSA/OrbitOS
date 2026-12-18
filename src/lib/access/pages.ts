import { normaliseRole } from "@/lib/members/rank";

/* ------------------------------------------------------------------ */
/*  Page access                                                        */
/*                                                                     */
/*  Which parts of OrbitOS one person may open, ticked for them in     */
/*  Admin Tools. Stored as `users/{uid}.pageAccess`, a list of the     */
/*  keys below, which only the server can write.                       */
/*                                                                     */
/*    no list    everything. People who joined before this existed     */
/*               keep what they had.                                   */
/*    a list     those pages and no others, so a page added to         */
/*               OrbitOS later stays closed until someone ticks it.    */
/*    an Owner   everything, whatever the list says.                   */
/*                                                                     */
/*  Dashboard, Settings and the person's own profile are always open.  */
/*                                                                     */
/*  Pure functions, so the nav, the server and the tests read the same */
/*  rule. `mayOpen` in firestore.rules is its mirror: change both.     */
/* ------------------------------------------------------------------ */

export const PAGE_KEYS = ["desk", "projects", "calendar", "teams", "messages", "tickets", "vault"] as const;
export type PageKey = (typeof PAGE_KEYS)[number];

export const PAGE_LABEL: Record<PageKey, string> = {
  desk: "Sales desk",
  projects: "Projects",
  calendar: "Calendar",
  teams: "Teams",
  messages: "Messages",
  tickets: "Tickets",
  vault: "Vault",
};

/** What someone may do on the sales desk. Admins see tenders and company money. */
export type DeskLevel = "none" | "employee" | "admin";

/** One person's access, as it is ticked. `desk` is in `pages` exactly when the level isn't "none". */
export interface AccessGrant {
  pages: PageKey[];
  desk: DeskLevel;
}

interface Holder {
  role?: unknown;
  pageAccess?: unknown;
}

export function canOpenPage(person: Holder | null | undefined, page: PageKey): boolean {
  if (!person) return false;
  if (normaliseRole(person.role) === "OWNER") return true;
  if (person.pageAccess === undefined || person.pageAccess === null) return true;
  return Array.isArray(person.pageAccess) && person.pageAccess.includes(page);
}

/** Every page this person may open, in menu order. */
export function pagesOf(person: Holder): PageKey[] {
  return PAGE_KEYS.filter((page) => canOpenPage(person, page));
}

/** Transcripts are reached from Messages, so they open and close with it. */
const PAGE_PATHS: readonly [string, PageKey][] = [
  ["/desk", "desk"],
  // Accounting is the desk's money, in a tab of its own, so it opens with the desk.
  ["/accounting", "desk"],
  ["/projects", "projects"],
  ["/calendar", "calendar"],
  ["/teams", "teams"],
  // The virtual office is a view of the team, so it opens with Teams.
  ["/office", "teams"],
  ["/messages", "messages"],
  ["/transcripts", "messages"],
  ["/tickets", "tickets"],
  ["/vault", "vault"],
];

/** The page a path belongs to, or null when it is open to everyone. */
export function pageForPath(pathname: string): PageKey | null {
  const hit = PAGE_PATHS.find(([path]) => pathname === path || pathname.startsWith(`${path}/`));
  return hit ? hit[1] : null;
}

const DESK_LEVELS: readonly string[] = ["none", "employee", "admin"];

/** A grant from the browser, checked, or null when it isn't one. */
export function parseAccessGrant(input: unknown, salesDesk: boolean): AccessGrant | null {
  if (!input || typeof input !== "object") return null;
  const { pages, desk } = input as Record<string, unknown>;
  if (!Array.isArray(pages) || !pages.every((p) => (PAGE_KEYS as readonly unknown[]).includes(p))) return null;
  if (typeof desk !== "string" || !DESK_LEVELS.includes(desk)) return null;

  // Only one workspace has the desk; elsewhere it cannot be given.
  const level = salesDesk ? (desk as DeskLevel) : "none";
  return {
    pages: PAGE_KEYS.filter((page) => (page === "desk" ? level !== "none" : pages.includes(page))),
    desk: level,
  };
}

export type AccessPresetId = "sales" | "developer" | "operations" | "everything";

/** Starting points. Every box can still be changed after picking one. */
export const ACCESS_PRESETS: readonly { id: AccessPresetId; label: string; grant: AccessGrant }[] = [
  {
    id: "sales",
    label: "Sales",
    grant: { pages: ["desk", "calendar", "teams", "messages", "tickets"], desk: "employee" },
  },
  {
    id: "developer",
    label: "Developer",
    grant: { pages: ["projects", "calendar", "teams", "messages", "tickets"], desk: "none" },
  },
  {
    id: "operations",
    label: "Operations",
    grant: { pages: ["projects", "calendar", "teams", "messages", "tickets", "vault"], desk: "none" },
  },
  { id: "everything", label: "Everything", grant: { pages: [...PAGE_KEYS], desk: "employee" } },
];

/** For someone invited without a choice being made: enough to talk to people and ask for more. */
export const BASIC_ACCESS: AccessGrant = { pages: ["calendar", "teams", "messages", "tickets"], desk: "none" };

/** A grant in one line, for a list row. */
export function describeAccess(grant: AccessGrant, salesDesk: boolean): string {
  const offered = PAGE_KEYS.filter((page) => salesDesk || page !== "desk");
  const pages = offered.filter((page) => grant.pages.includes(page));
  const desk = salesDesk && grant.desk === "admin" ? " · desk admin" : "";
  if (pages.length === 0) return "Dashboard only";
  if (pages.length === offered.length) return `All pages${desk}`;
  return `${pages.map((page) => PAGE_LABEL[page]).join(", ")}${desk}`;
}
