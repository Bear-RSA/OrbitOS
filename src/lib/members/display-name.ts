import { adminDb } from "@/lib/firebase/admin";
import { readDeskCollections } from "@/lib/desk/store";

/* ------------------------------------------------------------------ */
/*  Display names                                                      */
/*                                                                     */
/*  The sales desk knows people by their display name: a lead's owner, */
/*  a proposal's author and a commission payout's rep are names. So a  */
/*  name is not free to take inside a workspace: taking a colleague's  */
/*  name would hide both people's leads (they become namesakes), and   */
/*  taking a former colleague's would hand over the leads, proposals   */
/*  and commission still filed under it. Names are therefore changed   */
/*  only through the server, which checks them here.                   */
/* ------------------------------------------------------------------ */

export const cleanDisplayName = (raw: unknown) => String(raw ?? "").replace(/\s+/g, " ").trim();
const same = (a: unknown, b: string) => cleanDisplayName(a).toLowerCase() === b.toLowerCase();

/**
 * Why `name` can't be used by `uid` in `orgId`, or null when it can. The person's own current
 * name is always theirs to keep.
 */
export async function nameRefusal(orgId: string, uid: string, name: string, current = ""): Promise<string | null> {
  if (name.length < 2 || name.length > 80) return "Use a name between 2 and 80 characters.";
  if (!orgId || same(current, name)) return null;

  const members = await adminDb.collection("users").where("orgId", "==", orgId).select("name").get();
  if (members.docs.some((d) => d.id !== uid && same(d.data().name, name))) {
    return `Someone in this workspace already goes by ${name}. Add a surname or initial so people can tell you apart.`;
  }

  // Names still on desk records belong to whoever earned them, including people who have left.
  try {
    const { leads, proposals, payouts } = await readDeskCollections(orgId, ["leads", "proposals", "payouts"]);
    const onRecords = [...leads.map((l) => l.owner), ...proposals.map((p) => p.by), ...payouts.map((p) => p.rep)];
    if (onRecords.some((n) => same(n, name))) {
      return `${name} is already on leads or proposals in this workspace. Add a surname or initial so people can tell you apart.`;
    }
  } catch (err) {
    // A workspace without the desk has nothing filed under names.
    console.warn("[DisplayName] Could not read the desk records:", (err as Error).message);
  }
  return null;
}
