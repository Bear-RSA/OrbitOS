import { deskJson, readJson, withDeskCaller } from "@/lib/desk/http";
import { findLogo, uploadLogo } from "@/lib/desk/logo";
import { DESK_ID } from "@/lib/desk/ops";
import { readDeskWho } from "@/lib/desk/people";
import { canSeeLead } from "@/lib/desk/roles";
import { readDeskLead } from "@/lib/desk/store";

/* ------------------------------------------------------------------ */
/*  The client's logo for their concept site                           */
/*                                                                     */
/*  POST {lead, action: "find"}                looks on their website  */
/*  POST {lead, action: "upload", data, type}  a file the team uploads */
/*       (PNG, JPG, WebP or SVG, base64, under 3 MB)                   */
/* ------------------------------------------------------------------ */

export const maxDuration = 30;

export async function POST(req: Request) {
  return withDeskCaller(async (caller) => {
    const b = await readJson(req);
    const id = String(b.lead || "");
    if (!DESK_ID.test(id)) return deskJson({ error: "Bad lead" }, 400);
    try {
      const [lead, who] = await Promise.all([readDeskLead(caller.orgId, id), readDeskWho(caller.orgId, caller.uid)]);
      if (!lead || !canSeeLead(lead, who)) return deskJson({ error: "Lead not found" }, 404);
      if (b.action === "find") return deskJson({ logo: await findLogo(caller.orgId, lead, id) });
      if (b.action === "upload") return deskJson({ logo: await uploadLogo(caller.orgId, id, b.data, b.type) });
      return deskJson({ error: "Unknown action" }, 400);
    } catch (err) {
      const e = err as Error & { status?: number };
      if (!e.status) console.error("[Desk] Logo failed:", err);
      return deskJson({ error: e.status ? e.message : "Could not get the logo" }, e.status || 500);
    }
  });
}
