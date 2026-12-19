import { pageRefusal, requireCaller, type Caller } from "@/lib/auth/caller";
import { hasDesk, isDeskOrg } from "./access-client";

export { hasDesk, isDeskOrg };

/* ------------------------------------------------------------------ */
/*  Sales desk access                                                  */
/*                                                                     */
/*  Every workspace has its own desk (leads, invoices, accounting, HR  */
/*  and payroll), for the members given it in Admin Tools. What it     */
/*  opens follows the plan. MiraiStack's own workspace, named by       */
/*  NEXT_PUBLIC_SALES_DESK_ORG_ID, also has the agency tools: routes   */
/*  for those use withHomeDesk (lib/desk/http).                        */
/*                                                                     */
/*  The id is public on purpose: the nav reads it to decide whether to */
/*  show the desk. It grants nothing. The check that matters is this   */
/*  one, run on the server against the session cookie.                 */
/* ------------------------------------------------------------------ */

/**
 * The caller, required to be signed in, in a workspace, and given the desk.
 * `status` is the HTTP status a route handler should answer with on failure.
 */
export async function requireDeskCaller(): Promise<
  | (Extract<Caller, { ok: true }> & { status: 200 })
  | { ok: false; error: string; status: 401 | 403 | 404 }
> {
  const caller = await requireCaller();
  if (!caller.ok) return { ok: false, error: caller.error, status: 401 };
  if (!hasDesk(caller.orgId)) return { ok: false, error: "Not found.", status: 404 };
  if (!caller.pages.includes("desk")) return { ok: false, error: pageRefusal("desk"), status: 403 };
  return { ...caller, status: 200 };
}
