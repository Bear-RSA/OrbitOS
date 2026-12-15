/* ------------------------------------------------------------------ */
/*  Which workspace has the sales desk, for the browser.               */
/*                                                                     */
/*  Decides only what is shown (the nav icon, the /desk frame). The    */
/*  server repeats the check on every request in `access.ts`.          */
/* ------------------------------------------------------------------ */

const DESK_ORG_ID = (process.env.NEXT_PUBLIC_SALES_DESK_ORG_ID || "").trim();

/** The workspace that owns the sales desk, or "" when none is configured. */
export function deskOrgId(): string {
  return DESK_ORG_ID;
}

export function isDeskOrg(orgId: string | undefined | null): boolean {
  return Boolean(DESK_ORG_ID && orgId && orgId === DESK_ORG_ID);
}
