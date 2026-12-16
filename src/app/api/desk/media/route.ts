import { cloudinary } from "@/lib/cloudinary";
import { deskJson, readJson, withDeskCaller } from "@/lib/desk/http";
import { DESK_ID } from "@/lib/desk/ops";
import { download, siteFolder, stamp, storeBytes } from "@/lib/desk/media-store";

/* ------------------------------------------------------------------ */
/*  Hero media for concept websites                                    */
/*                                                                     */
/*  GET  ?q=...&kind=video|image  Pixabay results to pick from         */
/*  POST {lead, kind, id, src, poster, page, user}                     */
/*       copies the chosen file into Cloudinary. Pixabay asks that     */
/*       files are downloaded rather than hotlinked. Videos: Cloudinary */
/*       fetches them from Pixabay's CDN directly. Photos: Pixabay's    */
/*       photo links only download from the server that searched, so   */
/*       the photo is looked up again by id and downloaded here.       */
/* ------------------------------------------------------------------ */

const KEY = () => (process.env.PIXABAY_API_KEY || "").trim();
const MAX_VIDEO = 15 * 1024 * 1024;

const okHost = (u: unknown) => {
  try {
    const h = new URL(String(u)).hostname;
    return h === "pixabay.com" || h.endsWith(".pixabay.com");
  } catch {
    return false;
  }
};

interface PixabayVideo {
  url?: string;
  width?: number;
  height?: number;
  size?: number;
  thumbnail?: string;
}

async function search(q: string, kind: "image" | "video") {
  const base = kind === "image" ? "https://pixabay.com/api/" : "https://pixabay.com/api/videos/";
  const extra = kind === "image" ? "&image_type=photo&orientation=horizontal&min_width=1600" : "&video_type=film";
  const r = await fetch(
    `${base}?key=${encodeURIComponent(KEY())}&q=${encodeURIComponent(q)}&per_page=24&safesearch=true&order=popular${extra}`
  );
  if (!r.ok) throw new Error("Pixabay search failed (" + r.status + ")");
  const j = (await r.json()) as { hits?: Array<Record<string, unknown>> };

  return (j.hits || [])
    .map((h) => {
      if (kind === "image") {
        return {
          id: "i" + h.id,
          kind: "image",
          thumb: h.webformatURL,
          src: h.largeImageURL,
          poster: h.largeImageURL,
          w: h.imageWidth,
          h: h.imageHeight,
          page: h.pageURL,
          user: h.user,
          tags: String(h.tags || "").slice(0, 80),
        };
      }
      const v = (h.videos || {}) as Record<string, PixabayVideo | undefined>;
      // only offer a video whose file fits under the limit, or saving it is refused later
      const fits = (x?: PixabayVideo) => !!x?.url && (!x.size || x.size <= MAX_VIDEO);
      const pick = [v.medium, v.small, v.large].find((x) => fits(x) && (x?.width || 0) >= 960) || [v.small, v.tiny].find(fits);
      if (!pick?.url) return null;
      return {
        id: "v" + h.id,
        kind: "video",
        thumb: pick.thumbnail || v.small?.thumbnail || v.tiny?.thumbnail,
        src: pick.url,
        poster: pick.thumbnail || v.medium?.thumbnail,
        w: pick.width,
        h: pick.height,
        size: pick.size,
        secs: h.duration,
        page: h.pageURL,
        user: h.user,
      };
    })
    .filter(Boolean);
}

async function copy(url: string, publicId: string, kind: "image" | "video"): Promise<string> {
  if (!okHost(url)) throw Object.assign(new Error("Only Pixabay files can be used"), { status: 400 });
  const r = await cloudinary.uploader.upload(url, { resource_type: kind, public_id: publicId, overwrite: true });
  if ((r.bytes || 0) > MAX_VIDEO + 2 * 1024 * 1024) {
    await cloudinary.uploader.destroy(publicId, { resource_type: kind }).catch(() => undefined);
    throw Object.assign(new Error("That file is too large; pick another"), { status: 400 });
  }
  return r.secure_url;
}

export const maxDuration = 60;

export async function GET(req: Request) {
  return withDeskCaller(async () => {
    if (!KEY()) return deskJson({ error: "Media is not set up on the server" }, 500);
    const params = new URL(req.url).searchParams;
    const q = String(params.get("q") || "").slice(0, 80).trim() || "city";
    const kind = params.get("kind") === "image" ? "image" : "video";
    try {
      return deskJson({ results: await search(q, kind) });
    } catch (err) {
      return deskJson({ error: (err as Error).message || "Media failed" }, 500);
    }
  });
}

export async function POST(req: Request) {
  return withDeskCaller(async (caller) => {
    const b = await readJson(req);
    const lead = String(b.lead || "");
    if (!DESK_ID.test(lead)) return deskJson({ error: "Bad lead" }, 400);
    const kind = b.kind === "image" ? "image" : "video";
    const base = `${siteFolder(caller.orgId, lead)}/${stamp()}`;
    try {
      let url: string;
      if (kind === "image") {
        let src = String(b.src || "");
        if (/^i\d{1,12}$/.test(String(b.id || ""))) {
          try {
            const r = await fetch(`https://pixabay.com/api/?key=${encodeURIComponent(KEY())}&id=${String(b.id).slice(1)}`);
            const h = r.ok ? ((await r.json()) as { hits?: Array<{ largeImageURL?: string }> }).hits?.[0] : null;
            if (h?.largeImageURL) src = h.largeImageURL;
          } catch {
            /* fall back to the link from the search */
          }
        }
        if (!okHost(src)) throw Object.assign(new Error("Only Pixabay files can be used"), { status: 400 });
        const { buf, type } = await download(src, MAX_VIDEO);
        url = await storeBytes(buf, /^image\//.test(type) ? type : "image/jpeg", base);
      } else {
        url = await copy(String(b.src || ""), base, kind);
      }
      // A photo is its own poster; only a video needs one copied.
      const poster =
        kind === "video" && b.poster && okHost(b.poster) ? await copy(String(b.poster), `${base}-poster`, "image") : kind === "image" ? url : null;
      return deskJson({
        media: {
          kind,
          url,
          poster,
          credit: String(b.user || "").slice(0, 60),
          page: okHost(b.page) ? b.page : null,
        },
      });
    } catch (err) {
      const e = err as Error & { status?: number };
      return deskJson({ error: e.message || "Media failed" }, e.status || 500);
    }
  });
}
