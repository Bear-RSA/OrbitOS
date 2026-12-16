import { mediaError, siteFolder, stamp, storeBytes } from "./media-store";
import type { DeskDoc } from "./ops";
import { finalUrl, publicFetch, siteUrl } from "./web-fetch";

/* ------------------------------------------------------------------ */
/*  The client's own logo for their concept site                       */
/*                                                                     */
/*  Brought over from the standalone desk (Mirai2027 platform/api/     */
/*  _logo.js). Found on their website or uploaded by the team; either  */
/*  way copied into the lead's site folder, never hotlinked.           */
/* ------------------------------------------------------------------ */

const TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "image/gif": "gif",
};
const BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  svg: "image/svg+xml",
  gif: "image/gif",
};
const NOT_OURS =
  /client|partner|sponsor|award|badge|payment|visa|mastercard|paypal|payfast|trust|certif|member|affiliat|whatsapp|facebook|instagram|twitter|linkedin|youtube|tiktok|google|apple|play-?store|app-?store|flag|icon-|arrow|loader|spinner/i;

const attr = (tag: string, k: string) => {
  const m = new RegExp("\\s" + k + "\\s*=\\s*(\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i").exec(tag);
  return m ? (m[2] ?? m[3] ?? m[4] ?? "") : "";
};
const ent = (s: string) => s.replace(/&amp;/g, "&").replace(/&#0*38;/g, "&");

type Candidate = { url?: string; inline?: string; score: number; why: string };

/** Everything on the page that could be the logo, best first. */
function candidates(html: string, base: string, name: string): Candidate[] {
  const words = String(name || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3);
  const head = html.search(/<\/header>/i);
  const out: Candidate[] = [];
  const add = (u: string, score: number, why: string) => {
    if (!u || /^data:/i.test(u)) return;
    try {
      out.push({ url: new URL(ent(u), base).href, score, why });
    } catch {
      /* not a usable address */
    }
  };
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const pos = m.index ?? 0;
    const src =
      attr(tag, "src") ||
      attr(tag, "data-src") ||
      attr(tag, "data-lazy-src") ||
      (attr(tag, "srcset").split(",").pop() || "").trim().split(/\s+/)[0];
    if (!src) continue;
    const hay = (attr(tag, "class") + " " + attr(tag, "id") + " " + attr(tag, "alt") + " " + src).toLowerCase();
    let s = 0;
    if (/logo/.test(hay)) s += 6;
    if (/brand|site-?title|custom-logo|navbar-brand/.test(hay)) s += 3;
    if (words.some((w) => hay.includes(w))) s += 2;
    if (head > 0 && pos < head) s += 3;
    else if (pos < html.length * 0.15) s += 1;
    // a logo inside a link to the home page
    const before = html.slice(Math.max(0, pos - 300), pos);
    if (/<a\b[^>]*href\s*=\s*["']?(\/|https?:\/\/[^"'/]+\/?)["'\s>][^>]*>\s*(<[^>]+>\s*)*$/i.test(before)) s += 2;
    if (NOT_OURS.test(src) || /\/(clients?|partners?|sponsors?)\//i.test(src)) s -= 10;
    if (/\.gif(\?|$)/i.test(src)) s -= 2;
    if (s >= 5) add(src, s, "img");
  }
  const svg = /<(a|div|span)\b[^>]*(logo|brand)[^>]*>\s*(<[^>]+>\s*)*?(<svg\b[\s\S]{40,40000}?<\/svg>)/i.exec(html);
  if (svg) out.push({ inline: svg[4], score: 7, why: "svg" });
  // Icons are a last resort: square marks, but the business's own.
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const rel = attr(m[0], "rel").toLowerCase();
    const href = attr(m[0], "href");
    if (/apple-touch-icon/.test(rel)) add(href, 2, "touch-icon");
    else if (/\bicon\b/.test(rel) && /(192|180|256|512)/.test(attr(m[0], "sizes") + href)) add(href, 1, "icon");
  }
  return out.sort((a, b) => b.score - a.score);
}

/** SVG is shown through an <img> tag, where scripts never run, but strip anything active anyway. */
const cleanSvg = (s: string) =>
  s
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href\s*=\s*["'])\s*javascript:[^"']*/gi, "$1#");

async function store(orgId: string, leadId: string, buf: Buffer, type: string): Promise<string> {
  const ext = TYPES[type];
  if (!ext) throw mediaError("Use a PNG, JPG, WebP or SVG file");
  if (buf.length < 120) throw mediaError("That file is too small to be a logo");
  if (buf.length > 3 * 1024 * 1024) throw mediaError("The logo must be under 3 MB");
  if (ext === "svg") {
    const s = buf.toString("utf8");
    if (!/<svg[\s>]/i.test(s)) throw mediaError("That SVG file could not be read");
    buf = Buffer.from(cleanSvg(s.includes("xmlns=") ? s : s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"')));
  }
  return storeBytes(buf, type, `${siteFolder(orgId, leadId)}/logo-${stamp()}`);
}

export async function findLogo(orgId: string, l: DeskDoc, leadId: string) {
  if (!l.site) throw mediaError("This lead has no website to look at. Upload the logo instead.");
  const page = siteUrl(l.site);
  let r: Response;
  try {
    r = await publicFetch(page.href);
  } catch {
    throw mediaError("Their website did not answer. Upload the logo instead.", 502);
  }
  if (!r.ok) throw mediaError(`Their website answered with an error (${r.status}). Upload the logo instead.`, 502);
  const html = (await r.text()).slice(0, 1500000);
  const g = l.gen as { d?: { name?: string } } | undefined;
  const list = candidates(html, finalUrl(r, page.href), String(g?.d?.name || l.name || ""));
  for (const c of list.slice(0, 6)) {
    try {
      if (c.inline) return { url: await store(orgId, leadId, Buffer.from(c.inline), "image/svg+xml"), how: "svg on their site" };
      if (!c.url) continue;
      const f = await publicFetch(c.url);
      if (!f.ok) continue;
      let type = String(f.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (!TYPES[type]) {
        const e = (/\.(png|jpe?g|webp|svg|gif)(\?|$)/i.exec(c.url) || [])[1];
        type = e ? BY_EXT[e.toLowerCase()] : "";
      }
      if (!TYPES[type]) continue;
      const buf = Buffer.from(await f.arrayBuffer());
      if (buf.length < 300) continue;
      return {
        url: await store(orgId, leadId, buf, type),
        how: c.why === "img" ? "logo image on their site" : "their site icon (no full logo found)",
        from: c.url,
      };
    } catch {
      /* try the next one */
    }
  }
  throw mediaError("No logo found on their website. Upload it instead.", 404);
}

export async function uploadLogo(orgId: string, leadId: string, data: unknown, type: unknown) {
  const b64 = String(data || "").replace(/^data:[^,]*,/, "");
  const url = await store(orgId, leadId, Buffer.from(b64, "base64"), String(type || "").toLowerCase());
  return { url, how: "uploaded" };
}
