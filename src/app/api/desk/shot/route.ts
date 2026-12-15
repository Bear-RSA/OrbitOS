import { cloudinary } from "@/lib/cloudinary";
import { deskJson, readJson, withDeskCaller } from "@/lib/desk/http";
import { DESK_ID } from "@/lib/desk/ops";
import { readDeskWho } from "@/lib/desk/people";
import { canSeeLead } from "@/lib/desk/roles";
import { assertPublicHost, domainOf, isDomain, phoneScreenshot } from "@/lib/desk/screenshot";
import { readDeskLead } from "@/lib/desk/store";

/* ------------------------------------------------------------------ */
/*  Screenshots for the before-and-after slider                        */
/*                                                                     */
/*  POST {lead, which: "before"|"after"}         photographs the site  */
/*  POST {lead, which: "before", data: base64}   stores an upload      */
/*                                                                     */
/*  They go beside the lead's hero media in Cloudinary, the folder     */
/*  `site-page.js` accepts pictures from.                              */
/* ------------------------------------------------------------------ */

/* Vercel refuses request bodies over 4.5 MB, and base64 adds a third. */
const MAX = 3 * 1024 * 1024;

export const maxDuration = 60;

function explain(message: string): string {
  const m = message.split("\n")[0];
  if (/ERR_NAME_NOT_RESOLVED|ENOTFOUND/i.test(m))
    return "Their site address does not resolve, so there is nothing to photograph. Upload a screenshot instead.";
  if (/ERR_CONNECTION|ECONNREFUSED|ERR_CERT|ERR_SSL/i.test(m))
    return `Their site would not open (${m.slice(0, 80)}). Upload a screenshot instead.`;
  return `Could not take the screenshot: ${m.slice(0, 120)}`;
}

export async function POST(req: Request) {
  return withDeskCaller(async (caller) => {
    const b = await readJson(req);
    const id = String(b.lead || "");
    const which = b.which === "after" ? "after" : "before";
    if (!DESK_ID.test(id)) return deskJson({ error: "Bad lead" }, 400);

    try {
      const [lead, who] = await Promise.all([readDeskLead(caller.orgId, id), readDeskWho(caller.orgId, caller.uid)]);
      if (!lead || !canSeeLead(lead, who)) return deskJson({ error: "Lead not found" }, 404);

      let file: Buffer;
      let type = "image/jpeg";
      let src: string;

      if (b.data) {
        file = Buffer.from(String(b.data), "base64");
        if (!file.length || file.length > MAX) return deskJson({ error: "The screenshot must be under 3 MB" }, 400);
        const png = file.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
        const jpeg = file[0] === 0xff && file[1] === 0xd8;
        if (!png && !jpeg) return deskJson({ error: "Upload a PNG or JPEG picture" }, 400);
        if (png) type = "image/png";
        src = "uploaded";
      } else if (which === "after") {
        if (!lead.gen) return deskJson({ error: "Create the website first" }, 400);
        src = `${new URL(req.url).origin}/s/${id}`;
        // The query keeps a cached copy of the old page out of the picture.
        file = await phoneScreenshot(`${src}?shot=${Date.now()}`, ".notice{display:none!important}");
      } else {
        const domain = domainOf((lead.gen as { site?: unknown } | undefined)?.site || lead.site);
        if (!isDomain(domain)) return deskJson({ error: "This lead has no website address to photograph" }, 400);
        await assertPublicHost(domain);
        src = `https://${domain}`;
        try {
          file = await phoneScreenshot(src);
        } catch {
          src = `http://${domain}`;
          file = await phoneScreenshot(src);
        }
      }

      const stored = await cloudinary.uploader.upload(`data:${type};base64,${file.toString("base64")}`, {
        resource_type: "image",
        public_id: `orbitos/desk/${caller.orgId}/sites/${id}/shot-${which}-${Date.now().toString(36)}`,
        overwrite: true,
      });
      return deskJson({ shot: { url: stored.secure_url, at: new Date().toISOString(), src } });
    } catch (err) {
      console.error("[Desk] Could not take a screenshot:", err);
      return deskJson({ error: explain((err as Error)?.message || "unknown error") }, 502);
    }
  });
}
