/* ------------------------------------------------------------------ */
/*  Which workspace has the sales desk, for the browser.               */
/*                                                                     */
/*  Decides only what is shown (the nav icon, the /desk frame). The    */
/*  server repeats the check on every request in `access.ts`.          */
/* ------------------------------------------------------------------ */

const DESK_ORG_ID = (process.env.NEXT_PUBLIC_SALES_DESK_ORG_ID || "").trim();

/**
 * Every workspace has its own desk: leads, invoices, accounting, HR and
 * payroll, opened by its plan (lib/auth/permissions: planAllows). The
 * home workspace below is MiraiStack's, which also has the agency tools
 * (concept websites, tenders, events and content) and the whole desk
 * whatever its plan.
 */
export function hasDesk(orgId: string | undefined | null): boolean {
  return Boolean(orgId);
}

/** MiraiStack's own workspace (the home desk), or "" when none is configured. */
export function deskOrgId(): string {
  return DESK_ORG_ID;
}

/** True for MiraiStack's own workspace only. Use hasDesk for "has a desk". */
export function isDeskOrg(orgId: string | undefined | null): boolean {
  return Boolean(DESK_ORG_ID && orgId && orgId === DESK_ORG_ID);
}
