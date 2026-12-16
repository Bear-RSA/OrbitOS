import { mediaError, siteFolder, stamp, storeBytes } from "./media-store";
import type { DeskDoc } from "./ops";
import { publicFetch, siteUrl } from "./web-fetch";

/* ------------------------------------------------------------------ */
/*  AI help for the concept-website generator, through OpenRouter      */
/*                                                                     */
/*  Brought over from the standalone desk (Mirai2027 platform/api/     */
/*  ai.js). The key is only ever OPENROUTER_API_KEY on the server.     */
/* ------------------------------------------------------------------ */

const KEY = () => (process.env.OPENROUTER_API_KEY || "").trim();
const TEXT_MODEL = () => process.env.OPENROUTER_TEXT_MODEL || "anthropic/claude-sonnet-5.5";
const IMAGE_MODEL = () => process.env.OPENROUTER_IMAGE_MODEL || "google/gemini-nano-banana-3";
const OR = "https://openrouter.ai/api/v1";

export const aiReady = () => !!KEY();

const headers = () => ({
  Authorization: "Bearer " + KEY(),
  "Content-Type": "application/json",
  "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "https://www.orbit-os.co.za",
  "X-Title": "OrbitOS sales desk",
});

async function orError(r: Response) {
  const j = (await r.json().catch(() => null)) as { error?: { message?: string } } | null;
  const m = j?.error?.message || "HTTP " + r.status;
  if (r.status === 401) return mediaError("The OpenRouter key was refused. Check OPENROUTER_API_KEY on Vercel.", 502);
  if (r.status === 402) return mediaError("The OpenRouter key is out of credit.", 502);
  if (r.status === 429) return mediaError("OpenRouter is busy; try again in a minute.", 503);
  return mediaError("OpenRouter: " + String(m).slice(0, 200), 502);
}

/** Plain text of the business's current website, so the copy uses their real services. */
async function siteText(site: unknown): Promise<string> {
  try {
    const r = await publicFetch(siteUrl(site).href, 9000, "text/html");
    if (!r.ok || !/text\/html/i.test(r.headers.get("content-type") || "")) return "";
    const html = (await r.text()).slice(0, 600000);
    return html
      .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 9000);
  } catch {
    return "";
  }
}

const COPY_RULES = `You write the copy for a one-page concept website that a Durban web studio (MiraiStack) shows a local South African business as part of a sales proposal.
Rules:
- Use only facts present in the business data or their current website text. Never invent prices, years in business, awards, client counts, ratings, testimonials, staff names, qualifications or statistics.
- If the website text lists their services, use those services and their real names. Otherwise write services typical for the sector, plainly described.
- South African English (colour, centre). Plain, warm, specific. No hype words (elevate, unlock, seamless, cutting-edge, world-class, bespoke, journey, solutions). No em dashes. No exclamation marks.
- headline: at most 9 words; say what they do and for whom or where. Not a slogan.
- intro: one or two sentences, at most 34 words.
- about: 2 to 3 sentences about the business, from the facts given; if almost nothing is known, describe how they work with customers without inventing facts.
- services: 4 to 6 items, each {"t": title (2-5 words), "d": one sentence, at most 18 words}.
- steps: exactly 3 strings, each "Short title|one sentence".
- facts: up to 3 short true facts shown under the hero buttons (area, hours, languages, a real service promise from their site), each a complete phrase under 55 characters (name at most four areas). No numbers you were not given.
- servicesTitle, aboutTitle, howTitle, contactTitle: short section headings in the business's voice.
- imagePrompt: a prompt for a photorealistic, wide 16:9 hero photograph for this business's sector in Durban. No text, no logos, no recognisable faces looking at camera, no signage. Describe light, setting and mood.
Reply with JSON only, no commentary: {"headline":"","intro":"","about":"","aboutTitle":"","servicesTitle":"","services":[{"t":"","d":""}],"howTitle":"","steps":["",""],"facts":[""],"contactTitle":"","imagePrompt":""}`;

type Gen = { d?: { name?: string; hours?: string } } | undefined;

export async function writeCopy(l: DeskDoc) {
  const g = l.gen as Gen;
  const web = l.site ? await siteText(l.site) : "";
  const data = {
    name: g?.d?.name || l.name,
    sector: l.sector || "",
    area: l.address || l.area || "Durban",
    phone: !!l.phone,
    whatsapp: !!l.wa,
    hours: g?.d?.hours || "",
    notes_on_what_they_offer: String(l.services || "").slice(0, 400),
    current_website_url: l.site || "",
    current_website_text: web || "(not available)",
  };
  // A long website can make a reply that is cut off or wrapped oddly; one quieter second try fixes most.
  let c: Record<string, unknown> | null = null;
  let cost: number | null = null;
  for (const temperature of [0.6, 0.3]) {
    const r = await fetch(OR + "/chat/completions", {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        model: TEXT_MODEL(),
        max_tokens: 3000,
        temperature,
        messages: [
          { role: "system", content: COPY_RULES },
          { role: "user", content: "Business data:\n" + JSON.stringify(data, null, 1) },
        ],
      }),
    });
    if (!r.ok) throw await orError(r);
    const j = (await r.json()) as { choices?: Array<{ message?: { content?: string } }>; usage?: { cost?: number } };
    cost = (cost ?? 0) + (j.usage?.cost ?? 0);
    const m = String(j.choices?.[0]?.message?.content || "").match(/\{[\s\S]*\}/);
    try {
      c = m ? (JSON.parse(m[0]) as Record<string, unknown>) : null;
    } catch {
      c = null;
    }
    if (c) break;
  }
  if (!c) throw mediaError("The AI reply could not be read; try again.", 502);
  // long answers end at a whole word, never on a dangling "and" or comma
  const s = (v: unknown, n: number): string => { const t = String(v ?? "").replace(/—/g, ",").replace(/\s+/g, " ").trim(); if (t.length <= n) return t; let c = t.slice(0, n + 1); c = c.slice(0, Math.max(c.lastIndexOf(" "), Math.floor(n * .6))); return c.replace(/(\s+(and|or|the|a|an|of|for|to|with|in|on|at|&|whole|entire|all|our|your|their|its))+$/i, "").replace(/[\s,;:(&-]+$/, ""); };
  const list = (v: unknown) => (Array.isArray(v) ? v : []);
  return {
    copy: {
      headline: s(c.headline, 90),
      intro: s(c.intro, 260),
      about: s(c.about, 600),
      aboutTitle: s(c.aboutTitle, 60),
      servicesTitle: s(c.servicesTitle, 60),
      howTitle: s(c.howTitle, 60),
      contactTitle: s(c.contactTitle, 60),
      services: list(c.services)
        .slice(0, 6)
        .map((x: { t?: unknown; d?: unknown }) => ({ t: s(x?.t, 50), d: s(x?.d, 160) }))
        .filter((x) => x.t),
      steps: list(c.steps).slice(0, 3).map((x) => s(x, 140)).filter(Boolean),
      facts: list(c.facts).slice(0, 3).map((x) => s(x, 60)).filter(Boolean),
      imagePrompt: s(c.imagePrompt, 600),
    },
    usedWebsite: !!web,
    model: TEXT_MODEL(),
    cost: cost || null,
  };
}

export async function makeImage(orgId: string, leadId: string, prompt: string, aspect: "16:9" | "4:5" | "1:1") {
  const frame = aspect === "4:5" ? "portrait 4:5" : aspect === "1:1" ? "square" : "wide 16:9";
  const full = `${prompt}\nPhotorealistic editorial photograph, natural light, ${frame} framing. No text, no letters, no logos, no watermarks, no signage.`;
  const r = await fetch(OR + "/images", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ model: IMAGE_MODEL(), prompt: full, response_format: "b64_json", aspect_ratio: aspect }),
  });
  if (!r.ok) throw await orError(r);
  const j = (await r.json()) as { data?: Array<{ b64_json?: string; url?: string; media_type?: string }>; usage?: { cost?: number } };
  const img = (j.data || [])[0];
  let buf: Buffer | null = null;
  let type = img?.media_type || "image/png";
  if (img?.b64_json) buf = Buffer.from(img.b64_json, "base64");
  else if (img?.url) {
    const d = await fetch(img.url);
    if (!d.ok) throw mediaError("Could not download the generated image", 502);
    buf = Buffer.from(await d.arrayBuffer());
    type = d.headers.get("content-type") || type;
  }
  if (!buf || buf.length < 1000) throw mediaError("No image came back; try a different description.", 502);
  if (!/^image\/(png|jpeg|webp)$/.test(type)) type = "image/png";
  const url = await storeBytes(buf, type, `${siteFolder(orgId, leadId)}/ai-${stamp()}`);
  return { media: { kind: "image", url, poster: url, credit: "", ai: true }, model: IMAGE_MODEL(), cost: j.usage?.cost ?? null };
}
