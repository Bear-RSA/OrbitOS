import { requireCaller, type Caller } from "@/lib/auth/caller";
import { isDeskOrg } from "./access-client";

export { isDeskOrg };

/* ------------------------------------------------------------------ */
/*  Sales desk access                                                  */
/*                                                                     */
/*  The sales desk (leads, tenders, proposals, money, documents) is    */
/*  MiraiStack's own, not an OrbitOS product feature. It belongs to    */
/*  one workspace, named by NEXT_PUBLIC_SALES_DESK_ORG_ID, and every   */
/*  member of that workspace may use it. Members of any other          */
/*  workspace are told it isn't there.                                 */
/*                                                                     */
/*  The id is public on purpose: the nav reads it to decide whether to */
/*  show the desk. It grants nothing. The check that matters is this   */
/*  one, run on the server against the session cookie.                 */
/* ------------------------------------------------------------------ */

/**
 * The caller, required to be signed in and a member of the desk's workspace.
 * `status` is the HTTP status a route handler should answer with on failure.
 */
export async function requireDeskCaller(): Promise<
  | (Extract<Caller, { ok: true }> & { status: 200 })
  | { ok: false; error: string; status: 401 | 404 }
> {
  const caller = await requireCaller();
  if (!caller.ok) return { ok: false, error: caller.error, status: 401 };
  if (!isDeskOrg(caller.orgId)) return { ok: false, error: "Not found.", status: 404 };
  return { ...caller, status: 200 };
}
