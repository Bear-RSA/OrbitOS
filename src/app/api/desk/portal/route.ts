import { deskJson, readJson, withDeskAdmin } from "@/lib/desk/http";
import { DESK_ID, DeskOpError } from "@/lib/desk/ops";
import { readDeskWho } from "@/lib/desk/people";
import { makePortalLink, portalLinkFor, revokePortal } from "@/lib/desk/portal-store";
import { viewFor } from "@/lib/desk/roles";
import { mutateDesk, readDeskLead, readDeskState } from "@/lib/desk/store";
import { planAllows, resolveOrgPlan } from "@/lib/auth/permissions";

/* ------------------------------------------------------------------ */
/*  Sharing a client portal (lib/desk/portal)                          */
/*                                                                     */
/*  GET  ?lead=<id>                    the client's working link, or   */
/*                                     null                            */
/*  POST {lead, action: "make"}        a new link; the old one stops   */
/*  POST {lead, action: "off"}         no link works any more          */
/*                                                                     */
/*  Owners and executives only: the portal shows the client's          */
/*  invoices, which only they see on the desk.                         */
/* ------------------------------------------------------------------ */

const REFUSAL = "Only an Owner or executive can share a client portal";

export async function GET(req: Request) {
  return withDeskAdmin(REFUSAL, async (caller) => {
    const lead = String(new URL(req.url).searchParams.get("lead") || "");
    if (!DESK_ID.test(lead)) return deskJson({ error: "Pick a client" }, 400);
    try {
      return deskJson({ link: await portalLinkFor(caller.orgId, lead) });
    } catch (err) {
      console.error("[Desk] Could not read a portal link:", err);
      return deskJson({ error: "Could not read the portal link" }, 500);
    }
  });
}

export async function POST(req: Request) {
  return withDeskAdmin(REFUSAL, async (caller) => {
    const b = await readJson(req);
    const lead = String(b.lead || "");
    if (!DESK_ID.test(lead)) return deskJson({ error: "Pick a client" }, 400);
    try {
      const who = await readDeskWho(caller.orgId, caller.uid);
      const l = await readDeskLead(caller.orgId, lead);
      if (!l) return deskJson({ error: "That client is not on your desk." }, 404);

      if (b.action === "make") {
        if (!planAllows(await resolveOrgPlan(caller.orgId), "portal")) {
          return deskJson({ error: "The client portal comes with Starter, Growth and Business." }, 403);
        }
        const link = await makePortalLink(caller.orgId, lead, caller.name);
        const renewed = Boolean(l.portal && typeof l.portal === "object");
        await mutateDesk(
          caller.orgId,
          [
            {
              col: "leads",
              id: lead,
              set: { portal: { at: new Date(link.createdAt).toISOString(), by: caller.name, until: new Date(link.until).toISOString().slice(0, 10) } },
              push: { field: "log", item: { text: renewed ? "Client portal: made a new link. The old one no longer works." : "Client portal: link made to share with the client." } },
            },
          ],
          caller.name,
          who
        );
        return deskJson({ link, state: viewFor(await readDeskState(caller.orgId), who), me: caller.name, role: who.role });
      }

      if (b.action === "off") {
        await revokePortal(caller.orgId, lead);
        await mutateDesk(
          caller.orgId,
          [{ col: "leads", id: lead, set: { portal: null }, push: { field: "log", item: { text: "Client portal: switched off. The link no longer works." } } }],
          caller.name,
          who
        );
        return deskJson({ link: null, state: viewFor(await readDeskState(caller.orgId), who), me: caller.name, role: who.role });
      }

      return deskJson({ error: "Unknown action" }, 400);
    } catch (err) {
      if (err instanceof DeskOpError) return deskJson({ error: err.message }, err.status);
      console.error("[Desk] Could not change a portal link:", err);
      return deskJson({ error: "Could not change the portal link" }, 500);
    }
  });
}
