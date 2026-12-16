import { deskJson, withDeskCaller } from "@/lib/desk/http";
import { SUGGEST, TEMPLATES } from "@/lib/desk/premium.js";

/* ------------------------------------------------------------------ */
/*  The premium concept-site templates the generator picks from         */
/*  Public-safe metadata only; thumbnails are in public/desk/tpl/.     */
/* ------------------------------------------------------------------ */

type Tpl = { name: string; mood: string; fits: string; accent: string; dark?: boolean };

export async function GET() {
  return withDeskCaller(async () =>
    deskJson({
      templates: Object.entries(TEMPLATES as Record<string, Tpl>).map(([id, t]) => ({
        id,
        name: t.name,
        mood: t.mood,
        fits: t.fits,
        accent: t.accent,
        dark: !!t.dark,
        thumb: "/desk/tpl/" + id + ".jpg",
      })),
      suggest: SUGGEST,
    })
  );
}
