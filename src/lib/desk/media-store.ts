import { cloudinary } from "@/lib/cloudinary";

/* ------------------------------------------------------------------ */
/*  Files for concept websites, kept in OrbitOS's Cloudinary account   */
/*                                                                     */
/*  Everything lives under orbitos/desk/<org>/sites/<lead>/, the only  */
/*  folder the concept-site renderer (site-page.js, premium.js) will   */
/*  show media from. Files are always copied in, never hotlinked.      */
/* ------------------------------------------------------------------ */

const UA = "Mozilla/5.0 (compatible; OrbitOSDesk/1.0)";

export const siteFolder = (orgId: string, lead: string) => `orbitos/desk/${orgId}/sites/${lead}`;

/** A file name that will not collide, even for two saves in the same millisecond. */
export const stamp = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function mediaError(message: string, status = 400): Error & { status: number } {
  return Object.assign(new Error(message), { status });
}

/** Uploads bytes we already hold (an AI image, a logo, a downloaded photo); returns the https URL. */
export async function storeBytes(buf: Buffer, type: string, publicId: string): Promise<string> {
  const r = await cloudinary.uploader.upload(`data:${type};base64,${buf.toString("base64")}`, {
    resource_type: "image",
    public_id: publicId,
    overwrite: true,
  });
  return r.secure_url;
}

/**
 * Downloads a file on this server, retrying when the source rate-limits
 * shared addresses (Pixabay does now and then).
 */
export async function download(url: string, maxBytes: number): Promise<{ buf: Buffer; type: string }> {
  let r: Response | null = null;
  for (let i = 0; i < 4; i++) {
    r = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow" });
    if (r.ok || ![429, 500, 502, 503, 504].includes(r.status)) break;
    await new Promise((ok) => setTimeout(ok, 1500 * (i + 1) + Math.random() * 500));
  }
  if (!r || !r.ok) {
    throw mediaError(
      r?.status === 429 ? "Pixabay is busy for a moment; wait a minute and save again." : `Could not download the file (${r?.status})`,
      502
    );
  }
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > maxBytes) throw mediaError("That file is too large; pick another");
  return { buf, type: String(r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase() };
}
