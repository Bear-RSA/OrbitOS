import { aiReady, makeImage, writeCopy } from "@/lib/desk/ai";
import { deskJson, readJson, withDeskCaller } from "@/lib/desk/http";
import { DESK_ID } from "@/lib/desk/ops";
import { readDeskWho } from "@/lib/desk/people";
import { canSeeLead } from "@/lib/desk/roles";
import { readDeskLead } from "@/lib/desk/store";

/* ------------------------------------------------------------------ */
/*  AI help for the concept-website generator                          */
/*                                                                     */
/*  POST {action: "copy", lead}                                        */
/*       website copy written from the lead and its current website    */
/*  POST {action: "image", lead, prompt, aspect}                       */
/*       a generated photo, stored beside the lead's other site media  */
/* ------------------------------------------------------------------ */

export const maxDuration = 60;

export async function POST(req: Request) {
  return withDeskCaller(async (caller) => {
    if (!aiReady()) return deskJson({ error: "AI is not connected yet: add OPENROUTER_API_KEY on Vercel." }, 503);
    const b = await readJson(req);
    const id = String(b.lead || "");
    if (!DESK_ID.test(id)) return deskJson({ error: "Bad lead" }, 400);
    try {
      const [lead, who] = await Promise.all([readDeskLead(caller.orgId, id), readDeskWho(caller.orgId, caller.uid)]);
      if (!lead || !canSeeLead(lead, who)) return deskJson({ error: "Lead not found" }, 404);
      if (b.action === "copy") return deskJson(await writeCopy(lead));
      if (b.action === "image") {
        const prompt = String(b.prompt || "").trim().slice(0, 900);
        if (prompt.length < 12) return deskJson({ error: "Describe the picture in a sentence or two" }, 400);
        const aspect = b.aspect === "4:5" || b.aspect === "1:1" ? b.aspect : "16:9";
        return deskJson(await makeImage(caller.orgId, id, prompt, aspect));
      }
      return deskJson({ error: "Unknown action" }, 400);
    } catch (err) {
      const e = err as Error & { status?: number };
      if (!e.status) console.error("[Desk] AI request failed:", err);
      return deskJson({ error: e.status ? e.message : "AI request failed" }, e.status || 500);
    }
  });
}
