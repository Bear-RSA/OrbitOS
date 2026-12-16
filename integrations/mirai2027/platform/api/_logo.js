// The client's own logo for their concept site.
// POST {lead, action:'find'}                -> looks for the logo on their current website
// POST {lead, action:'upload', data, type}  -> a logo file the team uploads (PNG, JPG, WebP or SVG)
// Either way the file is copied into the public media store; it is never hotlinked.
import { put } from '@vercel/blob';
import { whoIs, readState } from './_store.js';
import { isAdmin } from './_access.js';

export const config = { maxDuration: 30 };
const MEDIA_TOKEN = () => process.env.MEDIA_READ_WRITE_TOKEN || '';
const fail = (msg, status = 400) => Object.assign(new Error(msg), { status });
const TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/gif': 'gif' };
const NOT_OURS = /client|partner|sponsor|award|badge|payment|visa|mastercard|paypal|payfast|trust|certif|member|affiliat|whatsapp|facebook|instagram|twitter|linkedin|youtube|tiktok|google|apple|play-?store|app-?store|flag|icon-|arrow|loader|spinner/i;

const attr = (tag, k) => { const m = new RegExp('\\s' + k + '\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i').exec(tag); return m ? (m[2] ?? m[3] ?? m[4] ?? '') : ''; };
const ent = s => s.replace(/&amp;/g, '&').replace(/&#0*38;/g, '&');

// Rank everything on the page that could be the logo.
function candidates(html, base, name) {
  const words = String(name || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 3);
  const head = html.search(/<\/header>/i), out = [];
  const add = (u, score, why) => { if (!u || /^data:/i.test(u)) return; try { out.push({ url: new URL(ent(u), base).href, score, why }); } catch { /* bad url */ } };
  // <img> tags
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0], pos = m.index;
    const src = attr(tag, 'src') || attr(tag, 'data-src') || attr(tag, 'data-lazy-src') || (attr(tag, 'srcset').split(',').pop() || '').trim().split(/\s+/)[0];
    if (!src) continue;
    const hay = (attr(tag, 'class') + ' ' + attr(tag, 'id') + ' ' + attr(tag, 'alt') + ' ' + src).toLowerCase();
    let s = 0;
    if (/logo/.test(hay)) s += 6;
    if (/brand|site-?title|custom-logo|navbar-brand/.test(hay)) s += 3;
    if (words.some(w => hay.includes(w))) s += 2;
    if (head > 0 && pos < head) s += 3; else if (pos < html.length * .15) s += 1;
    // a logo inside a link to the home page
    const before = html.slice(Math.max(0, pos - 300), pos);
    if (/<a\b[^>]*href\s*=\s*["']?(\/|https?:\/\/[^"'\/]+\/?)["'\s>][^>]*>\s*(<[^>]+>\s*)*$/i.test(before)) s += 2;
    if (NOT_OURS.test(src) || /\/(clients?|partners?|sponsors?)\//i.test(src)) s -= 10;
    if (/\.(gif)(\?|$)/i.test(src)) s -= 2;
    if (s >= 5) add(src, s, 'img');
  }
  // an inline <svg> logo
  const svg = /<(a|div|span)\b[^>]*(logo|brand)[^>]*>\s*(<[^>]+>\s*)*?(<svg\b[\s\S]{40,40000}?<\/svg>)/i.exec(html);
  if (svg) out.push({ inline: svg[4], score: 7, why: 'svg' });
  // icons are a last resort: square marks, but they are the business's own
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const rel = attr(m[0], 'rel').toLowerCase(), href = attr(m[0], 'href');
    if (/apple-touch-icon/.test(rel)) add(href, 2, 'touch-icon');
    else if (/\bicon\b/.test(rel) && /(192|180|256|512)/.test(attr(m[0], 'sizes') + href)) add(href, 1, 'icon');
  }
  return out.sort((a, b) => b.score - a.score);
}

// SVG goes through an <img> tag, where scripts never run, but strip anything active anyway.
const cleanSvg = s => String(s).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/(href\s*=\s*["'])\s*javascript:[^"']*/gi, '$1#');

async function store(leadId, buf, type) {
  const ext = TYPES[type];
  if (!ext) throw fail('Use a PNG, JPG, WebP or SVG file');
  if (buf.length < 120) throw fail('That file is too small to be a logo');
  if (buf.length > 3 * 1024 * 1024) throw fail('The logo must be under 3 MB');
  if (ext === 'svg') {
    const s = buf.toString('utf8');
    if (!/<svg[\s>]/i.test(s)) throw fail('That SVG file could not be read');
    buf = Buffer.from(cleanSvg(s.includes('xmlns=') ? s : s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"')));
  }
  const b = await put(`sites/${leadId}/logo-${Date.now().toString(36)}.${ext}`, buf, { access: 'public', token: MEDIA_TOKEN(), contentType: type, allowOverwrite: true, cacheControlMaxAge: 31536000 });
  return b.url;
}

async function get(url, ms = 9000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MiraiStackConcept/1.0)', Accept: 'text/html,image/*,*/*' } }); }
  finally { clearTimeout(t); }
}

async function find(l, leadId) {
  if (!l.site) throw fail('This lead has no website to look at. Upload the logo instead.');
  const page = new URL(/^https?:\/\//i.test(l.site) ? l.site : 'https://' + l.site);
  let r;
  try { r = await get(page.href); } catch { throw fail('Their website did not answer. Upload the logo instead.', 502); }
  if (!r.ok) throw fail(`Their website answered with an error (${r.status}). Upload the logo instead.`, 502);
  const html = (await r.text()).slice(0, 1500000);
  const list = candidates(html, r.url || page.href, l.gen?.d?.name || l.name);
  for (const c of list.slice(0, 6)) {
    try {
      if (c.inline) return { url: await store(leadId, Buffer.from(c.inline), 'image/svg+xml'), how: 'svg on their site' };
      const f = await get(c.url);
      if (!f.ok) continue;
      let type = String(f.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!TYPES[type]) { const e = (/\.(png|jpe?g|webp|svg|gif)(\?|$)/i.exec(c.url) || [])[1]; type = e ? { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', gif: 'image/gif' }[e.toLowerCase()] : ''; }
      if (!TYPES[type]) continue;
      const buf = Buffer.from(await f.arrayBuffer());
      if (buf.length < 300) continue;
      return { url: await store(leadId, buf, type), how: c.why === 'img' ? 'logo image on their site' : 'their site icon (no full logo found)', from: c.url };
    } catch { /* try the next one */ }
  }
  throw fail('No logo found on their website. Upload it instead.', 404);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const who = await whoIs(req);
  if (!who.ok) return res.status(401).json({ error: 'Wrong password' });
  if (!MEDIA_TOKEN()) return res.status(500).json({ error: 'Media storage is not set up' });
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const id = String(b.lead || '');
    if (!/^[\w-]{1,80}$/.test(id)) throw fail('Bad lead');
    const { state } = await readState();
    const l = state.leads?.[id];
    if (!l) throw fail('That lead does not exist', 404);
    if (!isAdmin(who) && (l.kind === 'tender' || (l.owner && l.owner !== who.user))) throw fail('That lead belongs to someone else', 403);
    if (b.action === 'find') return res.status(200).json({ logo: await find(l, id) });
    if (b.action === 'upload') {
      const data = String(b.data || '').replace(/^data:[^,]*,/, '');
      const type = String(b.type || '').toLowerCase();
      return res.status(200).json({ logo: { url: await store(id, Buffer.from(data, 'base64'), type), how: 'uploaded' } });
    }
    throw fail('Unknown action');
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Could not get the logo' });
  }
}
