import { deskJson, readJson, withDeskAdmin } from "@/lib/desk/http";
import { cleanLogo, MAX_LOGO_CHARS } from "@/lib/desk/paper-look";
import { saveDeskLogo } from "@/lib/desk/store";

/* ------------------------------------------------------------------ */
/*  The logo on the company's papers                                   */
/*                                                                     */
/*  POST {logo: "data:image/png;base64,..."}  saves it                 */
/*  POST {logo: ""}                           removes it               */
/*                                                                     */
/*  The desk shrinks the picture before it sends it. Only PNG, JPEG    */
/*  and WebP whose bytes match their type are kept: the logo is drawn  */
/*  into every invoice, receipt, payslip and proposal.                 */
/*  Colours, typeface and footers are ordinary settings (settings/     */
/*  brand), saved with the desk's patches.                             */
/* ------------------------------------------------------------------ */

export async function POST(req: Request) {
  return withDeskAdmin("Only an admin can change the company's branding", async (caller) => {
    const b = await readJson(req);
    const raw = typeof b.logo === "string" ? b.logo : "";
    const logo = raw ? cleanLogo(raw) : "";
    if (raw && !logo) {
      return deskJson(
        { error: raw.length > MAX_LOGO_CHARS ? "That logo is too big. Use a smaller picture." : "Use a PNG, JPEG or WebP picture for the logo." },
        400
      );
    }
    await saveDeskLogo(caller.orgId, logo, caller.name);
    return deskJson({ ok: true, logo });
  });
}
