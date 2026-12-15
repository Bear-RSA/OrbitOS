'use strict';
/**
 * Search licensed stock video for a P12b background loop and write a numbered contact sheet.
 *   node src/site/kit/stockvideo.js <scratch-dir> "<query>" [--min 1080]
 *
 * Sources (all allow commercial use on a client website):
 *   Pexels   needs PEXELS_API_KEY    (Pexels License; credit "Video by <name> on Pexels")
 *   Pixabay  needs PIXABAY_API_KEY   (Pixabay Content License)
 *   Commons  keyless                 (CC0 / CC BY / CC BY-SA only; credit required)
 * Keys are read from the environment or from .env in the repo root (gitignored). Never print them.
 * Mixkit is deliberately absent: most of its trade footage is under its Restricted (personal-use) licence.
 *
 * Writes <scratch>/videos.json (one entry per clip: n, source, title, w, h, seconds, by, licence,
 * page, file = best download URL) and <scratch>/sheet.jpg (numbered thumbnails). Then:
 * download the chosen file to sites/assets/.video-cache/ or reference its URL as the world.json src,
 * pick a clean stretch (no faces, hands mid-frame, logos or text) for start/duration.
 */
const fs = require('fs'), path = require('path');
const sharp = require('sharp');
const ROOT = path.join(__dirname, '..', '..', '..');

function env(k) {
  if (process.env[k]) return process.env[k].trim();
  const f = path.join(ROOT, '.env');
  if (!fs.existsSync(f)) return '';
  const m = fs.readFileSync(f, 'utf8').match(new RegExp(`^\\s*${k}\\s*=\\s*["']?([^"'\\r\\n]+)`, 'm'));
  return m ? m[1].trim() : '';
}
const UA = { 'User-Agent': 'MiraiStackSiteBuilder/1.0 (stock research)' };

async function pexels(q, min) {
  const key = env('PEXELS_API_KEY'); if (!key) return { skipped: 'no PEXELS_API_KEY' };
  const r = await fetch(`https://api.pexels.com/videos/search?query=${encodeURIComponent(q)}&per_page=30&orientation=landscape`, { headers: { Authorization: key, ...UA } });
  if (!r.ok) return { skipped: `Pexels HTTP ${r.status}` };
  const j = await r.json();
  return { clips: (j.videos || []).filter(v => v.width >= min).map(v => {
    // largest file that is at most 1920 wide keeps the cached source a sensible size
    const files = (v.video_files || []).filter(f => f.file_type === 'video/mp4' && f.width).sort((a, b) => b.width - a.width);
    const pick = files.find(f => f.width <= 2560) || files[files.length - 1];
    return { source: 'Pexels', title: (v.url.match(/video\/([^/]+?)-\d+\/?$/) || [])[1]?.replace(/-/g, ' ') || `pexels ${v.id}`, w: v.width, h: v.height, seconds: v.duration,
      by: v.user?.name, licence: 'Pexels License', licenceUrl: 'https://www.pexels.com/license/', page: v.url, file: pick?.link, thumb: v.image };
  }) };
}

async function pixabay(q, min) {
  const key = env('PIXABAY_API_KEY'); if (!key) return { skipped: 'no PIXABAY_API_KEY' };
  const r = await fetch(`https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&per_page=30&safesearch=true`, { headers: UA });
  if (!r.ok) return { skipped: `Pixabay HTTP ${r.status}` };
  const j = await r.json();
  return { clips: (j.hits || []).map(h => {
    const v = h.videos || {}; const best = [v.large, v.medium].find(x => x && x.url && x.width >= min) || v.large || v.medium;
    return best && best.width >= min ? { source: 'Pixabay', title: h.tags, w: best.width, h: best.height, seconds: h.duration, by: h.user,
      licence: 'Pixabay Content License', licenceUrl: 'https://pixabay.com/service/license-summary/', page: h.pageURL, file: best.url, thumb: best.thumbnail || v.medium?.thumbnail } : null;
  }).filter(Boolean) };
}

async function commons(q, min) {
  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=40&gsrsearch=${encodeURIComponent(q + ' filetype:video')}&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=480&iiextmetadatafilter=LicenseShortName|Artist`;
  const r = await fetch(u, { headers: UA }); if (!r.ok) return { skipped: `Commons HTTP ${r.status}` };
  const j = await r.json();
  return { clips: Object.values(j.query?.pages || {}).map(p => {
    const ii = p.imageinfo?.[0]; if (!ii) return null;
    const lic = ii.extmetadata?.LicenseShortName?.value || '';
    if (!/^(CC0|Public domain|CC BY(-SA)? [\d.]+)$/i.test(lic) || ii.width < min || !(ii.duration > 4)) return null;
    return { source: 'Commons', title: p.title.replace(/^File:/, ''), w: ii.width, h: ii.height, seconds: Math.round(ii.duration), by: (ii.extmetadata?.Artist?.value || '').replace(/<[^>]+>/g, '').trim(),
      licence: lic, page: ii.descriptionurl, file: ii.url.split('?')[0], thumb: ii.thumburl };
  }).filter(Boolean) };
}

(async () => {
  const [dir, q] = process.argv.slice(2);
  const mi = process.argv.indexOf('--min'); const min = mi > 0 ? +process.argv[mi + 1] : 1080;
  if (!dir || !q) { console.error('usage: stockvideo.js <scratch-dir> "<query>" [--min 1080]'); process.exit(2); }
  fs.mkdirSync(dir, { recursive: true });
  const results = await Promise.all([pexels(q, min), pixabay(q, min), commons(q, Math.min(min, 720))]);
  ['Pexels', 'Pixabay', 'Commons'].forEach((n, i) => results[i].skipped && console.log(`  ${n}: skipped (${results[i].skipped})`));
  const clips = results.flatMap(r => r.clips || []).map((c, i) => ({ n: i + 1, ...c }));
  fs.writeFileSync(path.join(dir, 'videos.json'), JSON.stringify(clips, null, 2));
  for (const c of clips) console.log(`${String(c.n).padStart(2)} ${c.source.padEnd(7)} ${c.w}x${c.h} ${String(c.seconds).padStart(3)}s  ${c.licence}  ${c.title.slice(0, 70)}`);
  // contact sheet, 5 across, numbered
  const tiles = [];
  for (const c of clips.filter(c => c.thumb).slice(0, 40)) {
    try {
      const r = await fetch(c.thumb, { headers: UA }); if (!r.ok) continue;
      const img = await sharp(Buffer.from(await r.arrayBuffer())).resize(320, 180, { fit: 'cover' }).toBuffer();
      const label = Buffer.from(`<svg width="320" height="180"><rect width="64" height="30" fill="#000" opacity=".75"/><text x="8" y="22" font-size="20" font-family="Arial" fill="#fff">${c.n}</text></svg>`);
      tiles.push(await sharp(img).composite([{ input: label, top: 0, left: 0 }]).jpeg().toBuffer());
    } catch { /* a missing thumbnail only drops that tile */ }
  }
  if (tiles.length) {
    const cols = 5, rows = Math.ceil(tiles.length / cols);
    await sharp({ create: { width: cols * 324, height: rows * 184, channels: 3, background: '#222' } })
      .composite(tiles.map((t, i) => ({ input: t, left: (i % cols) * 324 + 2, top: Math.floor(i / cols) * 184 + 2 }))).jpeg({ quality: 80 }).toFile(path.join(dir, 'sheet.jpg'));
    console.log(`sheet: ${path.join(dir, 'sheet.jpg')}`);
  }
})().catch(e => { console.error(e.message); process.exit(1); });
