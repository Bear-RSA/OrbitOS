import { deskJson, readJson, withDeskCaller } from "@/lib/desk/http";
import { DESK_ID } from "@/lib/desk/ops";
import { readDeskWho } from "@/lib/desk/people";
import { canSeeLead } from "@/lib/desk/roles";
import { scanSite } from "@/lib/desk/scan";
import { readDeskLead } from "@/lib/desk/store";

/* ------------------------------------------------------------------ */
/*  A lead's current website: its social links and what Google sees   */
/*                                                                     */
/*  POST {lead, speed}  speed:true also runs Google's speed test       */
/*  No AI and no OpenRouter key: the page is read directly.            */
/* ------------------------------------------------------------------ */

export const maxDuration = 60;

export async function POST(req: Request) {
  return withDeskCaller(async (caller) => {
    const b = await readJson(req);
    const id = String(b.lead || "");
    if (!DESK_ID.test(id)) return deskJson({ error: "Bad lead" }, 400);
    try {
      const [lead, who] = await Promise.all([readDeskLead(caller.orgId, id), readDeskWho(caller.orgId, caller.uid)]);
      if (!lead || !canSeeLead(lead, who)) return deskJson({ error: "Lead not found" }, 404);
      return deskJson(await scanSite(lead, b.speed === true));
    } catch (err) {
      const e = err as Error & { status?: number };
      if (!e.status) console.error("[Desk] Website scan failed:", err);
      return deskJson({ error: e.status ? e.message : "Could not read their website" }, e.status || 500);
    }
  });
}
