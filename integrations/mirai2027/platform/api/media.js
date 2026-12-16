// Hero media for generated proposal websites.
// GET  /api/media?q=...&kind=video|image  -> Pixabay search results (thumbnails for picking)
// POST /api/media {lead, kind, src, poster, page, user} -> copies the chosen file into the
//      public media Blob store (Pixabay asks that files are downloaded, not hotlinked)
import { put } from '@vercel/blob';
import { authorised } from './_store.js';

const KEY = () => process.env.PIXABAY_API_KEY || '';
const MEDIA_TOKEN = () => process.env.MEDIA_READ_WRITE_TOKEN || '';
const okHost = u => { try { const h = new URL(u).hostname; return h === 'pixabay.com' || h.endsWith('.pixabay.com'); } catch { return false; } };
const MAX_VIDEO = 15 * 1024 * 1024;

async function search(q, kind) {
  const base = kind === 'image' ? 'https://pixabay.com/api/' : 'https://pixabay.com/api/videos/';
  const extra = kind === 'image' ? '&image_type=photo&orientation=horizontal&min_width=1600' : '&video_type=film';
  const r = await fetch(`${base}?key=${encodeURIComponent(KEY())}&q=${encodeURIComponent(q)}&per_page=24&safesearch=true&order=popular${extra}`);
  if (!r.ok) throw new Error('Pixabay search failed (' + r.status + ')');
  const j = await r.json();
  return (j.hits || []).map(h => {
    if (kind === 'image') return { id: 'i' + h.id, kind: 'image', thumb: h.webformatURL, src: h.largeImageURL, poster: h.largeImageURL, w: h.imageWidth, h: h.imageHeight, page: h.pageURL, user: h.user, tags: String(h.tags || '').slice(0, 80) };
    const v = h.videos || {};
    // only offer a video whose file fits under the limit, or saving it is refused later
    const fits = x => x && x.url && (!x.size || x.size <= MAX_VIDEO);
    const pick = [v.medium, v.small, v.large].find(x => fits(x) && x.width >= 960) || [v.small, v.tiny].find(fits);
    if (!pick || !pick.url) return null;
    return { id: 'v' + h.id, kind: 'video', thumb: pick.thumbnail || v.small?.thumbnail || v.tiny?.thumbnail, src: pick.url, poster: pick.thumbnail || v.medium?.thumbnail, w: pick.width, h: pick.height, size: pick.size, secs: h.duration, page: h.pageURL, user: h.user };
  }).filter(Boolean);
}

async function copy(url, path, type) {
  if (!okHost(url)) throw Object.assign(new Error('Only Pixabay files can be used'), { status: 400 });
  // Pixabay rate-limits shared server addresses now and then: wait and try again before giving up.
  let r;
  for (let i = 0; i < 4; i++) {
    r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MiraiStackConcept/1.0)' } });
    if (r.ok || ![429, 500, 502, 503, 504].includes(r.status)) break;
    await new Promise(ok => setTimeout(ok, 1500 * (i + 1) + Math.random() * 500));
  }
  if (!r.ok) throw new Error(r.status === 429 ? 'Pixabay is busy for a moment; wait a minute and save again.' : 'Could not download the file (' + r.status + ')');
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX_VIDEO + 2 * 1024 * 1024) throw Object.assign(new Error('That file is too large; pick another'), { status: 400 });
  const b = await put(path, buf, { access: 'public', token: MEDIA_TOKEN(), contentType: type, allowOverwrite: true, cacheControlMaxAge: 31536000 });
  return b.url;
}

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!(await authorised(req))) return res.status(401).json({ error: 'Wrong team password' });
  if (!KEY() || !MEDIA_TOKEN()) return res.status(500).json({ error: 'Media is not set up on the server' });
  try {
    if (req.method === 'GET') {
      const q = String(req.query.q || '').slice(0, 80).trim() || 'city';
      const kind = req.query.kind === 'image' ? 'image' : 'video';
      return res.status(200).json({ results: await search(q, kind) });
    }
    if (req.method === 'POST') {
      const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const lead = String(b.lead || '');
      if (!/^[\w-]{1,80}$/.test(lead)) return res.status(400).json({ error: 'Bad lead' });
      const kind = b.kind === 'image' ? 'image' : 'video';
      const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      // Pixabay photo links are tied to the server that searched, so look the photo up again here.
      let src = String(b.src || '');
      if (kind === 'image' && /^i\d{1,12}$/.test(String(b.id || ''))) {
        try { const r = await fetch('https://pixabay.com/api/?key=' + encodeURIComponent(KEY()) + '&id=' + String(b.id).slice(1)); if (r.ok) { const h = (await r.json()).hits?.[0]; if (h?.largeImageURL) src = h.largeImageURL; } } catch { /* fall back to the link from the search */ }
      }
      const url = await copy(src, `sites/${lead}/${stamp}.${kind === 'image' ? 'jpg' : 'mp4'}`, kind === 'image' ? 'image/jpeg' : 'video/mp4');
      const poster = kind === 'video' && b.poster && okHost(b.poster) ? await copy(String(b.poster), `sites/${lead}/${stamp}-poster.jpg`, 'image/jpeg') : (kind === 'image' ? url : null);
      return res.status(200).json({ media: { kind, url, poster, credit: String(b.user || '').slice(0, 60), page: okHost(b.page) ? b.page : null } });
    }
    res.status(405).json({ error: 'GET or POST' });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message || 'Media failed' });
  }
}
